import Foundation
import AVFoundation
import Network
import UIKit
import React

@objc(CameraStreamModule)
class CameraStreamModule: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  private var session: AVCaptureSession?
  private var connection: NWConnection?
  private var isStreaming = false
  private var isSending = false
  private var currentLens = "back"
  private var currentWidth = 1280
  private var currentHeight = 720
  
  private var controlBuffer = ""
  private var queue = DispatchQueue(label: "com.camxlink.camera")
  private var socketQueue = DispatchQueue(label: "com.camxlink.socket")
  private let ciContext = CIContext(options: nil)

  @objc override static func requiresMainQueueSetup() -> Bool {
    return true
  }

  @objc
  func startStreaming(_ ip: String, port: Int, width: Int, height: Int, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    if isStreaming {
      resolve(true)
      return
    }

    currentWidth = width
    currentHeight = height

    let endpoint = NWEndpoint.hostPort(host: NWEndpoint.Host(ip), port: NWEndpoint.Port(integerLiteral: UInt16(port)))
    let params = NWParameters.tcp
    
    if let tcpOptions = params.defaultProtocolStack.applicationProtocols.first as? NWProtocolTCP.Options {
      tcpOptions.noDelay = true
    }

    let conn = NWConnection(to: endpoint, using: params)
    
    conn.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        print("iOS Socket: Connected to PC server")
        self?.isStreaming = true
        self?.controlBuffer = ""
        
        // Start camera session
        self?.queue.async {
          self?.startCamera(width: width, height: height, position: self?.currentLens == "front" ? .front : .back)
        }
        
        // Start receiving control settings from PC
        self?.startReceiveControlCommands()
        
        resolve(true)
        
      case .failed(let error):
        print("iOS Socket: Connection failed: \(error)")
        reject("CONNECTION_FAILED", "Could not connect to PC server: \(error.localizedDescription)", error)
        
      default:
        break
      }
    }
    
    self.connection = conn
    conn.start(queue: socketQueue)
  }

  @objc
  func stopStreaming(_ resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    cleanupStreaming()
    resolve(true)
  }

  private func cleanupStreaming() {
    guard isStreaming else { return }
    isStreaming = false
    
    queue.async { [weak self] in
      self?.stopCamera()
    }
    
    socketQueue.async { [weak self] in
      self?.connection?.cancel()
      self?.connection = nil
    }
  }

  private func startCamera(width: Int, height: Int, position: AVCaptureDevice.Position) {
    let captureSession = AVCaptureSession()
    captureSession.beginConfiguration()
    
    guard let videoDevice = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position) else {
      print("iOS Camera: No video device available for position: \(position)")
      return
    }
    
    do {
      let videoDeviceInput = try AVCaptureDeviceInput(device: videoDevice)
      if captureSession.canAddInput(videoDeviceInput) {
        captureSession.addInput(videoDeviceInput)
      } else {
        print("iOS Camera: Cannot add input")
        return
      }
    } catch {
      print("iOS Camera: Error creating input: \(error)")
      return
    }
    
    let videoDataOutput = AVCaptureVideoDataOutput()
    videoDataOutput.alwaysDiscardsLateVideoFrames = true
    videoDataOutput.videoSettings = [
      kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)
    ]
    
    if captureSession.canAddOutput(videoDataOutput) {
      captureSession.addOutput(videoDataOutput)
      videoDataOutput.setSampleBufferDelegate(self, queue: queue)
    } else {
      print("iOS Camera: Cannot add output")
      return
    }
    
    if width >= 1920 && height >= 1080 && captureSession.canSetSessionPreset(.hd1920x1080) {
      captureSession.sessionPreset = .hd1920x1080
    } else if width >= 1280 && height >= 720 && captureSession.canSetSessionPreset(.hd1280x720) {
      captureSession.sessionPreset = .hd1280x720
    } else {
      captureSession.sessionPreset = .vga640x480
    }
    
    captureSession.commitConfiguration()
    captureSession.startRunning()
    
    self.session = captureSession
    self.currentLens = position == .front ? "front" : "back"
  }

  private func stopCamera() {
    session?.stopRunning()
    session = nil
  }

  private func startReceiveControlCommands() {
    guard let connection = self.connection, isStreaming else { return }
    
    connection.receive(minimumIncompleteLength: 1, maximumLength: 1024) { [weak self] (data, context, isComplete, error) in
      if let data = data, !data.isEmpty {
        if let text = String(data: data, encoding: .utf8) {
          self?.processControlBuffer(text)
        }
      }
      
      if error == nil && self?.isStreaming == true {
        self?.startReceiveControlCommands()
      } else if error != nil {
        print("iOS Socket: Error receiving control commands. Disconnecting.")
        self?.cleanupStreaming()
      }
    }
  }

  private func processControlBuffer(_ text: String) {
    controlBuffer += text
    while let newlineIndex = controlBuffer.firstIndex(of: "\n") {
      let line = String(controlBuffer[..<newlineIndex])
      controlBuffer.removeSubrange(...newlineIndex)
      applyCameraControl(line)
    }
  }

  private func applyCameraControl(_ jsonStr: String) {
    guard let data = jsonStr.data(using: .utf8) else { return }
    do {
      if let json = try JSONSerialization.jsonObject(with: data, options: []) as? [String: Any] {
        let zoom = json["zoom"] as? Double ?? 1.0
        let torch = json["torch"] as? Bool ?? false
        let exposure = json["exposure"] as? Int ?? 0
        let lens = json["lens"] as? String ?? "back"
        
        DispatchQueue.main.async { [weak self] in
          self?.applySettings(zoom: zoom, torch: torch, exposure: exposure, lens: lens)
        }
      }
    } catch {
      print("iOS Socket: Error parsing camera settings command JSON: \(error)")
    }
  }

  private func applySettings(zoom: Double, torch: Bool, exposure: Int, lens: String) {
    if lens != currentLens && (lens == "back" || lens == "front") {
      queue.async { [weak self] in
        guard let self = self else { return }
        self.stopCamera()
        self.startCamera(width: self.currentWidth, height: self.currentHeight, position: lens == "front" ? .front : .back)
      }
    }
    
    guard let device = (session?.inputs.first as? AVCaptureDeviceInput)?.device else { return }
    
    do {
      try device.lockForConfiguration()
      
      let maxZoom = device.activeFormat.videoMaxZoomFactor
      let targetZoom = CGFloat(max(1.0, min(zoom, Double(maxZoom))))
      device.videoZoomFactor = targetZoom
      
      if device.hasTorch {
        device.torchMode = torch ? .on : .off
      }
      
      let minBias = device.minExposureTargetBias
      let maxBias = device.maxExposureTargetBias
      let targetBias = Float(max(Double(minBias), min(Double(exposure), Double(maxBias))))
      device.setExposureTargetBias(targetBias, completionHandler: nil)
      
      device.unlockForConfiguration()
    } catch {
      print("iOS Camera: Error locking device for configuration: \(error)")
    }
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard isStreaming else { return }
    
    if isSending { return }
    
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    
    isSending = true
    
    let ciImage = CIImage(cvImageBuffer: pixelBuffer)
    let rotatedCIImage = ciImage.oriented(.right)
    
    guard let cgImage = ciContext.createCGImage(rotatedCIImage, from: rotatedCIImage.extent) else {
      isSending = false
      return
    }
    
    let uiImage = UIImage(cgImage: cgImage)
    guard let jpegData = uiImage.jpegData(compressionQuality: 0.8) else {
      isSending = false
      return
    }
    
    let size = jpegData.count
    var sizeHeader = Data(count: 4)
    sizeHeader[0] = UInt8((size >> 24) & 0xFF)
    sizeHeader[1] = UInt8((size >> 16) & 0xFF)
    sizeHeader[2] = UInt8((size >> 8) & 0xFF)
    sizeHeader[3] = UInt8(size & 0xFF)
    
    var packet = Data()
    packet.append(sizeHeader)
    packet.append(jpegData)
    
    self.connection?.send(content: packet, completion: .contentProcessed({ [weak self] error in
      if let error = error {
        print("iOS Socket: Send failed: \(error)")
        self?.cleanupStreaming()
      }
      self?.isSending = false
    }))
  }
}
