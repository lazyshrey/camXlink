mod net;

use std::sync::{Arc, Mutex};
use tokio::sync::Notify;
use tokio::sync::{broadcast, mpsc};

pub struct AppState {
    pub control_tx: Mutex<Option<mpsc::UnboundedSender<net::CameraSettings>>>,
    /// Per-connection disconnect signal. Triggering this aborts the active client stream.
    pub disconnect_notify: Mutex<Option<Arc<Notify>>>,
    pub effects: Arc<Mutex<net::StreamEffects>>,
    pub effects_tx: Mutex<Option<broadcast::Sender<net::StreamEffects>>>,
}

#[tauri::command]
fn update_camera_settings(settings: net::CameraSettings, state: tauri::State<'_, AppState>) {
    if let Some(tx) = &*state.control_tx.lock().unwrap() {
        let _ = tx.send(settings);
    }
}

#[tauri::command]
fn update_stream_effects(effects: net::StreamEffects, state: tauri::State<'_, AppState>) {
    println!("[camXlink] update_stream_effects command invoked: {:?}", effects);
    *state.effects.lock().unwrap() = effects.clone();
    if let Some(tx) = &*state.effects_tx.lock().unwrap() {
        let _ = tx.send(effects);
    }
}

#[tauri::command]
fn get_local_ip() -> Result<String, String> {
    let socket = std::net::UdpSocket::bind("0.0.0.0:0")
        .map_err(|e| e.to_string())?;
    let _ = socket.connect("8.8.8.8:80");
    let local_addr = socket.local_addr()
        .map_err(|e| e.to_string())?;
    Ok(local_addr.ip().to_string())
}

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[tauri::command]
fn setup_usb_forwarding(app_handle: tauri::AppHandle) -> Result<String, String> {
    use tauri::Manager;
    use tauri::path::BaseDirectory;
    let mut adb_bin = "adb".to_string(); // Default to system PATH
    
    #[cfg(target_os = "windows")]
    let resource_subpath = "bin/adb.exe";
    #[cfg(not(target_os = "windows"))]
    let resource_subpath = "bin/adb";

    if let Ok(resource_path) = app_handle.path().resolve(resource_subpath, BaseDirectory::Resource) {
        if resource_path.exists() {
            adb_bin = resource_path.to_string_lossy().into_owned();
            println!("[camXlink] Using bundled ADB at: {:?}", adb_bin);
        } else {
            println!("[camXlink] Bundled ADB not found at {:?}, falling back to system PATH", resource_path);
        }
    }

    let mut cmd = std::process::Command::new(adb_bin);
    cmd.args(&["reverse", "tcp:9011", "tcp:9011"]);
    
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let output = cmd.output();
        
    match output {
        Ok(out) => {
            if out.status.success() {
                Ok("ADB port forwarding setup successfully. You can now connect via USB on your phone.".to_string())
            } else {
                let err = String::from_utf8_lossy(&out.stderr).into_owned();
                Err(format!("ADB Error: {}. Ensure USB debugging is enabled.", err))
            }
        }
        Err(e) => {
            Err(format!("ADB not found. Ensure USB debugging is enabled. (Error: {})", e))
        }
    }
}

#[tauri::command]
fn disconnect_client(state: tauri::State<'_, AppState>) {
    println!("[camXlink] tauri command: disconnect_client invoked!");
    // Clear the control channel so no more settings are sent
    *state.control_tx.lock().unwrap() = None;
    // Signal the active connection to close its TCP socket
    if let Some(notify) = state.disconnect_notify.lock().unwrap().take() {
        println!("[camXlink] notifying disconnect_notify using notify_waiters!");
        notify.notify_waiters();
    } else {
        println!("[camXlink] disconnect_notify is NONE!");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shutdown_notify = Arc::new(Notify::new());
    let shutdown_notify_clone1 = shutdown_notify.clone();
    let shutdown_notify_clone2 = shutdown_notify.clone();
    let shutdown_notify_clone3 = shutdown_notify.clone();

    let (frame_tx, _) = broadcast::channel::<net::StreamFrame>(16);
    let frame_tx_vcam = frame_tx.clone();
    let frame_tx_clone1 = frame_tx.clone();
    let frame_tx_clone2 = frame_tx.clone();

    let use_h264 = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let use_h264_vcam = use_h264.clone();
    let use_h264_stream = use_h264.clone();

    let (effects_tx, _) = broadcast::channel::<net::StreamEffects>(16);
    let effects_tx_clone = effects_tx.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            control_tx: Mutex::new(None),
            disconnect_notify: Mutex::new(None),
            effects: Arc::new(Mutex::new(net::StreamEffects {
                flip_horizontal: true,
                flip_vertical: true,
            })),
            effects_tx: Mutex::new(Some(effects_tx_clone)),
        })
        .invoke_handler(tauri::generate_handler![
            update_camera_settings,
            update_stream_effects,
            setup_usb_forwarding,
            get_local_ip,
            disconnect_client
        ])
        .setup(move |app| {
            let app_handle = app.handle().clone();
            let effects_clone = {
                use tauri::Manager;
                app_handle.state::<AppState>().effects.clone()
            };

            // Start OBS Virtual Camera once (singleton — survives reconnects)
            net::start_virtual_camera(frame_tx_vcam, use_h264_vcam, effects_clone);

            // Start UDP discovery broadcaster (announces TCP port 9011)
            net::start_udp_broadcast(9011, shutdown_notify_clone1);

            // Start TCP stream receiver (listens on port 9011)
            net::start_tcp_stream_server(9011, frame_tx_clone1, app_handle, shutdown_notify_clone2, use_h264_stream);

            // Start local HTTP MJPEG server (listens on port 9012)
            net::start_mjpeg_server(9012, frame_tx_clone2, shutdown_notify_clone3);

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
