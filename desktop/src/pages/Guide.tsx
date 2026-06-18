import { useState } from "react";

const MJPEG_URL = "http://localhost:9012/live.mjpeg";

export default function GuidePage() {
  const [copied, setCopied] = useState(false);

  const copyUrl = async () => {
    try { await navigator.clipboard.writeText(MJPEG_URL); } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="page-content">
      <div className="page-header">
        <h1 className="page-title">Setup Guide</h1>
        <p className="page-desc">How to use camXlink as a webcam in Discord, Zoom, Teams, OBS, and more.</p>
      </div>

      <div className="guide-sections">
        {/* ── Virtual Camera (auto) ───────────────────────────── */}
        <section className="guide-card guide-card-highlight">
          <div className="guide-card-header">
            <span className="guide-badge guide-badge-new">AUTO</span>
            <h3 className="guide-card-title">Direct Virtual Camera — No OBS Needed</h3>
          </div>
          <p className="guide-card-body">
            camXlink automatically registers itself as a <b>virtual DirectShow camera</b> on your Windows PC.
            As soon as your phone connects, the camera named <b>"camXlink Camera"</b> appears in Discord, Zoom, Teams, and any app that supports webcams.
          </p>
          <div className="guide-steps">
            <div className="guide-step-item">
              <span className="guide-step-number">1</span>
              <span className="guide-step-content">Open <b>camXlink</b> on your phone and connect to this PC</span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">2</span>
              <span className="guide-step-content">In <b>Discord</b>: User Settings → Voice & Video → Camera → select <b>camXlink Camera</b></span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">3</span>
              <span className="guide-step-content">In <b>Zoom</b>: Settings → Video → Camera → select <b>camXlink Camera</b></span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">4</span>
              <span className="guide-step-content">In <b>Teams</b>: Settings → Devices → Camera → select <b>camXlink Camera</b></span>
            </div>
          </div>
          <div className="guide-note guide-note-info">
            💡 The virtual camera activates automatically when your phone's camera stream starts.
          </div>
        </section>

        {/* ── OBS method ─────────────────────────────────────── */}
        <section className="guide-card">
          <h3 className="guide-card-title">Alternative: OBS Studio Method</h3>
          <p className="guide-card-body">
            If the direct virtual camera is not working, you can use <b>OBS Studio</b> as a bridge.
          </p>
          <div className="url-row">
            <code className="url-code">{MJPEG_URL}</code>
            <button className={`copy-btn ${copied ? "copy-btn-done" : ""}`} onClick={copyUrl}>
              {copied ? "✓ Copied" : "Copy URL"}
            </button>
          </div>
          <div className="guide-steps">
            <div className="guide-step-item">
              <span className="guide-step-number">1</span>
              <span className="guide-step-content">Install <a href="https://obsproject.com" className="guide-link" target="_blank" rel="noreferrer">OBS Studio</a> (free)</span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">2</span>
              <span className="guide-step-content">Add a <b>Media Source</b> — uncheck "Local File" and paste the URL above</span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">3</span>
              <span className="guide-step-content">Click <b>Start Virtual Camera</b> in OBS</span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">4</span>
              <span className="guide-step-content">Select <b>OBS Virtual Camera</b> in Discord/Zoom/Teams camera settings</span>
            </div>
          </div>
        </section>

        {/* ── USB method ─────────────────────────────────────── */}
        <section className="guide-card">
          <h3 className="guide-card-title">USB Connection (No Wi-Fi Required)</h3>
          <p className="guide-card-body">
            Connect your phone with a USB cable for a more stable, zero-latency connection.
          </p>
          <div className="guide-steps">
            <div className="guide-step-item">
              <span className="guide-step-number">1</span>
              <span className="guide-step-content">Enable <b>USB Debugging</b> on your Android phone (Developer Options)</span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">2</span>
              <span className="guide-step-content">Connect your phone via USB cable</span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">3</span>
              <span className="guide-step-content">In camXlink Desktop: go to <b>Camera</b> → click <b>Configure USB (ADB)</b></span>
            </div>
            <div className="guide-step-item">
              <span className="guide-step-number">4</span>
              <span className="guide-step-content">In the phone app: tap <b>Connect via USB</b></span>
            </div>
          </div>
          <div className="guide-note">
            📋 Requires Android Platform Tools (ADB) to be installed and in your system PATH.
          </div>
        </section>

        {/* ── Troubleshooting ─────────────────────────────────── */}
        <section className="guide-card">
          <h3 className="guide-card-title">Troubleshooting</h3>
          <div className="trouble-list">
            <details className="trouble-item">
              <summary className="trouble-summary">
                <span>Phone can't find PC</span>
                <span className="trouble-arrow">▼</span>
              </summary>
              <div className="trouble-content">
                Make sure both devices are on the same Wi-Fi network. Check Windows Firewall allows port 9011.
              </div>
            </details>
            <details className="trouble-item">
              <summary className="trouble-summary">
                <span>Virtual camera not showing</span>
                <span className="trouble-arrow">▼</span>
              </summary>
              <div className="trouble-content">
                Restart the target app (Discord, Zoom) after connecting your phone. The camera registers when streaming starts.
              </div>
            </details>
            <details className="trouble-item">
              <summary className="trouble-summary">
                <span>Low frame rate / lag</span>
                <span className="trouble-arrow">▼</span>
              </summary>
              <div className="trouble-content">
                Use USB connection or lower resolution to 720p. Avoid 4K on crowded Wi-Fi networks.
              </div>
            </details>
            <details className="trouble-item">
              <summary className="trouble-summary">
                <span>Black screen in Discord</span>
                <span className="trouble-arrow">▼</span>
              </summary>
              <div className="trouble-content">
                Disconnect and reconnect the phone. If using OBS, verify the Media Source URL is correct and OBS Virtual Camera is started.
              </div>
            </details>
          </div>
        </section>
      </div>
    </div>
  );
}
