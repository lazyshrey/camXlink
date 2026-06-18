import React, { useState, useEffect, useCallback, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";

// Pages
import DashboardPage from "./pages/Dashboard";
import GuidePage from "./pages/Guide";
import AboutPage from "./pages/About";

// Logo
import logo from "./assets/logo.png";

type Page = "dashboard" | "guide" | "about";

export interface ResolutionCapability {
  w: number;
  h: number;
  fps: number[];
}

export interface AppSharedState {
  isStreaming: boolean;
  clientIp: string | null;
  localIp: string | null;
  stats: { fps: number; bitrate: number; battery: number } | null;
  zoom: number;
  torch: boolean;
  exposure: number;
  lens: string;
  focusMode: string;
  stabilization: boolean;
  fps: number;
  usbStatus: string | null;
  usbError: boolean;
  virtualCamStatus: "idle" | "active" | "error";
  width: number;
  height: number;
  capabilities: ResolutionCapability[];
  flipHorizontal: boolean;
  flipVertical: boolean;

  setZoom: (v: number) => void;
  setTorch: (v: boolean) => void;
  setExposure: (v: number) => void;
  setLens: (v: string) => void;
  setFocusMode: (v: string) => void;
  setStabilization: (v: boolean) => void;
  setFps: (v: number) => void;
  setWidth: (w: number) => void;
  setHeight: (h: number) => void;
  setFlipHorizontal: (v: boolean) => void;
  setFlipVertical: (v: boolean) => void;

  resetToDefaults: () => void;
  configureUsb: () => Promise<void>;
  disconnectClient: () => Promise<void>;
  ffmpegError: string | null;
  setFfmpegError: (err: string | null) => void;
}

const NAV_ITEMS: { id: Page; label: string; icon: React.ReactNode }[] = [
  {
    id: "dashboard",
    label: "Camera",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/>
        <circle cx="12" cy="13" r="3"/>
      </svg>
    ),
  },
  {
    id: "guide",
    label: "Setup Guide",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    ),
  },
  {
    id: "about",
    label: "About",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="8" x2="12" y2="12"/>
        <line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
    ),
  },
];

// Default camera settings
const DEFAULTS = {
  zoom: 1.0,
  torch: false,
  exposure: 0,
  lens: "back",
  focusMode: "auto",
  stabilization: false,
  fps: 30,
  width: 1280,
  height: 720,
};

function App() {
  const [activePage, setActivePage] = useState<Page>("dashboard");
  const [showSettings, setShowSettings] = useState(true);

  // ── Streaming state ──────────────────────────────────────────
  const [isStreaming, setIsStreaming] = useState(false);
  const [clientIp, setClientIp] = useState<string | null>(null);
  const [localIp, setLocalIp] = useState<string | null>(null);
  const [stats, setStats] = useState<{ fps: number; bitrate: number; battery: number } | null>(null);
  const [virtualCamStatus, setVirtualCamStatus] = useState<"idle" | "active" | "error">("idle");
  const [capabilities, setCapabilities] = useState<ResolutionCapability[]>([]);
  const [ffmpegError, setFfmpegError] = useState<string | null>(null);

  // ── USB state ────────────────────────────────────────────────
  const [usbStatus, setUsbStatus] = useState<string | null>(null);
  const [usbError, setUsbError] = useState(false);

  // ── Camera settings ──────────────────────────────────────────
  const [zoom, setZoom] = useState(DEFAULTS.zoom);
  const [torch, setTorch] = useState(DEFAULTS.torch);
  const [exposure, setExposure] = useState(DEFAULTS.exposure);
  const [lens, setLens] = useState(DEFAULTS.lens);
  const [focusMode, setFocusMode] = useState(DEFAULTS.focusMode);
  const [stabilization, setStabilization] = useState(DEFAULTS.stabilization);
  const [fps, setFps] = useState(DEFAULTS.fps);
  const [width, setWidth] = useState(DEFAULTS.width);
  const [height, setHeight] = useState(DEFAULTS.height);

  // ── Stream Effects ───────────────────────────────────────────
  const [flipHorizontal, setFlipHorizontal] = useState(true);
  const [flipVertical, setFlipVertical] = useState(true);


  const resetToDefaults = useCallback(() => {
    setZoom(DEFAULTS.zoom);
    setTorch(DEFAULTS.torch);
    setExposure(DEFAULTS.exposure);
    setLens(DEFAULTS.lens);
    setFocusMode(DEFAULTS.focusMode);
    setStabilization(DEFAULTS.stabilization);
    setFps(DEFAULTS.fps);
    setWidth(DEFAULTS.width);
    setHeight(DEFAULTS.height);
    setFlipHorizontal(true);
    setFlipVertical(true);

  }, []);

  // Update backend with stream effects on change
  useEffect(() => {
    invoke("update_stream_effects", {
      effects: {
        flip_horizontal: flipHorizontal,
        flip_vertical: flipVertical,
      }
    }).catch(console.error);
  }, [flipHorizontal, flipVertical, isStreaming]);

  // Disable right-click on the app
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, []);

  const configureUsb = useCallback(async () => {
    setUsbStatus("Configuring ADB...");
    setUsbError(false);
    try {
      const res = await invoke<string>("setup_usb_forwarding");
      setUsbStatus(res);
    } catch (err: any) {
      setUsbStatus(err.toString());
      setUsbError(true);
    }
  }, []);

  const disconnectClient = useCallback(async () => {
    console.log("[camXlink] Disconnect button clicked, invoking disconnect_client...");
    try {
      await invoke("disconnect_client");
    } catch (err) {
      console.error("Disconnect error:", err);
    }
  }, []);

  useEffect(() => {
    invoke<string>("get_local_ip")
      .then((ip) => setLocalIp(ip))
      .catch(console.error);

    const unlistenConnected = listen<string>("client-connected", (event) => {
      console.log("[camXlink] Event client-connected received:", event.payload);
      setClientIp(event.payload);
      setIsStreaming(true);
      setVirtualCamStatus("active");
      // Clear stale capabilities — new ones arrive via camera-capabilities event
      setCapabilities([]);
      setFfmpegError(null); // Clear any old error
    });

    const unlistenDisconnected = listen("client-disconnected", () => {
      console.log("[camXlink] Event client-disconnected received!");
      setClientIp(null);
      setIsStreaming(false);
      setStats(null);
      setVirtualCamStatus("idle");
      setCapabilities([]);
    });

    const unlistenStats = listen<{ fps: number; bitrate: number; battery: number }>("stream-stats", (event) => {
      setStats(event.payload);
    });

    const unlistenCaps = listen<{ codec: string; resolutions: ResolutionCapability[] }>("camera-capabilities", (event) => {
      if (event.payload?.resolutions && event.payload.resolutions.length > 0) {
        setCapabilities(event.payload.resolutions);
      }
    });

    const unlistenFfmpegMissing = listen<string>("ffmpeg-missing", (event) => {
      console.error("[camXlink] Event ffmpeg-missing received:", event.payload);
      setFfmpegError(event.payload);
    });

    return () => {
      unlistenConnected.then((fn) => fn());
      unlistenDisconnected.then((fn) => fn());
      unlistenStats.then((fn) => fn());
      unlistenCaps.then((fn) => fn());
      unlistenFfmpegMissing.then((fn) => fn());
    };
  }, []);

  // Sync camera settings to phone when streaming (debounced by 50ms to prevent IPC flooding and UI lag)
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isStreaming) {
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
      syncTimeoutRef.current = setTimeout(() => {
        invoke("update_camera_settings", {
          settings: { zoom, torch, exposure, lens, focus_mode: focusMode, width, height, fps, stabilization },
        }).catch(console.error);
      }, 50);
    }
    return () => {
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
    };
  }, [zoom, torch, exposure, lens, focusMode, width, height, fps, stabilization, isStreaming]);

  const shared: AppSharedState = {
    isStreaming, clientIp, localIp, stats,
    zoom, torch, exposure, lens, focusMode, stabilization, fps,
    usbStatus, usbError, virtualCamStatus,
    width, height, capabilities,
    flipHorizontal, flipVertical,
    setZoom, setTorch, setExposure, setLens, setFocusMode,
    setStabilization, setFps, setWidth, setHeight,
    setFlipHorizontal, setFlipVertical,
    resetToDefaults, configureUsb, disconnectClient,
    ffmpegError, setFfmpegError,
  };

  const renderPage = () => {
    switch (activePage) {
      case "dashboard": return <DashboardPage state={shared} showSettings={showSettings} setShowSettings={setShowSettings} />;
      case "guide":     return <GuidePage />;
      case "about":     return <AboutPage />;
    }
  };

  return (
    <div className="app-shell">
      {/* ── Topbar ─────────────────────────────────────────── */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <img src={logo} alt="camXlink logo" className="brand-logo" />
            <span className="brand-name">camXlink</span>
          </div>

          <nav className="topbar-nav">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`nav-item-top ${activePage === item.id ? "nav-item-top-active" : ""}`}
                onClick={() => setActivePage(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="topbar-right">
          <div className="sidebar-status-clean">
            <span className={`status-dot-clean status-dot-${
              isStreaming
                ? (stats && (stats.fps < 15 || stats.bitrate < 1.0) ? "orange" : "green")
                : "red"
            }`} />
            <span className="status-text-clean">
              {isStreaming
                ? (stats && (stats.fps < 15 || stats.bitrate < 1.0)
                    ? `Weak · ${clientIp ?? ""}`
                    : `Live · ${clientIp ?? ""}`)
                : "Disconnected"}
            </span>
          </div>

          {activePage === "dashboard" && (
            <button
              className={`topbar-settings-btn ${showSettings ? "active" : ""}`}
              onClick={() => setShowSettings((v) => !v)}
              title="Toggle Settings"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3"/>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
              </svg>
              <span>Controls</span>
            </button>
          )}
        </div>
      </header>

      {/* ── Main content area ────────────────────────────────── */}
      <main className="app-main">
        {renderPage()}
      </main>
    </div>
  );
}

export default App;
