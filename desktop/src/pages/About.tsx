import logo from "../assets/logo.png";
import { openUrl } from "@tauri-apps/plugin-opener";

export default function AboutPage() {
  const openGithub = async () => {
    try {
      await openUrl("https://github.com/lazyshrey/camXlink");
    } catch (err) {
      console.error("Failed to open GitHub URL:", err);
    }
  };

  return (
    <div className="page-content">
      <div className="about-hero">
        <img src={logo} alt="camXlink" className="about-logo" />
        <h1 className="about-app-name">camXlink</h1>
        <p className="about-version">Version 1.0.2 · Desktop Studio</p>
        <button className="github-btn" onClick={openGithub}>
          <svg className="github-icon" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
          </svg>
          View on GitHub
        </button>
      </div>

      <div className="about-grid">
        <section className="about-card">
          <h3 className="about-card-title">What is camXlink?</h3>
          <p className="about-card-body">
            camXlink turns your Android phone's high-quality camera into a wireless webcam for your PC.
            Use it in Discord, Zoom, Google Meet, OBS, or any app that supports a webcam — no extra hardware needed.
          </p>
        </section>

        <section className="about-card">
          <h3 className="about-card-title">How it works</h3>
          <ul className="about-list">
            <li>Phone streams compressed JPEG frames over Wi-Fi or USB</li>
            <li>Desktop receives frames via TCP and decodes them in real-time</li>
            <li>Frames are fed to a virtual DirectShow camera (camXlink Camera)</li>
            <li>Any app that supports webcams picks it up automatically</li>
          </ul>
        </section>

        <section className="about-card">
          <h3 className="about-card-title">Features</h3>
          <ul className="about-list">
            <li>Up to 4K resolution (3840×2160)</li>
            <li>Remote zoom, exposure, torch, and lens control</li>
            <li>Ultra-wide, main, and front camera switching</li>
            <li>Wi-Fi auto-discovery + USB fallback</li>
            <li>Direct virtual camera (no OBS required)</li>
            <li>Background streaming with persistent notification</li>
            <li>Battery indicator &amp; screen-off mode to save phone power</li>
          </ul>
        </section>

        <section className="about-card">
          <h3 className="about-card-title">Tech Stack</h3>
          <div className="tech-grid">
            <div className="tech-chip">Rust + Tauri 2</div>
            <div className="tech-chip">React + TypeScript</div>
            <div className="tech-chip">React Native (Expo)</div>
            <div className="tech-chip">CameraX (Android)</div>
            <div className="tech-chip">TCP / MJPEG</div>
            <div className="tech-chip">DirectShow (Windows)</div>
          </div>
        </section>

        <section className="about-card">
          <h3 className="about-card-title">Open Ports</h3>
          <div className="port-list">
            <div className="port-row">
              <span className="port-num">9010</span>
              <span className="port-desc">UDP Broadcast — PC discovery beacon</span>
            </div>
            <div className="port-row">
              <span className="port-num">9011</span>
              <span className="port-desc">TCP — Video frame stream receiver</span>
            </div>
            <div className="port-row">
              <span className="port-num">9012</span>
              <span className="port-desc">HTTP MJPEG — Local preview stream</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
