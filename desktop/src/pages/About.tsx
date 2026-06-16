import logo from "../assets/logo.png";

export default function AboutPage() {
  return (
    <div className="page-content">
      <div className="about-hero">
        <img src={logo} alt="camXlink" className="about-logo" />
        <h1 className="about-app-name">camXlink</h1>
        <p className="about-version">Version 1.0.0 · Desktop Studio</p>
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
