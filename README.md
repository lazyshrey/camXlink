<div align="center">
  <br />
  <img src="docs/images/logo.png" alt="camXlink Logo" width="180" />
  <br />
  <h1>CAMXLINK</h1>
  <p><strong>Your Phone, Your Web-Camera</strong></p>
  <p><i>A Premium, High-Performance Mobile-to-PC Webcam Application with Zero Latency.</i></p>

  <br />

  <div align="center">
    <a href="https://rustup.rs/"><img src="https://img.shields.io/badge/Rust-2021-orange?style=for-the-badge&logo=rust" alt="Rust" /></a>
    <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri_v2-1.0-FFC107?style=for-the-badge&logo=tauri&logoColor=black" alt="Tauri v2" /></a>
    <a href="https://reactnative.dev/"><img src="https://img.shields.io/badge/React_Native-0.74-61DAFB?style=for-the-badge&logo=react" alt="React Native" /></a>
    <a href="https://discord.com/invite/ZVCB8EnRX2"><img src="https://img.shields.io/badge/Discord-Join_Lazy_Devs-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Discord" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License" /></a>
  </div>

  <br />
  <div align="center">
    <a href="https://payments.cashfree.com/forms/shrey" target="_blank">
      <img src="https://img.shields.io/badge/Donate-Buy%20Me%20A%20Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me A Coffee" />
    </a>
  </div>
  <br />
  
  <p align="center">
    <a href="#the-camxlink">About</a> |
    <a href="#system-architecture">Architecture</a> |
    <a href="#core-design">Core Design</a> |
    <a href="#setup">Setup</a> |
    <a href="#visual-showcase">Visual Showcase</a>
  </p>
</div>

---

## The camXlink

camXlink is a high-performance, real-time mobile-to-PC webcam application that lets you use your phone's camera as a system webcam on Windows. It works similarly to Iriun Webcam and Camo Studio, with a focus on minimal latency and near-zero CPU overhead on the desktop.

<div align="center">
  <table border="0" cellspacing="0" cellpadding="20">
    <tr>
      <td width="300" valign="top" style="border: 1px solid #333; border-radius: 15px; background: rgba(255,255,255,0.05);">
        <h3>Zero Latency</h3>
        <p>Hardware H.264 compression on the mobile device and direct shared memory writing on Windows bypasses slow IPC layers entirely.</p>
      </td>
      <td width="300" valign="top" style="border: 1px solid #333; border-radius: 15px; background: rgba(255,255,255,0.05);">
        <h3>High Performance</h3>
        <p>Tauri desktop backend in Rust and native OS camera modules keep CPU utilization at near-zero levels.</p>
      </td>
    </tr>
    <tr>
      <td width="300" valign="top" style="border: 1px solid #333; border-radius: 15px; background: rgba(255,255,255,0.05);">
        <h3>Dual Connection</h3>
        <p>Seamlessly stream over local Wi-Fi with automatic UDP beacon discovery or via ultra-stable USB tunnel with auto ADB reverse.</p>
      </td>
      <td width="300" valign="top" style="border: 1px solid #333; border-radius: 15px; background: rgba(255,255,255,0.05);">
        <h3>System Webcam</h3>
        <p>Registers as a native virtual DirectShow device, letting you use it in Zoom, Teams, OBS, Discord, and web browsers.</p>
      </td>
    </tr>
  </table>
</div>

---

## System Architecture

camXlink runs on a client-server model over a local network (Wi-Fi or USB tunnel). The heavy lifting — capturing, orientation correction, and hardware encoding — happens entirely on the phone, keeping the PC cool and responsive.

```mermaid
graph TD
    subgraph "Mobile Client (React Native + Native OS Modules)"
        Cam[Camera Capture: CameraX / AVFoundation] -->|Portrait / HDR / Stabilization| PostProc[Native Image Filter]
        PostProc -->|Hardware H.264 Encoder| H264Enc[Android MediaCodec / iOS AVAssetWriter]
        H264Enc -->|Length-Prefixed H.264 NAL Units| NetSend[Native TCP Socket Client]
        NetSend <-->|Bidirectional Commands: Zoom, Exposure, Torch, Lens| CtrlHandler[Control Handler]
        Disc[UDP Broadcast Listener]
    end

    subgraph "Desktop Studio (Tauri + Rust Backend + React Frontend)"
        UDPSrv[UDP Broadcast Beacon] -->|Local Subnet Discovery| Disc
        NetRecv[TCP Server] <-->|Duplex Video Stream & Settings Control| NetSend
        TauriBE[Tauri Rust Backend] <-->|IPC commands & window state| TauriFE[Tauri Frontend: React/TS]

        NetRecv -->|Broadcast Stream| Channel[Tokio Broadcast Channel]

        Channel -->|H.264 bytes| FfmpegVC[FFmpeg VCam Decoder]
        Channel -->|H.264 bytes| FfmpegMJ[FFmpeg MJPEG Decoder]

        FfmpegMJ -->|MJPEG frames| MJPEG[HTTP MJPEG Server]
        MJPEG -->|Native MJPEG Stream| TauriFE

        FfmpegVC -->|Raw RGB24 scaled + corrected| VC[Virtual Camera Driver / DLL Interface]
    end

    subgraph "OS Video Pipeline (Windows Host)"
        VC -->|Shared Memory| DS[DirectShow Filter / MF Virtual Camera]
        DS -->|Virtual Webcam Input Device| Zoom[Target Apps: Zoom, Teams, OBS, Discord]
    end

    style Cam fill:#f9f,stroke:#333,stroke-width:2px
    style DS fill:#bbf,stroke:#333,stroke-width:2px
    style Zoom fill:#bfb,stroke:#333,stroke-width:2px
    style Channel fill:#fdd,stroke:#333,stroke-width:2px
```

---

## Core Design

### High-Performance H.264 Video Delivery

Raw frames (YUV/RGBA) are captured natively via Android `CameraX` or iOS `AVFoundation` and immediately compressed on hardware H.264 encoders (`MediaCodec` on Android), minimizing network bandwidth and bypassing the React Native JS Bridge entirely.

Frames are transmitted over TCP using a custom framing format: `[1-byte battery][3-byte big-endian length prefix][raw H.264 bytes]`, operating in full-duplex mode.

### Zero-IPC Desktop Preview

Instead of converting bytes to base64 and passing them over Tauri IPC to a canvas (which is CPU-expensive), the Rust backend runs a lightweight HTTP server on `127.0.0.1:9012`. An `ffmpeg` subprocess decodes incoming H.264 to MJPEG, served as `multipart/x-mixed-replace`. The React frontend renders a plain `<img>` pointing to `http://localhost:9012/live.mjpeg` — the browser decodes and composites it using GPU acceleration.

### Zero-Overhead Virtual Camera Routing

A second concurrent `ffmpeg` subprocess decodes H.264 directly into raw `RGB24` frames scaled and orientation-corrected to `1280x720` (`-vf scale=1280:720,vflip,hflip -pix_fmt rgb24 -f rawvideo`). Rust reads exactly `1280 * 720 * 3` bytes from this subprocess's stdout via `read_exact` — no parsing, no decoding, no scaling in Rust. The raw frame is written directly into shared memory exposed by a registered DirectShow Source Filter DLL, making the stream instantly visible as a physical webcam across Windows.

### Bidirectional Control

When a user adjusts a slider (zoom, exposure) or toggle (torch, lens select) in the React dashboard, Tauri calls a Rust command which publishes a settings payload onto an async channel. A writer task serializes it to a line-delimited JSON packet and sends it down the duplex TCP socket. The phone's background reader parses the JSON and applies it to the native camera session lock.

### Wi-Fi and USB Connectivity

* **Wi-Fi:** The PC broadcasts a JSON beacon on UDP port `9010` every 2 seconds. The phone listens, discovers the PC, and shows it in the connections list.
* **USB (Android):** Tauri triggers `adb reverse tcp:9011 tcp:9011`. The phone connects to `127.0.0.1:9011` as if local, bypassing Wi-Fi jitter and charging the battery.

---

## Setup

### Prerequisites

* **PC:** Node.js and Rust toolchain (`rustup` with MSVC build tools).
* **Android phone:** USB Debugging enabled in Developer Options.
* **Virtual camera driver:** OBS Studio installed (registers the DirectShow shared memory driver).

> [!NOTE]
> **Zero PATH Prerequisites for FFmpeg & ADB:** Portable binaries for both **FFmpeg** and **ADB (Android Platform Tools)** are bundled directly with the application, so they do not need to be installed on the host system or added to the system PATH.

### Desktop App (Windows)

1. **Download Portable Binaries:** Before launching the app, download the bundled FFmpeg and ADB binaries to the resources folder:
   ```powershell
   # Run from the desktop directory
   powershell -File scripts/download-ffmpeg.ps1
   powershell -File scripts/download-adb.ps1
   ```

2. **Install Dependencies & Launch Dev Server:**
   ```bash
   npm install
   npm run tauri dev
   ```

This starts the Rust compilation, opens the desktop UI, and launches the UDP/TCP/HTTP services.

### Mobile App

```bash
cd mobile
npm install
```

* **Wi-Fi mode:** Ensure PC and phone are on the same subnet, then run the app. The phone auto-discovers the PC.
  * Android: `npx react-native run-android`
  * iOS: `npx react-native run-ios`
* **USB mode (Android):** Connect via USB, click "Configure Android USB" in the desktop app, then tap "Connect via USB" on the phone.

---

## Visual Showcase

### Desktop Studio

<p align="center">
  <img src="docs/images/screenshot_vcam.png" width="90%" alt="Desktop app — connected camera controls" style="border: 1px solid #333; border-radius: 10px;" />
</p>

### Mobile Companion

<p align="center">
  <img src="docs/images/1000011129.png" width="30%" alt="Mobile app — home screen" style="border: 1px solid #333; border-radius: 10px; margin-right: 1.5%;" />
  <img src="docs/images/1000011130.png" width="30%" alt="Mobile app — camera active" style="border: 1px solid #333; border-radius: 10px; margin-right: 1.5%;" />
  <img src="docs/images/1000011131.png" width="30%" alt="Mobile app — sleep screen" style="border: 1px solid #333; border-radius: 10px;" />
</p>
