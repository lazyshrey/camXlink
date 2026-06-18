use std::net::UdpSocket;
use std::time::Duration;
use serde::{Serialize, Deserialize};
use std::sync::{Arc, Mutex};
use tokio::sync::{Notify, broadcast, mpsc};
use tokio::net::{TcpListener, TcpStream};
use tokio::io::{AsyncReadExt, AsyncWriteExt, AsyncBufReadExt, BufReader};
use tauri::{Emitter, Manager};
use tauri::path::BaseDirectory;
use std::process::Stdio;
use tokio::process::Command as TokioCommand;
use crate::AppState;

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct StreamEffects {
    pub flip_horizontal: bool,
    pub flip_vertical: bool,
}



fn get_ffmpeg_path(app_handle: &tauri::AppHandle) -> String {
    let mut ffmpeg_bin = "ffmpeg".to_string(); // Default to system PATH
    
    #[cfg(target_os = "windows")]
    let resource_subpath = "bin/ffmpeg.exe";
    #[cfg(not(target_os = "windows"))]
    let resource_subpath = "bin/ffmpeg";

    if let Ok(bundled_path) = app_handle.path().resolve(resource_subpath, BaseDirectory::Resource) {
        if bundled_path.exists() {
            ffmpeg_bin = bundled_path.to_string_lossy().into_owned();
            println!("[camXlink] Using bundled FFmpeg at: {:?}", ffmpeg_bin);
        } else {
            println!("[camXlink] Bundled FFmpeg not found at {:?}, falling back to system PATH", bundled_path);
        }
    }
    ffmpeg_bin
}

fn spawn_ffmpeg_vcam(
    ffmpeg_bin: &str,
    frame_tx: broadcast::Sender<StreamFrame>,
) -> Result<(tokio::process::Child, tokio::process::ChildStdin), std::io::Error> {
    let mut cmd = TokioCommand::new(ffmpeg_bin);
    
    let mut args = vec![
        "-hwaccel".to_string(), "auto".to_string(),
        "-loglevel".to_string(), "error".to_string(),
        "-f".to_string(), "h264".to_string(),
        "-flags".to_string(), "low_delay".to_string(),
        "-i".to_string(), "pipe:0".to_string(),
    ];

    args.extend([
        "-vf".to_string(), "scale=1280:720".to_string(),
        "-pix_fmt".to_string(), "rgb24".to_string(),
        "-f".to_string(), "rawvideo".to_string(),
        "-an".to_string(),
        "pipe:1".to_string(),
    ]);

    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let mut child = cmd.spawn()?;
    let stdin = child.stdin.take().ok_or_else(|| std::io::Error::new(std::io::ErrorKind::Other, "Failed to open stdin"))?;
    let stdout = child.stdout.take().ok_or_else(|| std::io::Error::new(std::io::ErrorKind::Other, "Failed to open stdout"))?;

    tokio::spawn(async move {
        read_rgb_frames(stdout, frame_tx).await;
    });

    Ok((child, stdin))
}

fn spawn_ffmpeg_mjpeg(
    ffmpeg_bin: &str,
    frame_tx: broadcast::Sender<StreamFrame>,
) -> Result<(tokio::process::Child, tokio::process::ChildStdin), std::io::Error> {
    let mut cmd = TokioCommand::new(ffmpeg_bin);

    let mut args = vec![
        "-hwaccel".to_string(), "auto".to_string(),
        "-loglevel".to_string(), "error".to_string(),
        "-f".to_string(), "h264".to_string(),
        "-flags".to_string(), "low_delay".to_string(),
        "-i".to_string(), "pipe:0".to_string(),
    ];

    args.extend([
        "-c:v".to_string(), "mjpeg".to_string(),
        "-q:v".to_string(), "2".to_string(),
        "-f".to_string(), "image2pipe".to_string(),
        "-an".to_string(),
        "pipe:1".to_string(),
    ]);

    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let mut child = cmd.spawn()?;
    let stdin = child.stdin.take().ok_or_else(|| std::io::Error::new(std::io::ErrorKind::Other, "Failed to open stdin"))?;
    let stdout = child.stdout.take().ok_or_else(|| std::io::Error::new(std::io::ErrorKind::Other, "Failed to open stdout"))?;

    tokio::spawn(async move {
        read_jpeg_frames(stdout, frame_tx).await;
    });

    Ok((child, stdin))
}

// ── Typed broadcast frame ──────────────────────────────────────────────────────
//
// Every consumer (virtual camera, MJPEG server) matches on this enum so the
// codec is always explicit. H.264 is decoded by a central ffmpeg subprocess;
// consumers only receive ready-to-use pixel data.

#[derive(Clone)]
pub enum StreamFrame {
    Jpeg(Vec<u8>),
    /// Decoded RGB frame produced by the ffmpeg subprocess.
    Rgb { width: u32, height: u32, data: Vec<u8> },
}

// ── Wire types ─────────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct DiscoveryBeacon {
    service: String,
    version: String,
    pc_name: String,
    port: u16,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct CameraSettings {
    pub zoom: f32,
    pub torch: bool,
    pub exposure: i32,
    pub lens: String,
    pub focus_mode: String,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub stabilization: bool,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct ResolutionEntry {
    pub w: u32,
    pub h: u32,
    pub fps: Vec<u32>,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
struct PhoneCapabilities {
    #[serde(rename = "type")]
    msg_type: String,
    /// "h264" or absent/null for legacy MJPEG connections.
    #[serde(default)]
    codec: Option<String>,
    resolutions: Vec<ResolutionEntry>,
}

/// Payload forwarded to the Tauri frontend after capabilities handshake.
#[derive(Clone, Serialize)]
struct FrontendCapabilities {
    codec: String,
    resolutions: Vec<ResolutionEntry>,
}

// ── UDP discovery ──────────────────────────────────────────────────────────────

pub fn start_udp_broadcast(port: u16, shutdown_notify: Arc<Notify>) {
    let pc_name = hostname::get()
        .map(|h| h.to_string_lossy().into_owned())
        .unwrap_or_else(|_| "Unknown-PC".to_string());

    println!("Starting UDP Broadcast beacon with hostname: {}", pc_name);

    tauri::async_runtime::spawn(async move {
        let socket = match UdpSocket::bind("0.0.0.0:0") {
            Ok(s) => s,
            Err(e) => {
                eprintln!("Failed to bind UDP socket: {}", e);
                return;
            }
        };

        if let Err(e) = socket.set_broadcast(true) {
            eprintln!("Failed to set UDP broadcast: {}", e);
            return;
        }

        let beacon = DiscoveryBeacon {
            service: "camXlink".to_string(),
            version: "1.0.0".to_string(),
            pc_name,
            port,
        };

        let payload = match serde_json::to_vec(&beacon) {
            Ok(p) => p,
            Err(e) => {
                eprintln!("Failed to serialize discovery beacon: {}", e);
                return;
            }
        };

        let target_addr = "255.255.255.255:9010";

        loop {
            tokio::select! {
                _ = shutdown_notify.notified() => {
                    println!("Stopping UDP Broadcast beacon.");
                    break;
                }
                _ = tokio::time::sleep(Duration::from_secs(2)) => {
                    if let Err(e) = socket.send_to(&payload, target_addr) {
                        eprintln!("Failed to send UDP broadcast: {}", e);
                    }
                }
            }
        }
    });
}

// ── Virtual Camera ─────────────────────────────────────────────────────────────

pub fn start_virtual_camera(frame_tx: broadcast::Sender<StreamFrame>, use_h264: Arc<std::sync::atomic::AtomicBool>, effects: Arc<Mutex<StreamEffects>>) {
    tauri::async_runtime::spawn(async move {
        tokio::task::spawn_blocking(move || {
            run_virtual_camera_loop(frame_tx, use_h264, effects);
        })
        .await
        .ok();
    });
}

fn fast_flip(rgb_bytes: &mut [u8], width: usize, height: usize, flip_h: bool, flip_v: bool) {
    let row_bytes = width * 3;
    if flip_v {
        for y in 0..(height / 2) {
            let top_idx = y * row_bytes;
            let bottom_idx = (height - 1 - y) * row_bytes;
            let (first, second) = rgb_bytes.split_at_mut(bottom_idx);
            first[top_idx..top_idx + row_bytes].swap_with_slice(&mut second[0..row_bytes]);
        }
    }
    if flip_h {
        let mut row_start = 0;
        for _ in 0..height {
            let row = &mut rgb_bytes[row_start..row_start + row_bytes];
            unsafe {
                let pixels = std::slice::from_raw_parts_mut(row.as_mut_ptr() as *mut [u8; 3], width);
                pixels.reverse();
            }
            row_start += row_bytes;
        }
    }
}

fn run_virtual_camera_loop(frame_tx: broadcast::Sender<StreamFrame>, use_h264: Arc<std::sync::atomic::AtomicBool>, effects: Arc<Mutex<StreamEffects>>) {
    loop {
        let mut frame_rx = frame_tx.subscribe();

        let camera = match virtualcam::Camera::builder(1280, 720, 30.0)

            .format(virtualcam::PixelFormat::RGB)
            .build()
        {
            Ok(cam) => {
                println!("Virtual Camera: Successfully registered device: {}", cam.device());
                Some(cam)
            }
            Err(e) => {
                eprintln!("Virtual Camera: Device unavailable, retrying in 5s... Error: {:?}", e);
                std::thread::sleep(std::time::Duration::from_secs(5));
                continue;
            }
        };

        if let Some(mut cam) = camera {
            loop {
                match frame_rx.blocking_recv() {
                    Ok(StreamFrame::Jpeg(jpeg_bytes)) => {
                        if use_h264.load(std::sync::atomic::Ordering::Relaxed) {
                            continue;
                        }
                        match image::load_from_memory(&jpeg_bytes) {
                            Ok(img) => {
                                let resized = if img.width() != 1280 || img.height() != 720 {
                                    img.resize_exact(1280, 720, image::imageops::FilterType::Triangle)
                                } else {
                                    img
                                };
                                let (flip_h, flip_v) = {
                                    let ef = effects.lock().unwrap();
                                    (ef.flip_horizontal, ef.flip_vertical)
                                };
                                let mut rgb_bytes = resized.to_rgb8().into_raw();
                                fast_flip(&mut rgb_bytes, 1280, 720, flip_h, flip_v);
                                if let Err(e) = cam.send(&rgb_bytes) {
                                    eprintln!("Virtual Camera: Send error, re-acquiring device in 3s... {:?}", e);
                                    std::thread::sleep(std::time::Duration::from_secs(3));
                                    break;
                                }
                            }
                            Err(e) => {
                                eprintln!("Virtual Camera: JPEG decode error (skipping frame): {:?}", e);
                            }
                        }
                    }

                    Ok(StreamFrame::Rgb { width, height, mut data }) => {
                        let (flip_h, flip_v) = {
                            let ef = effects.lock().unwrap();
                            (ef.flip_horizontal, ef.flip_vertical)
                        };
                        fast_flip(&mut data, width as usize, height as usize, flip_h, flip_v);
                        let rgb_bytes = data;
                        if let Err(e) = cam.send(&rgb_bytes) {
                            eprintln!("Virtual Camera: Send error, re-acquiring device in 3s... {:?}", e);
                            std::thread::sleep(std::time::Duration::from_secs(3));
                            break;
                        }
                    }

                    Err(broadcast::error::RecvError::Lagged(_)) => {
                        continue;
                    }
                    Err(broadcast::error::RecvError::Closed) => {
                        println!("Virtual Camera: Broadcast channel closed, exiting.");
                        return;
                    }
                }
            }
            println!("Virtual Camera: Inner loop exited, will retry device acquisition.");
        }
    }
}

// ── TCP stream server ──────────────────────────────────────────────────────────

pub fn start_tcp_stream_server(port: u16, frame_tx: broadcast::Sender<StreamFrame>, app_handle: tauri::AppHandle, shutdown_notify: Arc<Notify>, use_h264_flag: Arc<std::sync::atomic::AtomicBool>) {
    println!("Starting TCP Stream receiver server on port: {}", port);

    tauri::async_runtime::spawn(async move {
        let listener = match TcpListener::bind(format!("0.0.0.0:{}", port)).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("Failed to bind TCP stream server: {}", e);
                return;
            }
        };

        loop {
            tokio::select! {
                _ = shutdown_notify.notified() => {
                    println!("Stopping TCP Stream server.");
                    break;
                }
                accept_res = listener.accept() => {
                    if let Ok((socket, addr)) = accept_res {
                        println!("TCP Stream: Mobile client connected from: {}", addr);
                        let frame_tx_clone = frame_tx.clone();
                        let shutdown_clone = shutdown_notify.clone();
                        let app_handle_clone = app_handle.clone();
                        let use_h264_flag_clone = use_h264_flag.clone();

                        let (control_tx, control_rx) = mpsc::unbounded_channel::<CameraSettings>();

                        let disconnect_notify = Arc::new(Notify::new());
                        let disconnect_notify_clone = disconnect_notify.clone();

                        let app_state = app_handle.state::<AppState>();
                        *app_state.control_tx.lock().unwrap() = Some(control_tx);
                        *app_state.disconnect_notify.lock().unwrap() = Some(disconnect_notify);

                        let _ = app_handle.emit("client-connected", addr.ip().to_string());

                        tokio::spawn(async move {
                            handle_stream_client(socket, frame_tx_clone, control_rx, app_handle_clone, shutdown_clone, disconnect_notify_clone, use_h264_flag_clone).await;
                        });
                    }
                }
            }
        }
    });
}

async fn handle_stream_client(
    socket: TcpStream,
    frame_tx: broadcast::Sender<StreamFrame>,
    mut control_rx: mpsc::UnboundedReceiver<CameraSettings>,
    app_handle: tauri::AppHandle,
    shutdown_notify: Arc<Notify>,
    disconnect_notify: Arc<Notify>,
    use_h264_flag: Arc<std::sync::atomic::AtomicBool>,
) {
    let (read_half, mut write_half) = socket.into_split();
    let mut buf_reader = BufReader::new(read_half);

    // ── Step 1: Capabilities handshake (3-second timeout) ───────────────────
    // Parse codec ("h264" or absent) and resolutions, then emit to the frontend.
    // Falls back to JPEG mode if the phone omits capabilities (older builds).
    let mut use_h264 = false;
    let mut caps_line = String::new();
    let caps_result = tokio::time::timeout(
        std::time::Duration::from_secs(3),
        buf_reader.read_line(&mut caps_line),
    )
    .await;

    match caps_result {
        Ok(Ok(_)) if !caps_line.trim().is_empty() => {
            if let Ok(caps) = serde_json::from_str::<PhoneCapabilities>(caps_line.trim()) {
                if caps.msg_type == "capabilities" {
                    use_h264 = caps.codec.as_deref() == Some("h264");
                    let codec_str = if use_h264 { "h264" } else { "jpeg" }.to_string();
                    println!(
                        "TCP Stream: Received phone capabilities ({} resolutions, codec={})",
                        caps.resolutions.len(),
                        codec_str
                    );
                    let _ = app_handle.emit("camera-capabilities", FrontendCapabilities {
                        codec: codec_str,
                        resolutions: caps.resolutions,
                    });
                }
            }
        }
        Ok(Err(e)) => {
            eprintln!("TCP Stream: Error reading capabilities, closing: {}", e);
            let app_state = app_handle.state::<AppState>();
            *app_state.control_tx.lock().unwrap() = None;
            *app_state.disconnect_notify.lock().unwrap() = None;
            let _ = app_handle.emit("client-disconnected", ());
            return;
        }
        _ => {
            println!("TCP Stream: No capabilities received (timeout/empty), defaulting to JPEG.");
        }
    }

    // ── Step 2: Frame streaming ──────────────────────────────────────────────
    let shutdown_read = shutdown_notify.clone();
    let shutdown_write = shutdown_notify.clone();
    let disconnect_read = disconnect_notify.clone();
    let disconnect_write = disconnect_notify.clone();
    let app_handle_read = app_handle.clone();

    // Set the AtomicBool flag at the start of the stream session
    use_h264_flag.store(use_h264, std::sync::atomic::Ordering::Relaxed);

    // Resolve FFmpeg path
    let ffmpeg_bin = get_ffmpeg_path(&app_handle);

    // Spawn ffmpeg decoder subprocesses for H.264 mode
    let mut ffmpeg_child_vcam: Option<tokio::process::Child> = None;
    let mut ffmpeg_child_mjpeg: Option<tokio::process::Child> = None;
    let mut ffmpeg_stdin_vcam: Option<tokio::process::ChildStdin> = None;
    let mut ffmpeg_stdin_mjpeg: Option<tokio::process::ChildStdin> = None;

    if use_h264 {
        match spawn_ffmpeg_vcam(&ffmpeg_bin, frame_tx.clone()) {
            Ok((child, stdin)) => {
                ffmpeg_child_vcam = Some(child);
                ffmpeg_stdin_vcam = Some(stdin);
                println!("TCP Stream: ffmpeg VCAM H.264 decoder started");
            }
            Err(e) => {
                eprintln!("TCP Stream: Failed to start ffmpeg VCAM decoder: {}. Is ffmpeg installed?", e);
                let _ = app_handle.emit("ffmpeg-missing", format!("Failed to start VCAM decoder: {}. Please make sure FFmpeg is installed and added to your system PATH.", e));
            }
        }

        match spawn_ffmpeg_mjpeg(&ffmpeg_bin, frame_tx.clone()) {
            Ok((child, stdin)) => {
                ffmpeg_child_mjpeg = Some(child);
                ffmpeg_stdin_mjpeg = Some(stdin);
                println!("TCP Stream: ffmpeg MJPEG H.264 decoder started");
            }
            Err(e) => {
                eprintln!("TCP Stream: Failed to start ffmpeg MJPEG decoder: {}. Is ffmpeg installed?", e);
                let _ = app_handle.emit("ffmpeg-missing", format!("Failed to start MJPEG decoder: {}. Please make sure FFmpeg is installed and added to your system PATH.", e));
            }
        }
    }

    tokio::select! {
        _ = async {
            let mut ffmpeg_stdin_v = ffmpeg_stdin_vcam;
            let mut ffmpeg_stdin_m = ffmpeg_stdin_mjpeg;
            let mut header_buf = [0u8; 4];
            let mut frame_count = 0u32;
            let mut byte_count = 0u32;
            let mut last_stat_time = std::time::Instant::now();
            let mut last_battery = 100u32;
            let _ = last_battery;

            loop {
                tokio::select! {
                    _ = shutdown_read.notified() => { break; }
                    _ = disconnect_read.notified() => {
                        println!("[camXlink] first future received disconnect notification!");
                        break;
                    }
                    read_res = buf_reader.read_exact(&mut header_buf) => {
                        if read_res.is_err() { break; }

                        last_battery = header_buf[0] as u32;
                        let frame_size = ((header_buf[1] as u32) << 16)
                            | ((header_buf[2] as u32) << 8)
                            | (header_buf[3] as u32);

                        if frame_size > 10 * 1024 * 1024 || frame_size == 0 {
                            eprintln!("TCP Stream: Invalid frame size {}, dropping connection", frame_size);
                            break;
                        }

                        let mut frame_buf = vec![0u8; frame_size as usize];
                        if buf_reader.read_exact(&mut frame_buf).await.is_err() { break; }

                        frame_count += 1;
                        byte_count += frame_size;

                        let elapsed = last_stat_time.elapsed();
                        if elapsed >= std::time::Duration::from_secs(1) {
                            let fps = frame_count;
                            let bitrate = (byte_count as f32 * 8.0) / 1024.0 / 1024.0 / elapsed.as_secs_f32();

                            #[derive(Clone, Serialize)]
                            struct StreamStats { fps: u32, bitrate: f32, battery: u32 }

                            let _ = app_handle_read.emit("stream-stats", StreamStats { fps, bitrate, battery: last_battery });

                            frame_count = 0;
                            byte_count = 0;
                            last_stat_time = std::time::Instant::now();
                        }

                        if use_h264 {
                            // Feed raw H.264 to both ffmpeg subprocesses
                            if let Some(ref mut stdin) = ffmpeg_stdin_v {
                                if stdin.write_all(&frame_buf).await.is_err() {
                                    eprintln!("TCP Stream: ffmpeg VCAM stdin write failed");
                                    break;
                                }
                            }
                            if let Some(ref mut stdin) = ffmpeg_stdin_m {
                                if stdin.write_all(&frame_buf).await.is_err() {
                                    eprintln!("TCP Stream: ffmpeg MJPEG stdin write failed");
                                    break;
                                }
                            }
                        } else {
                            let _ = frame_tx.send(StreamFrame::Jpeg(frame_buf));
                        }
                    }
                }
            }
            // Drop stdins to signal EOF to ffmpeg
            drop(ffmpeg_stdin_v);
            drop(ffmpeg_stdin_m);
        } => {}

        _ = async {
            loop {
                tokio::select! {
                    _ = shutdown_write.notified() => { break; }
                    _ = disconnect_write.notified() => { break; }
                    cmd_opt = control_rx.recv() => {
                        match cmd_opt {
                            Some(settings) => {
                                let json_str = match serde_json::to_string(&settings) {
                                    Ok(j) => j + "\n",
                                    Err(_) => continue,
                                };
                                if write_half.write_all(json_str.as_bytes()).await.is_err() { break; }
                                if write_half.flush().await.is_err() { break; }
                            }
                            None => break,
                        }
                    }
                }
            }
        } => {}
    }

    println!("[camXlink] handle_stream_client entering cleanup phase.");

    // 1. Clean up ffmpeg subprocesses immediately to release resources
    if let Some(mut child) = ffmpeg_child_vcam {
        let _ = child.start_kill();
        let _ = child.wait().await;
    }
    if let Some(mut child) = ffmpeg_child_mjpeg {
        let _ = child.start_kill();
        let _ = child.wait().await;
    }

    // 2. Reset the AtomicBool flag and AppState connection references immediately
    use_h264_flag.store(false, std::sync::atomic::Ordering::Relaxed);

    let app_state = app_handle.state::<AppState>();
    *app_state.control_tx.lock().unwrap() = None;
    *app_state.disconnect_notify.lock().unwrap() = None;

    // 3. Emit disconnection event to update the frontend UI instantly
    let _ = app_handle.emit("client-disconnected", ());
    println!("TCP Stream: Emitted client-disconnected event.");

    // 4. Send TCP FIN to remote peer (handled in non-blocking way to prevent hangs)
    let _ = write_half.shutdown().await;

    // 5. Explicitly drop socket halves
    drop(buf_reader);
    drop(write_half);

    println!("TCP Stream: Closed client connection handler.");
}

// Reads decoded raw RGB24 frames from ffmpeg's stdout.
async fn read_rgb_frames(
    mut stdout: tokio::process::ChildStdout,
    frame_tx: broadcast::Sender<StreamFrame>,
) {
    let frame_size = 1280 * 720 * 3;
    let mut buffer = vec![0u8; frame_size];

    loop {
        if stdout.read_exact(&mut buffer).await.is_err() {
            break;
        }
        let _ = frame_tx.send(StreamFrame::Rgb {
            width: 1280,
            height: 720,
            data: buffer.clone(),
        });
    }
}

// ── FFmpeg JPEG frame reader ───────────────────────────────────────────────────
//
// Reads decoded JPEG frames from ffmpeg's stdout.
// Extracts complete frames by searching for JPEG SOI (0xFF, 0xD8) and EOI (0xFF, 0xD9) markers.

async fn read_jpeg_frames(
    mut stdout: tokio::process::ChildStdout,
    frame_tx: broadcast::Sender<StreamFrame>,
) {
    let mut buffer = Vec::with_capacity(256 * 1024);
    let mut temp_buf = [0u8; 16384];

    loop {
        match stdout.read(&mut temp_buf).await {
            Ok(0) => break, // EOF
            Ok(n) => {
                buffer.extend_from_slice(&temp_buf[..n]);

                // Avoid unbounded memory growth in case of stream corruption
                if buffer.len() > 10 * 1024 * 1024 {
                    eprintln!("FFmpeg JPEG reader: Buffer overflow (10MB), clearing buffer");
                    buffer.clear();
                }

                while let Some(start_idx) = find_marker(&buffer, &[0xFF, 0xD8]) {
                    if start_idx > 0 {
                        buffer.drain(..start_idx);
                    }

                    if let Some(end_idx) = find_marker(&buffer[2..], &[0xFF, 0xD9]) {
                        let jpeg_len = end_idx + 4;
                        if buffer.len() >= jpeg_len {
                            let jpeg_data = buffer.drain(..jpeg_len).collect::<Vec<u8>>();
                            let _ = frame_tx.send(StreamFrame::Jpeg(jpeg_data));
                            continue;
                        }
                    }
                    break;
                }
            }
            Err(_) => break,
        }
    }
}

fn find_marker(haystack: &[u8], marker: &[u8]) -> Option<usize> {
    haystack.windows(marker.len()).position(|window| window == marker)
}

// ── MJPEG HTTP server ──────────────────────────────────────────────────────────

pub fn start_mjpeg_server(port: u16, frame_tx: broadcast::Sender<StreamFrame>, shutdown_notify: Arc<Notify>) {
    println!("Starting HTTP MJPEG server on port: {}", port);

    tauri::async_runtime::spawn(async move {
        let listener = match TcpListener::bind(format!("127.0.0.1:{}", port)).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("Failed to bind MJPEG HTTP server: {}", e);
                return;
            }
        };

        loop {
            tokio::select! {
                _ = shutdown_notify.notified() => {
                    println!("Stopping MJPEG HTTP server.");
                    break;
                }
                accept_res = listener.accept() => {
                    if let Ok((socket, _)) = accept_res {
                        let frame_rx = frame_tx.subscribe();
                        let shutdown_clone = shutdown_notify.clone();

                        tokio::spawn(async move {
                            handle_mjpeg_client(socket, frame_rx, shutdown_clone).await;
                        });
                    }
                }
            }
        }
    });
}

async fn handle_mjpeg_client(mut socket: TcpStream, mut frame_rx: broadcast::Receiver<StreamFrame>, shutdown_notify: Arc<Notify>) {
    let mut request_buf = [0u8; 1024];
    let _ = socket.read(&mut request_buf).await;

    let http_header = "HTTP/1.1 200 OK\r\n\
                       Connection: close\r\n\
                       Max-Age: 0\r\n\
                       Expires: 0\r\n\
                       Cache-Control: no-cache, private, no-store, must-revalidate\r\n\
                       Access-Control-Allow-Origin: *\r\n\
                       Content-Type: multipart/x-mixed-replace; boundary=frame\r\n\r\n";

    if socket.write_all(http_header.as_bytes()).await.is_err() {
        return;
    }

    loop {
        tokio::select! {
            _ = shutdown_notify.notified() => { break; }
            frame_res = frame_rx.recv() => {
                match frame_res {
                    Ok(StreamFrame::Jpeg(jpeg_bytes)) => {
                        let frame_header = format!(
                            "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: {}\r\n\r\n",
                            jpeg_bytes.len()
                        );
                        if socket.write_all(frame_header.as_bytes()).await.is_err() { break; }
                        if socket.write_all(&jpeg_bytes).await.is_err() { break; }
                        if socket.write_all(b"\r\n").await.is_err() { break; }
                        if socket.flush().await.is_err() { break; }
                    }

                    Ok(StreamFrame::Rgb { .. }) => {
                        // Ignore RGB frames in the MJPEG server to avoid encoding overhead
                        continue;
                    }

                    Err(broadcast::error::RecvError::Lagged(_)) => { continue; }
                    Err(_) => { break; }
                }
            }
        }
    }
}
