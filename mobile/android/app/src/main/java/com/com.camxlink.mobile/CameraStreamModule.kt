package com.camxlink.mobile

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.camera2.params.StreamConfigurationMap
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.graphics.ImageFormat
import android.os.PowerManager
import android.util.Range
import android.util.Size
import android.view.WindowManager
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.CaptureRequestOptions
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CameraMetadata
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.core.Camera
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.Socket
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class CameraStreamModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    private var socket: Socket? = null
    private var outputStream: OutputStream? = null
    private var isStreaming = AtomicBoolean(false)
    private var cameraProvider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    private var currentLens = "back"
    private var currentWidth = 1280
    private var currentHeight = 720
    private var currentFps = 30
    private var wakeLock: PowerManager.WakeLock? = null
    private var currentFocusMode = "auto"

    // H.264 encoder state
    private var mediaCodec: MediaCodec? = null
    private var encoderInputSurface: android.view.Surface? = null
    private var encoderOutputThread: Thread? = null

    private val socketExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val cameraExecutor: ExecutorService = Executors.newSingleThreadExecutor()

    override fun getName(): String = "CameraStreamModule"

    // ── Screen sleep / wake ────────────────────────────────────────────────────

    @ReactMethod
    fun keepScreenOff(promise: Promise) {
        try {
            val pm = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock?.let { if (it.isHeld) it.release() }
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "camXlink:streaming")
            wakeLock?.acquire(4 * 60 * 60 * 1000L) // 4 hours max
            reactApplicationContext.currentActivity?.runOnUiThread {
                reactApplicationContext.currentActivity?.window?.let { window ->
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    val lp = window.attributes
                    lp.screenBrightness = 0.01f // Dim to 1%
                    window.attributes = lp
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("WAKE_LOCK_ERROR", e.message)
        }
    }

    @ReactMethod
    fun keepScreenOn(promise: Promise) {
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
            wakeLock = null
            reactApplicationContext.currentActivity?.runOnUiThread {
                reactApplicationContext.currentActivity?.window?.let { window ->
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    val lp = window.attributes
                    lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE // Restore default
                    window.attributes = lp
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("WAKE_LOCK_ERROR", e.message)
        }
    }

    // ── Camera capabilities query ──────────────────────────────────────────────

    @OptIn(ExperimentalCamera2Interop::class)
    private fun buildCapabilitiesJson(): String {
        val context = reactApplicationContext
        val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager

        val targetSizes = listOf(
            Size(1280, 720),
            Size(1920, 1080),
            Size(2560, 1440),
            Size(3840, 2160),
        )

        var backCameraId: String? = null
        for (id in cameraManager.cameraIdList) {
            val chars = cameraManager.getCameraCharacteristics(id)
            if (chars.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK) {
                backCameraId = id
                break
            }
        }

        val resolutionsArray = JSONArray()

        if (backCameraId != null) {
            val chars = cameraManager.getCameraCharacteristics(backCameraId)
            val map: StreamConfigurationMap? = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            val supportedSizes = map?.getOutputSizes(ImageFormat.JPEG)?.toSet() ?: emptySet()
            val fpsRanges: Array<Range<Int>> = chars.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()

            for (target in targetSizes) {
                val supported = supportedSizes.any { s ->
                    s.width == target.width && s.height == target.height
                }
                if (!supported) continue

                val fpsList = mutableSetOf<Int>()
                for (range in fpsRanges) {
                    if (range.upper >= 30) fpsList.add(30)
                    if (range.upper >= 60) fpsList.add(60)
                }
                fpsList.add(30)

                val fpsArray = JSONArray()
                fpsList.sorted().forEach { fpsArray.put(it) }

                val resObj = JSONObject().apply {
                    put("w", target.width)
                    put("h", target.height)
                    put("fps", fpsArray)
                }
                resolutionsArray.put(resObj)
            }
        }

        if (resolutionsArray.length() == 0) {
            val fpsArr = JSONArray().apply { put(30) }
            resolutionsArray.put(JSONObject().apply {
                put("w", 1280); put("h", 720); put("fps", fpsArr)
            })
        }

        return JSONObject().apply {
            put("type", "capabilities")
            put("codec", "h264")
            put("resolutions", resolutionsArray)
        }.toString()
    }

    // ── Streaming lifecycle ────────────────────────────────────────────────────

    @ReactMethod
    fun startStreaming(ip: String, port: Int, width: Int, height: Int, promise: Promise) {
        if (isStreaming.get()) {
            promise.resolve(true)
            return
        }

        currentWidth = width
        currentHeight = height

        socketExecutor.execute {
            try {
                val s = Socket(ip, port)
                s.tcpNoDelay = true
                s.sendBufferSize = 1024 * 1024
                socket = s
                outputStream = s.getOutputStream()
                isStreaming.set(true)

                try {
                    val capsJson = buildCapabilitiesJson()
                    outputStream?.write((capsJson + "\n").toByteArray(Charsets.UTF_8))
                    outputStream?.flush()
                } catch (e: Exception) {
                    e.printStackTrace()
                    val fallbackJson = "{\"type\":\"capabilities\",\"codec\":\"h264\",\"resolutions\":[{\"w\":1280,\"h\":720,\"fps\":[30]}]}\n"
                    outputStream?.write(fallbackJson.toByteArray(Charsets.UTF_8))
                    outputStream?.flush()
                }

                Thread {
                    try {
                        val reader = BufferedReader(InputStreamReader(s.getInputStream()))
                        while (isStreaming.get()) {
                            val line = reader.readLine() ?: break
                            parseAndApplySettings(line)
                        }
                    } catch (e: Exception) {
                        e.printStackTrace()
                    } finally {
                        if (isStreaming.get()) cleanupStreaming()
                    }
                }.start()

                reactApplicationContext.runOnUiQueueThread {
                    startCamera(currentLens, width, height, currentFps)
                }

                StreamingForegroundService.start(reactApplicationContext)

                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("CONNECTION_FAILED", "Could not connect to PC server: ${e.message}")
            }
        }
    }

    @ReactMethod
    fun stopStreaming(promise: Promise) {
        cleanupStreaming()
        promise.resolve(true)
    }

    private fun cleanupStreaming() {
        if (!isStreaming.get()) return
        isStreaming.set(false)
        StreamingForegroundService.stop(reactApplicationContext)
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null

        reactApplicationContext.runOnUiQueueThread { stopCamera() }

        try {
            reactApplicationContext
                .getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onStreamDisconnected", null)
        } catch (e: Exception) {
            e.printStackTrace()
        }

        socketExecutor.execute {
            try {
                outputStream?.close()
                socket?.close()
            } catch (e: Exception) {
                e.printStackTrace()
            } finally {
                outputStream = null
                socket = null
            }
        }
    }

    // ── H.264 encoder ──────────────────────────────────────────────────────────

    /**
     * Configures and starts a hardware H.264 encoder. Returns the encoder's input
     * Surface so the camera Preview use case can write directly into it (zero-copy).
     */
    private fun startH264Encoder(width: Int, height: Int, fps: Int): android.view.Surface {
        val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, 4_000_000)
            setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            // Keyframe every 2 seconds so the PC decoder can recover quickly on connect.
            setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            // CRITICAL: OpenH264 on the desktop only supports Constrained Baseline profile.
            // Android defaults to High profile which the decoder cannot parse at all.
            setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileConstrainedBaseline)
            setInteger(MediaFormat.KEY_LEVEL, MediaCodecInfo.CodecProfileLevel.AVCLevel31)
        }

        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
        codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        val surface = codec.createInputSurface()
        codec.start()
        mediaCodec = codec
        encoderInputSurface = surface

        encoderOutputThread = Thread({ drainEncoderOutput() }, "h264-drain").also { it.start() }

        return surface
    }

    /**
     * Continuously dequeues encoded H.264 NAL units from MediaCodec and writes them
     * to the TCP socket with the same [battery:1][size:3][data] header used by MJPEG.
     * Runs on its own thread until isStreaming is false or the encoder stops.
     */
    private fun drainEncoderOutput() {
        val bufferInfo = MediaCodec.BufferInfo()
        var configData: ByteArray? = null

        while (isStreaming.get()) {
            try {
                val codec = mediaCodec ?: break

                val outputIndex = codec.dequeueOutputBuffer(bufferInfo, 10_000L)

                when {
                    outputIndex == MediaCodec.INFO_TRY_AGAIN_LATER -> continue
                    outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> continue
                    outputIndex >= 0 -> {
                        val outputBuffer = codec.getOutputBuffer(outputIndex)
                        if (outputBuffer == null || bufferInfo.size == 0) {
                            codec.releaseOutputBuffer(outputIndex, false)
                            continue
                        }

                        var data = ByteArray(bufferInfo.size)
                        outputBuffer.position(bufferInfo.offset)
                        outputBuffer.get(data)
                        codec.releaseOutputBuffer(outputIndex, false)

                        // Capture SPS/PPS (Codec Config) — don't send separately, prepend to keyframes
                        if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {
                            configData = data
                            continue  // Don't send config as a separate packet
                        }

                        // Prepend SPS/PPS to keyframes so the desktop decoder can always recover
                        if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME) != 0 && configData != null) {
                            val combined = ByteArray(configData!!.size + data.size)
                            System.arraycopy(configData!!, 0, combined, 0, configData!!.size)
                            System.arraycopy(data, 0, combined, configData!!.size, data.size)
                            data = combined
                        }

                        if (!isStreaming.get()) break

                        try {
                            val out = outputStream ?: break
                            val size = data.size
                            val battery = getBatteryLevel()
                            out.write(byteArrayOf(
                                battery.toByte(),
                                (size ushr 16).toByte(),
                                (size ushr 8).toByte(),
                                size.toByte()
                            ))
                            out.write(data)
                            out.flush()
                        } catch (e: Exception) {
                            e.printStackTrace()
                            cleanupStreaming()
                            break
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
                break
            }
        }
    }

    private fun stopEncoder() {
        encoderOutputThread?.interrupt()
        encoderOutputThread = null
        try { mediaCodec?.stop() } catch (_: Exception) {}
        try { mediaCodec?.release() } catch (_: Exception) {}
        mediaCodec = null
        try { encoderInputSurface?.release() } catch (_: Exception) {}
        encoderInputSurface = null
    }

    // ── Camera setup ───────────────────────────────────────────────────────────

    @OptIn(ExperimentalCamera2Interop::class)
    private fun startCamera(lens: String, width: Int, height: Int, fps: Int) {
        val activity = reactApplicationContext.currentActivity ?: return
        val lifecycleOwner = activity as? LifecycleOwner ?: return

        val cameraProviderFuture = ProcessCameraProvider.getInstance(activity)
        cameraProviderFuture.addListener({
            try {
                val provider = cameraProviderFuture.get()
                cameraProvider = provider
                provider.unbindAll()

                // Stop any previous encoder before creating a new one (resolution/fps change).
                stopEncoder()

                val encoderSurface = startH264Encoder(width, height, fps)

                val preview = Preview.Builder()
                    .setTargetResolution(android.util.Size(width, height))
                    .build()

                // Provide the encoder's input Surface directly to the Preview use case.
                // The camera HAL writes YUV frames straight into the encoder's GPU buffer —
                // no CPU involvement, no memory copies.
                preview.setSurfaceProvider { request ->
                    request.provideSurface(encoderSurface, cameraExecutor) { _ -> }
                }

                val cameraSelector = buildCameraSelector(lens, activity)
                camera = provider.bindToLifecycle(lifecycleOwner, cameraSelector, preview).also { cam ->
                    applyFocusMode(cam, currentFocusMode)
                }
                currentLens = lens
                currentFps = fps

            } catch (e: Exception) {
                e.printStackTrace()
            }
        }, ContextCompat.getMainExecutor(activity))
    }

    @OptIn(ExperimentalCamera2Interop::class)
    private fun buildCameraSelector(lens: String, context: Context): CameraSelector {
        if (lens == "ultra-wide") {
            return tryBuildUltraWideSelector(context) ?: CameraSelector.DEFAULT_BACK_CAMERA
        }
        return if (lens == "front") CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
    }

    @OptIn(ExperimentalCamera2Interop::class)
    private fun tryBuildUltraWideSelector(context: Context): CameraSelector? {
        return try {
            val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            var ultraWideCameraId: String? = null
            var minFocalLength = Float.MAX_VALUE

            for (id in cameraManager.cameraIdList) {
                val chars = cameraManager.getCameraCharacteristics(id)
                val facing = chars.get(CameraCharacteristics.LENS_FACING) ?: continue
                if (facing != CameraCharacteristics.LENS_FACING_BACK) continue

                val focalLengths = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)
                if (focalLengths != null && focalLengths.isNotEmpty()) {
                    val minFL = focalLengths.minOrNull() ?: continue
                    if (minFL < minFocalLength) {
                        minFocalLength = minFL
                        ultraWideCameraId = id
                    }
                }
            }

            ultraWideCameraId?.let { cameraId ->
                CameraSelector.Builder()
                    .addCameraFilter { cameras ->
                        cameras.filter { camInfo ->
                            Camera2CameraInfo.from(camInfo).cameraId == cameraId
                        }
                    }
                    .build()
            }
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    private fun stopCamera() {
        cameraProvider?.unbindAll()
        cameraProvider = null
        camera = null
        stopEncoder()
    }

    @OptIn(ExperimentalCamera2Interop::class)
    private fun parseAndApplySettings(jsonStr: String) {
        try {
            val json = JSONObject(jsonStr)
            val zoom = json.optDouble("zoom", 1.0).toFloat()
            val torch = json.optBoolean("torch", false)
            val exposure = json.optInt("exposure", 0)
            val lens = json.optString("lens", "back")
            val focusMode = json.optString("focus_mode", "auto")
            val width = json.optInt("width", currentWidth)
            val height = json.optInt("height", currentHeight)
            val fps = json.optInt("fps", currentFps)
            val stabilization = json.optBoolean("stabilization", false)

            reactApplicationContext.runOnUiQueueThread {
                val lensChanged = lens != currentLens && (lens == "back" || lens == "front" || lens == "ultra-wide")
                val resolutionChanged = width != currentWidth || height != currentHeight
                val fpsChanged = fps != currentFps
                currentFocusMode = focusMode

                if (lensChanged || resolutionChanged || fpsChanged) {
                    val newLens = if (lensChanged) lens else currentLens
                    currentWidth = width
                    currentHeight = height
                    startCamera(newLens, currentWidth, currentHeight, fps)

                    try {
                        val map = com.facebook.react.bridge.Arguments.createMap().apply {
                            putInt("width", currentWidth)
                            putInt("height", currentHeight)
                        }
                        reactApplicationContext
                            .getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                            .emit("onResolutionChanged", map)
                    } catch (e: java.lang.Exception) {
                        e.printStackTrace()
                    }
                }

                camera?.let { cam ->
                    applyFocusMode(cam, focusMode)
                }

                camera?.cameraControl?.let { control ->
                    try {
                        control.setZoomRatio(zoom)
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                    try {
                        control.enableTorch(torch)
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                    try {
                        control.setExposureCompensationIndex(exposure)
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                }

                try {
                    if (stabilization) {
                        camera?.cameraControl?.setLinearZoom(0f)
                    }
                } catch (_: Exception) {}
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @OptIn(ExperimentalCamera2Interop::class)
    private fun applyFocusMode(camera: Camera, focusMode: String) {
        try {
            val control = camera.cameraControl
            val camera2Control = Camera2CameraControl.from(control)
            val captureRequestOptions = CaptureRequestOptions.Builder()
            if (focusMode == "manual") {
                captureRequestOptions.setCaptureRequestOption(
                    CaptureRequest.CONTROL_AF_MODE,
                    CameraMetadata.CONTROL_AF_MODE_OFF
                )
            } else {
                captureRequestOptions.setCaptureRequestOption(
                    CaptureRequest.CONTROL_AF_MODE,
                    CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE
                )
            }
            camera2Control.setCaptureRequestOptions(captureRequestOptions.build())
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    // ── Helpers ────────────────────────────────────────────────────────────────

    private fun getBatteryLevel(): Int {
        return try {
            val bm = reactApplicationContext.getSystemService(Context.BATTERY_SERVICE) as android.os.BatteryManager
            bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY)
        } catch (e: Exception) {
            100
        }
    }
}
