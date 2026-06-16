package com.camxlink.mobile

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetSocketAddress
import java.net.SocketException
import org.json.JSONObject

class DiscoveryModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    private var socket: DatagramSocket? = null
    private var isListening = false
    private var thread: Thread? = null

    override fun getName(): String {
        return "DiscoveryModule"
    }

    @ReactMethod
    fun startListening() {
        if (isListening) return
        isListening = true

        thread = Thread {
            try {
                // Bind to port 9010, reuse address so other apps can bind
                val localAddress = InetSocketAddress("0.0.0.0", 9010)
                val datagramSocket = DatagramSocket(null).apply {
                    reuseAddress = true
                    bind(localAddress)
                }
                socket = datagramSocket

                val buffer = ByteArray(1024)

                while (isListening) {
                    val packet = DatagramPacket(buffer, buffer.size)
                    try {
                        datagramSocket.receive(packet)
                        val text = String(packet.data, 0, packet.length)
                        val senderIp = packet.address.hostAddress

                        try {
                            val json = JSONObject(text)
                            val service = json.optString("service")
                            if (service == "camXlink") {
                                val pcName = json.optString("pc_name")
                                val port = json.optInt("port")

                                val params = Arguments.createMap().apply {
                                    putString("ip", senderIp)
                                    putString("pcName", pcName)
                                    putInt("port", port)
                                }
                                sendEvent("onDeviceDiscovered", params)
                            }
                        } catch (e: Exception) {
                            // Invalid packet, ignore
                        }
                    } catch (e: SocketException) {
                        // Socket closed
                        break
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
        thread?.start()
    }

    @ReactMethod
    fun stopListening() {
        isListening = false
        socket?.close()
        socket = null
        thread?.interrupt()
        thread = null
    }

    private fun sendEvent(eventName: String, params: WritableMap) {
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }
}
