import React, { useState, useEffect, useCallback, useRef } from "react";
import { AppSharedState, ResolutionCapability } from "../App";
import ControlSlider from "../components/ControlSlider";
import MonitorChart from "../components/MonitorChart";

const MJPEG_URL = "http://localhost:9012/live.mjpeg";

// Static fallback resolution list (used if phone didn't send capabilities)
const STATIC_RESOLUTIONS = [
  { label: "720p  (1280×720)",  w: 1280, h: 720,  fps: [30, 60] },
  { label: "1080p (1920×1080)", w: 1920, h: 1080, fps: [30, 60] },
  { label: "1440p (2560×1440)", w: 2560, h: 1440, fps: [30] },
  { label: "4K    (3840×2160)", w: 3840, h: 2160, fps: [30] },
];

function labelFor(cap: { w: number; h: number }) {
  if (cap.w === 1280) return "720p";
  if (cap.w === 1920) return "1080p";
  if (cap.w === 2560) return "1440p";
  if (cap.w === 3840) return "4K";
  return `${cap.w}×${cap.h}`;
}

interface Props {
  state: AppSharedState;
  showSettings: boolean;
  setShowSettings: (show: boolean) => void;
}

export default function DashboardPage({ state, showSettings, setShowSettings }: Props) {
  const {
    isStreaming, clientIp, localIp, stats,
    virtualCamStatus, usbStatus, usbError, configureUsb, disconnectClient,
    zoom, torch, exposure, lens, focusMode, stabilization, fps,
    width: currentWidth, height: currentHeight,
    capabilities,
    flipHorizontal, flipVertical,
    setZoom, setTorch, setExposure, setLens, setFocusMode,
    setStabilization, setFps, setWidth, setHeight,
    setFlipHorizontal, setFlipVertical,
    resetToDefaults,
    ffmpegError,
  } = state;

  // Merge dynamic capabilities with static fallback
  const resList: ResolutionCapability[] = capabilities.length > 0
    ? capabilities
    : STATIC_RESOLUTIONS.map(r => ({ w: r.w, h: r.h, fps: r.fps }));

  const containerRef = useRef<HTMLDivElement>(null);
  const [sidebarSize, setSidebarSize] = useState(320);
  const [isPortrait, setIsPortrait] = useState(window.innerHeight > window.innerWidth);
  const [isDragging, setIsDragging] = useState(false);

  const [monitorMode, setMonitorMode] = useState(false);
  const [statsHistory, setStatsHistory] = useState<{ fps: number; bitrate: number }[]>([]);

  // Resolution/FPS selection (pending until saved)
  const [selectedResKey, setSelectedResKey] = useState(`${currentWidth}x${currentHeight}`);
  const [selectedFps, setSelectedFps] = useState(fps);

  // Available FPS options for the currently selected resolution
  const currentResEntry = resList.find(r => `${r.w}x${r.h}` === selectedResKey);
  const availableFps = currentResEntry?.fps ?? [30];

  // Viewfinder overlay toggles
  const [showFps, setShowFps] = useState(true);
  const [showBitrate, setShowBitrate] = useState(true);
  const [showBattery, setShowBattery] = useState(true);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; visible: boolean } | null>(null);

  // Sync selected resolution when it changes from phone
  useEffect(() => {
    setSelectedResKey(`${currentWidth}x${currentHeight}`);
  }, [currentWidth, currentHeight]);

  // Sync selected FPS when it changes
  useEffect(() => {
    setSelectedFps(fps);
  }, [fps]);

  // Close context menu on outside click
  useEffect(() => {
    const handleGlobalClick = () => setContextMenu(null);
    document.addEventListener("click", handleGlobalClick);
    return () => document.removeEventListener("click", handleGlobalClick);
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, visible: true });
  }, []);

  // Rolling stats history
  useEffect(() => {
    if (!isStreaming) { setStatsHistory([]); return; }
    if (stats) {
      setStatsHistory((prev) => {
        const next = [...prev, { fps: stats.fps, bitrate: stats.bitrate }];
        if (next.length > 40) next.shift();
        return next;
      });
    }
  }, [stats, isStreaming]);

  // Portrait/landscape detection
  useEffect(() => {
    const handleResize = () => setIsPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Draggable divider
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (isPortrait) {
        const newHeight = rect.bottom - e.clientY;
        const minHeight = 160;
        const maxHeight = Math.max(minHeight, rect.height - 180);
        setSidebarSize(Math.min(maxHeight, Math.max(minHeight, newHeight)));
      } else {
        const newWidth = rect.right - e.clientX;
        const minWidth = 260;
        const maxWidth = Math.min(500, Math.max(minWidth, rect.width - 300));
        setSidebarSize(Math.min(maxWidth, Math.max(minWidth, newWidth)));
      }
    };
    const handleMouseUp = () => setIsDragging(false);
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, isPortrait]);



  // Check if resolution or fps is pending (different from committed)
  const resPending = selectedResKey !== `${currentWidth}x${currentHeight}` || selectedFps !== fps;

  const handleSaveQuality = () => {
    const [w, h] = selectedResKey.split("x").map(Number);
    setWidth(w);
    setHeight(h);
    setFps(selectedFps);
  };

  return (
    <div className={`dashboard-container ${isDragging ? "resizing" : ""}`} ref={containerRef}>
      <div className="page-dashboard">
        {/* Preview area */}
        <div className="preview-area" onContextMenu={handleContextMenu}>
          {ffmpegError && (
            <div className="ffmpeg-error-banner">
              <span className="error-icon">⚠️</span>
              <div className="error-content">
                <strong>FFmpeg Missing or Failed</strong>
                <p style={{ margin: "4px 0 0 0", fontSize: "12px", lineHeight: "1.4" }}>{ffmpegError}</p>
              </div>
            </div>
          )}
          {isStreaming ? (
            <div className="stream-wrapper">
              <img
                src={MJPEG_URL}
                className="stream-image"
                alt="Live webcam feed"
                key={clientIp || "stream"}
                style={{
                  transform: `scaleX(${flipHorizontal ? -1 : 1}) scaleY(${flipVertical ? -1 : 1})`
                }}
              />
              {stats && (showFps || showBitrate || showBattery) && (
                <div className="floating-stats">
                  {showFps && <span>{stats.fps} FPS</span>}
                  {showFps && (showBitrate || showBattery) && <span className="stat-sep">·</span>}
                  {showBitrate && <span>{stats.bitrate.toFixed(1)} Mbps</span>}
                  {showBitrate && showBattery && <span className="stat-sep">·</span>}
                  {showBattery && <span>⚡ {stats.battery ?? 100}%</span>}
                </div>
              )}
            </div>
          ) : (
            <div className="placeholder">
              <div className="placeholder-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="14" height="20" x="5" y="2" rx="2"/>
                  <path d="M12 18h.01"/>
                </svg>
              </div>
              <h2 className="placeholder-title">No Camera Connected</h2>
              <p className="placeholder-desc">Open camXlink on your phone and select this computer.</p>
              <div className="setup-steps">
                <div className="setup-step">
                  <span className="step-num">1</span>
                  <span>Open <b>camXlink</b> on your phone</span>
                </div>
                <div className="setup-step">
                  <span className="step-num">2</span>
                  <span>Make sure both devices are on the same Wi-Fi</span>
                </div>
                <div className="setup-step">
                  <span className="step-num">3</span>
                  <span>Tap this computer in the phone's list</span>
                </div>
              </div>
              {localIp && (
                <div className="ip-chip">
                  <span className="ip-chip-label">PC IP</span>
                  <span className="ip-chip-value">{localIp}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom bar */}
        <div className="dashboard-bar">
          <div className="dashboard-bar-left">
            {isStreaming ? (
              <span className="bar-ip">Streaming: {clientIp}</span>
            ) : (
              <span className="bar-idle">Ready</span>
            )}
          </div>
          <div className="dashboard-bar-right">
            {isStreaming && (
              <button
                className="bar-btn bar-btn-danger"
                onClick={disconnectClient}
              >
                Disconnect
              </button>
            )}
            <button
              className="bar-btn"
              onClick={configureUsb}
              title="Set up USB (ADB) connection"
            >
              Configure USB (ADB)
            </button>
            {usbStatus && (
              <span className={`usb-chip ${usbError ? "usb-chip-error" : "usb-chip-ok"}`}>
                {usbStatus.includes("successfully") ? "USB Configured" : usbStatus}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Settings Sidebar */}
      {showSettings && (
        <>
          <div
            className={`resizer-divider ${isPortrait ? "resizer-horizontal" : "resizer-vertical"}`}
            onMouseDown={handleMouseDown}
          />
          <aside
            className="settings-sidebar"
            style={isPortrait ? { height: sidebarSize } : { width: sidebarSize }}
          >
            <div className="sidebar-settings-header">
              <h3 className="sidebar-settings-title">{monitorMode ? "Network Monitor" : "Controls"}</h3>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <label className="toggle" title="Switch to Monitor Mode" style={{ height: "22px" }}>
                  <input
                    type="checkbox"
                    className="toggle-input"
                    checked={monitorMode}
                    onChange={(e) => setMonitorMode(e.target.checked)}
                  />
                  <span className="toggle-track" />
                </label>
                <span style={{ fontSize: "11px", fontWeight: "600", color: monitorMode ? "var(--text-1)" : "var(--text-3)", textTransform: "uppercase", letterSpacing: "0.05em", marginRight: "8px" }}>
                  Monitor
                </span>
                <button
                  className="sidebar-settings-close-btn"
                  onClick={() => setShowSettings(false)}
                  title="Hide Settings"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            </div>

            <div className="sidebar-settings-content">
              {monitorMode ? (
                /* ── Monitor Mode ─────────────────────────────────── */
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <MonitorChart
                    data={statsHistory.map((d) => d.bitrate)}
                    label="Link Speed"
                    currentValue={stats ? `${stats.bitrate.toFixed(2)} Mbps` : "0.00 Mbps"}
                    color="#fafafa"
                    minMax={5}
                    id="bitrate"
                    icon={
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.75 }}>
                        <circle cx="12" cy="12" r="1" />
                        <path d="M12 12v10" />
                        <path d="M9 9a4 4 0 0 1 6 0" />
                        <path d="M6 6a8 8 0 0 1 12 0" />
                        <path d="M3 3a12 12 0 0 1 18 0" />
                      </svg>
                    }
                  />
                  <MonitorChart
                    data={statsHistory.map((d) => d.fps)}
                    label="Framerate"
                    currentValue={stats ? `${stats.fps} FPS` : "0 FPS"}
                    color="#a1a1aa"
                    minMax={30}
                    id="fps"
                    icon={
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.75 }}>
                        <rect width="18" height="18" x="3" y="3" rx="2" />
                        <path d="M7 21v-4" />
                        <path d="M11 21v-8" />
                        <path d="M15 21v-12" />
                        <path d="M19 21V3" />
                      </svg>
                    }
                  />

                  <div className="monitor-diagnostics">
                    <h4 className="settings-section-title">Diagnostics</h4>
                    <div className="diagnostics-grid">
                      <div className="diag-item">
                        <span className="diag-label">Host IP (PC)</span>
                        <span className="diag-value">{localIp || "—"}</span>
                      </div>
                      <div className="diag-item">
                        <span className="diag-label">Client IP (Phone)</span>
                        <span className="diag-value">{clientIp || "—"}</span>
                      </div>
                      <div className="diag-item">
                        <span className="diag-label">Port</span>
                        <span className="diag-value">9011</span>
                      </div>
                      <div className="diag-item">
                        <span className="diag-label">Protocol</span>
                        <span className="diag-value">TCP + MJPEG</span>
                      </div>
                      <div className="diag-item">
                        <span className="diag-label">Virtual Cam</span>
                        <span className={`diag-value ${virtualCamStatus === "active" ? "status-active" : ""}`}>
                          {virtualCamStatus === "active" ? "Active" : "Idle"}
                        </span>
                      </div>
                      <div className="diag-item">
                        <span className="diag-label">Connection</span>
                        <span className={`diag-value ${isStreaming ? (stats && (stats.fps < 15 || stats.bitrate < 1.0) ? "status-weak" : "status-strong") : "status-disconnected"}`}>
                          {isStreaming ? (stats && (stats.fps < 15 || stats.bitrate < 1.0) ? "Weak" : "Strong") : "Disconnected"}
                        </span>
                      </div>
                      {capabilities.length > 0 && (
                        <div className="diag-item" style={{ gridColumn: "span 2" }}>
                          <span className="diag-label">Phone Capabilities</span>
                          <span className="diag-value">{capabilities.length} resolutions detected</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* ── Controls Mode ───────────────────────────────── */
                <>
                  {/* Stream Quality */}
                  <div className="sidebar-settings-section">
                    <h4 className="settings-section-title">
                      Stream Quality
                      {capabilities.length > 0 && (
                        <span className="caps-badge">Phone detected</span>
                      )}
                    </h4>

                    <div className="field-group">
                      <label className="field-label">Resolution</label>
                      <select
                        className="field-select"
                        value={selectedResKey}
                        onChange={(e) => {
                          setSelectedResKey(e.target.value);
                          // Reset FPS to first available for new resolution
                          const found = resList.find(r => `${r.w}x${r.h}` === e.target.value);
                          if (found) setSelectedFps(found.fps[0] ?? 30);
                        }}
                        disabled={!isStreaming}
                      >
                        {resList.map((r) => (
                          <option key={`${r.w}x${r.h}`} value={`${r.w}x${r.h}`}>
                            {labelFor(r)} ({r.w}×{r.h})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field-group">
                      <label className="field-label">Frame Rate</label>
                      <select
                        className="field-select"
                        value={selectedFps}
                        onChange={(e) => setSelectedFps(parseInt(e.target.value))}
                        disabled={!isStreaming}
                      >
                        {availableFps.map((f) => (
                          <option key={f} value={f}>{f} FPS</option>
                        ))}
                      </select>
                    </div>

                    {isStreaming && (
                      <button
                        className={`quality-save-btn ${resPending ? "quality-save-btn-active" : ""}`}
                        disabled={!resPending}
                        onClick={handleSaveQuality}
                      >
                        {resPending ? "Apply Quality Settings" : "Quality Up to Date"}
                      </button>
                    )}
                    {!isStreaming && (
                      <p className="field-hint">Connect phone to enable controls.</p>
                    )}
                  </div>

                  {/* Camera Lens */}
                  <div className="sidebar-settings-section">
                    <h4 className="settings-section-title">Camera</h4>

                    <div className="field-group">
                      <label className="field-label">Lens</label>
                      <select
                        className="field-select"
                        value={lens}
                        onChange={(e) => setLens(e.target.value)}
                        disabled={!isStreaming}
                      >
                        <option value="back">Back Camera (Main)</option>
                        <option value="front">Front Camera</option>
                        <option value="ultra-wide">Ultra-Wide Lens</option>
                      </select>
                    </div>

                    <div className="field-group">
                      <label className="field-label">Focus Mode</label>
                      <select
                        className="field-select"
                        value={focusMode}
                        onChange={(e) => setFocusMode(e.target.value)}
                        disabled={!isStreaming}
                      >
                        <option value="auto">Continuous Auto</option>
                        <option value="manual">Manual Focus</option>
                      </select>
                    </div>
                  </div>

                  {/* Adjustments */}
                  <div className="sidebar-settings-section">
                    <h4 className="settings-section-title">Adjustments</h4>

                    <ControlSlider
                      label="Zoom"
                      value={zoom}
                      min={1.0} max={8.0} step={0.1}
                      display={`${zoom.toFixed(1)}×`}
                      onChange={setZoom}
                      disabled={!isStreaming}
                      minLabel="1×" maxLabel="8×"
                    />

                    <ControlSlider
                      label="Exposure"
                      value={exposure}
                      min={-3} max={3} step={1}
                      display={exposure > 0 ? `+${exposure}` : String(exposure)}
                      onChange={setExposure}
                      disabled={!isStreaming}
                      minLabel="-3" maxLabel="+3"
                    />
                  </div>

                  {/* Lighting & Stabilization */}
                  <div className="sidebar-settings-section">
                    <h4 className="settings-section-title">Lighting & Stabilization</h4>

                    <div className="field-toggle-row">
                      <div>
                        <p className="field-label" style={{ margin: 0 }}>Torch / Flashlight</p>
                        <p className="field-hint">Use phone's flash as fill light</p>
                      </div>
                      <label className="toggle">
                        <input
                          type="checkbox"
                          className="toggle-input"
                          checked={torch}
                          onChange={(e) => setTorch(e.target.checked)}
                          disabled={!isStreaming}
                        />
                        <span className="toggle-track" />
                      </label>
                    </div>

                    <div className="field-toggle-row">
                      <div>
                        <p className="field-label" style={{ margin: 0 }}>Video Stabilization</p>
                        <p className="field-hint">Enable OIS / EIS on the phone</p>
                      </div>
                      <label className="toggle">
                        <input
                          type="checkbox"
                          className="toggle-input"
                          checked={stabilization}
                          onChange={(e) => setStabilization(e.target.checked)}
                          disabled={!isStreaming}
                        />
                        <span className="toggle-track" />
                      </label>
                    </div>
                  </div>

                  {/* Stream Effects */}
                  <div className="sidebar-settings-section">
                    <h4 className="settings-section-title">Stream Effects</h4>

                    <div className="field-toggle-row">
                      <div>
                        <p className="field-label" style={{ margin: 0 }}>Flip Horizontal</p>
                        <p className="field-hint">Mirror the stream horizontally</p>
                      </div>
                      <label className="toggle">
                        <input
                          type="checkbox"
                          className="toggle-input"
                          checked={flipHorizontal}
                          onChange={(e) => setFlipHorizontal(e.target.checked)}
                          disabled={!isStreaming}
                        />
                        <span className="toggle-track" />
                      </label>
                    </div>

                    <div className="field-toggle-row">
                      <div>
                        <p className="field-label" style={{ margin: 0 }}>Flip Vertical</p>
                        <p className="field-hint">Flip the stream vertically</p>
                      </div>
                      <label className="toggle">
                        <input
                          type="checkbox"
                          className="toggle-input"
                          checked={flipVertical}
                          onChange={(e) => setFlipVertical(e.target.checked)}
                          disabled={!isStreaming}
                        />
                        <span className="toggle-track" />
                      </label>
                    </div>
                  </div>

                  {/* Stream Info */}
                  <div className="sidebar-settings-section">
                    <h4 className="settings-section-title">Stream Info</h4>
                    <div className="info-rows">
                      <div className="info-row">
                        <span className="info-row-label">Stream URL</span>
                        <code className="info-row-value">http://localhost:9012/live.mjpeg</code>
                      </div>
                      <div className="info-row">
                        <span className="info-row-label">Protocol</span>
                        <span className="info-row-value">TCP + MJPEG</span>
                      </div>
                      <div className="info-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: "8px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                          <span className="info-row-label">Virtual Camera Target</span>
                          <span className="info-row-value">
                            {virtualCamStatus === "active" ? "✓ Active" : "Idle"}
                          </span>
                        </div>
                        <select className="field-select" style={{ width: "100%", padding: "4px" }} defaultValue="camxlink">
                          <option value="obs">OBS Virtual Camera</option>
                          <option value="camxlink">camXlink Camera</option>
                        </select>
                        <p className="field-hint" style={{ marginTop: "4px" }}>
                          Run <code>desktop/scripts/register_camxlink.bat</code> as Admin to apply the camXlink name to Windows.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Reset to defaults */}
                  <div className="sidebar-settings-section">
                    <button
                      className="reset-defaults-btn"
                      onClick={resetToDefaults}
                      title="Reset all camera controls to factory defaults"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                        <path d="M3 3v5h5"/>
                      </svg>
                      Reset to Defaults
                    </button>
                  </div>
                </>
              )}
            </div>
          </aside>
        </>
      )}

      {/* Right-click context menu on viewfinder */}
      {contextMenu?.visible && (
        <div
          className="custom-context-menu"
          style={{ position: "fixed", left: contextMenu.x, top: contextMenu.y, zIndex: 1000 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="context-menu-title">Viewfinder Display</div>
          <div className="context-menu-divider" />
          <button className={`context-menu-item ${showFps ? "active" : ""}`} onClick={() => setShowFps(v => !v)}>
            <span className="context-menu-check">{showFps ? "✓" : ""}</span>
            <span>Show FPS</span>
          </button>
          <button className={`context-menu-item ${showBitrate ? "active" : ""}`} onClick={() => setShowBitrate(v => !v)}>
            <span className="context-menu-check">{showBitrate ? "✓" : ""}</span>
            <span>Show Bitrate</span>
          </button>
          <button className={`context-menu-item ${showBattery ? "active" : ""}`} onClick={() => setShowBattery(v => !v)}>
            <span className="context-menu-check">{showBattery ? "✓" : ""}</span>
            <span>Show Battery</span>
          </button>
        </div>
      )}
    </div>
  );
}
