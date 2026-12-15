import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDown,
  ArrowUpRight,
  ArrowRight,
  Check,
  ChevronRight,
  ChevronDown,
  Code2,
  Files,
  Search,
  GitBranch,
  Play,
  Users,
  Sparkles,
  Settings,
  PanelBottom,
  Command,
  Plus,
  X,
  CheckCheck,
  Zap,
  Shield,
  Monitor,
  Terminal,
  Globe,
  MousePointer2,
} from "lucide-react";
import "./style.css";
type Artifact = {
  os: string;
  arch: string;
  format: string;
  url: string;
  sha256: string;
};
const Windows = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor">
    <path d="M1 3 9 2v7H1zm10-1 8-1v8h-8zM1 11h8v7l-8-1zm10 0h8v8l-8-1z" />
  </svg>
);
const Apple = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.1 12.3c0-2 1.7-3 1.8-3.1-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.6 0-3 .9-3.9 2.2-1.6 2.8-.4 6.9 1.2 9.2.8 1.1 1.7 2.3 2.9 2.2 1.1 0 1.6-.7 3-.7 1.4 0 1.8.7 3 .7 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.5 1.3-2.6-.1 0-2.6-1-2.6-4zM14.7 6c.6-.8 1.1-1.8 1-2.9-.9.1-2 .6-2.7 1.4-.6.7-1.2 1.8-1 2.8 1 .1 2.1-.5 2.7-1.3z" />
  </svg>
);
function App() {
  const [os, setOs] = useState("windows"),
    [feature, setFeature] = useState("ai"),
    [platform, setPlatform] = useState("windows"),
    [arch, setArch] = useState("x64"),
    [format, setFormat] = useState("exe"),
    [notice, setNotice] = useState(""),
    [release, setRelease] = useState<{
      version: string;
      artifacts: Artifact[];
    }>({ version: "0.1.0", artifacts: [] });
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    setOs(mac ? "mac" : "windows");
    setPlatform(mac ? "mac" : "windows");
    setArch(mac ? "arm64" : "x64");
    setFormat(mac ? "dmg" : "exe");
    fetch("/releases.json")
      .then((r) => r.json())
      .then(setRelease)
      .catch(() =>
        setNotice(
          "Release information is unavailable. Please try again later.",
        ),
      );
  }, []);
  function download(o: string, a: string, f: string) {
    const item = release.artifacts.find(
      (x) => x.os === o && x.arch === a && x.format === f,
    );
    if (item) {
      const link = document.createElement("a");
      link.href = item.url;
      link.download = "";
      link.click();
      setNotice(
        "Your download is starting. Installation instructions are below.",
      );
    } else {
      setNotice(
        `Relay ${release.version} for ${o === "mac" ? "macOS" : "Windows"} ${a} (${f}) is not published yet. This is the development preview.`,
      );
      document
        .getElementById("downloads")
        ?.scrollIntoView({ behavior: "smooth" });
    }
  }
  return (
    <>
      <header className="header wrap">
        <a className="brand" href="#">
          <img src="/icon.svg" alt="" />
          relay<span className="brand-dot">®</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#experience">The experience</a>
          <a href="#features">Built for your flow</a>
          <a href="#downloads">
            Downloads <ArrowUpRight size={13} />
          </a>
        </nav>
        <a href="#downloads" className="nav-download">
          Get Relay <ArrowDown size={14} />
        </a>
      </header>
      <main>
        <section className="hero wrap">
          <div className="release-badge">
            <span /> INTRODUCING RELAY <i /> v{release.version}{" "}
            <ChevronRight size={12} />
          </div>
          <h1>
            Your ideas. Your people.
            <br />
            <span>One place to build.</span>
          </h1>
          <p>
            A familiar code editor. An AI that gets your context. Your team,
            right there.
            <br className="desktop-break" /> Meet the desktop workspace that
            brings it all together.
          </p>
          <div className="hero-actions">
            <button
              className={os === "mac" ? "primary" : "secondary"}
              onClick={() => download("mac", "arm64", "dmg")}
            >
              <Apple /> Download for macOS <ArrowDown size={16} />
            </button>
            <button
              className={os === "windows" ? "primary" : "secondary"}
              onClick={() => download("windows", "x64", "exe")}
            >
              <Windows /> Download for Windows <ArrowDown size={16} />
            </button>
          </div>
          <div className="hero-notes">
            <span>
              <Check size={12} /> Free to get started
            </span>
            <span className="tiny-dot" /> macOS & Windows 10 / 11{" "}
            <span className="tiny-dot" /> Your code stays yours
          </div>
          <div className="preview-topline">
            <span>
              <span className="live-dot" /> YOUR NEXT GREAT IDEA STARTS HERE
            </span>
            <span>Feels familiar. Works together.</span>
          </div>
          <div className="ide-preview" id="experience">
            <div className="ide-title">
              <div className="traffic">
                <i />
                <i />
                <i />
              </div>
              <span className="preview-menu">
                File &nbsp; Edit &nbsp; View &nbsp; Go &nbsp; Run &nbsp;
                Terminal
              </span>
              <div className="command">
                <Search size={11} /> launchpad — Relay <span>⌘ K</span>
              </div>
              <div className="preview-avatars">
                <b>J</b>
                <b>M</b>
                <b>A</b>
                <span>3 online</span>
              </div>
            </div>
            <div className="ide-body">
              <div className="activity">
                <Files />
                <Search />
                <GitBranch />
                <Play />
                <Users
                  className={feature === "multiplayer" ? "selected" : ""}
                />
                <Sparkles className={feature === "ai" ? "selected" : ""} />
                <Settings className="activity-bottom" />
              </div>
              <aside className="file-tree">
                <div>
                  EXPLORER <span>···</span>
                </div>
                <p>⌄ &nbsp; LAUNCHPAD</p>
                <ul>
                  <li>
                    ⌄ &nbsp; <span className="folder">▰</span> src
                  </li>
                  <li className="indent">
                    ⌄ &nbsp; <span className="folder">▰</span> components
                  </li>
                  <li className="indent2">
                    <span className="react">⚛</span> Header.tsx
                  </li>
                  <li className="indent2">
                    <span className="react">⚛</span> Hero.tsx
                  </li>
                  <li className="file-selected indent">
                    <span className="react">⚛</span> App.tsx{" "}
                    <span className="modified">M</span>
                  </li>
                  <li className="indent">
                    <span className="css-file">#</span> globals.css
                  </li>
                  <li className="indent">
                    <span className="ts">TS</span> main.tsx
                  </li>
                  <li>
                    › &nbsp; <span className="folder">▰</span> public
                  </li>
                  <li>
                    <span className="json">{`{}`}</span> package.json
                  </li>
                  <li>
                    <span className="info">ⓘ</span> README.md
                  </li>
                </ul>
                <div className="tree-bottom">
                  › &nbsp; OUTLINE
                  <br />› &nbsp; TIMELINE
                </div>
              </aside>
              <div className="preview-editor">
                <div className="editor-tabs">
                  <span className="active-tab">
                    <span className="react">⚛</span> App.tsx <i />{" "}
                    <X size={11} />
                  </span>
                  <span>
                    <span className="css-file">#</span> globals.css{" "}
                    <X size={11} />
                  </span>
                  <Play size={12} className="run-icon" />
                </div>
                <div className="breadcrumbs">
                  src <ChevronRight /> App.tsx <ChevronRight /> <span>App</span>
                </div>
                <div className="code-area">
                  <div className="line-numbers">
                    {Array.from({ length: 19 }, (_, i) => (
                      <div key={i}>{i + 1}</div>
                    ))}
                  </div>
                  <pre>
                    <code>
                      <span className="purple">import</span> {"{ useState }"}{" "}
                      <span className="purple">from</span>{" "}
                      <span className="green">'react'</span>;<br />
                      <span className="purple">import</span> {"{ Header }"}{" "}
                      <span className="purple">from</span>{" "}
                      <span className="green">'./components/Header'</span>;
                      <br />
                      <span className="purple">import</span> {"{ Hero }"}{" "}
                      <span className="purple">from</span>{" "}
                      <span className="green">'./components/Hero'</span>;<br />
                      <br />
                      <span className="purple">
                        export default function
                      </span>{" "}
                      <span className="yellow">App</span>() {"{"}
                      <br /> <span className="purple">const</span> [count,
                      setCount] = <span className="yellow">useState</span>(
                      <span className="orange">0</span>);
                      <br />
                      <br />{" "}
                      <span className="comment">
                        // A little idea. A big possibility.
                      </span>
                      <br /> <span className="purple">return</span> (<br /> &lt;
                      <span className="red">main</span>{" "}
                      <span className="yellow">className</span>=
                      <span className="green">"app"</span>&gt;
                      <br /> &lt;<span className="yellow">Header</span> /&gt;
                      <br /> &lt;<span className="yellow">Hero</span>
                      <br /> <span className="yellow">title</span>=
                      <span className="green">"Build something great."</span>
                      <br />
                      <span className={feature === "ai" ? "ghost-line" : ""}>
                        {" "}
                        <span className="yellow">subtitle</span>=
                        <span className="green">"Better, together."</span>
                        {feature === "ai" && <kbd>Tab ↹</kbd>}
                      </span>
                      <br /> /&gt;
                      <br /> &lt;/<span className="red">main</span>&gt;
                      <br /> );
                      <br />
                      {"}"}
                    </code>
                  </pre>
                  {feature === "multiplayer" && (
                    <div className="collab-cursor">
                      <span>Maya</span>
                      <MousePointer2 size={16} />
                    </div>
                  )}
                  {feature === "fix" && (
                    <div className="fix-pill">
                      <CheckCheck size={14} /> Missing import fixed{" "}
                      <span>↶ Undo</span>
                    </div>
                  )}
                </div>
                <div className="preview-terminal">
                  <div>
                    <span>
                      PROBLEMS <small>0</small>
                    </span>
                    <span>OUTPUT</span>
                    <span className="terminal-selected">TERMINAL</span>
                    <Plus size={12} />
                    <PanelBottom size={12} />
                  </div>
                  <pre>
                    <span className="green">❯</span> npm run dev
                    <br />
                    <br /> <span className="green">VITE</span> ready in{" "}
                    <span className="bright">142 ms</span>
                    <br /> <span className="green">➜</span> Local:{" "}
                    <span className="blue">http://localhost:5173/</span>
                    <br />{" "}
                    <span className="comment">
                      ➜ press h + enter to show help
                    </span>
                  </pre>
                </div>
              </div>
              <aside className="preview-ai">
                <div className="ai-title">
                  <Sparkles size={13} /> RELAY AI <Plus size={12} />
                  <span>···</span>
                </div>
                <div className="context-chip">
                  <span className="react">⚛</span> App.tsx <Check size={10} />
                </div>
                <div className="user-prompt">
                  How can I make this hero section feel more welcoming?
                </div>
                <div className="ai-answer">
                  <span className="ai-mark">✳</span>
                  <span>
                    Let's give it a little personality.
                    <br />
                    <br />A warm headline and a clear next step can make all the
                    difference.
                  </span>
                </div>
                <div className="ai-snippet">
                  <span>
                    App.tsx <small>+2 −2</small>
                  </span>
                  <code>
                    title="Your next big idea
                    <br /> starts here."
                    <br />
                    subtitle="Let's build it
                    <br /> together."
                  </code>
                </div>
                <div className="ai-applied">
                  <CheckCheck size={12} /> Context-aware. Always by your side.
                </div>
                <div className="ai-input">
                  Ask anything, or dream up something new…
                  <div>
                    <span>@ Add context</span>
                    <span>↵</span>
                  </div>
                </div>
                <div className="ai-model">
                  <span className="live-dot" /> Your model. Your choice.{" "}
                  <ChevronDown size={10} />
                </div>
              </aside>
            </div>
            <div className="preview-status">
              <span>
                <GitBranch size={11} /> main* &nbsp; ↻ &nbsp; ⓧ 0 &nbsp; ⚠ 0
              </span>
              <span>
                <CheckCheck size={11} /> Auto-fix on <Users size={11} /> 3
                connected
              </span>
              <span>
                Ln 14, Col 43 &nbsp; UTF-8 &nbsp; TypeScript JSX &nbsp;{" "}
                <Sparkles size={11} /> AI ready
              </span>
            </div>
          </div>
          <div className="preview-controls" aria-label="Preview features">
            <span>TAKE A CLOSER LOOK</span>
            <button
              className={feature === "ai" ? "active" : ""}
              onClick={() => setFeature("ai")}
            >
              <Sparkles size={14} /> AI, in your flow
            </button>
            <button
              className={feature === "fix" ? "active" : ""}
              onClick={() => setFeature("fix")}
            >
              <CheckCheck size={14} /> Mistakes, handled
            </button>
            <button
              className={feature === "multiplayer" ? "active" : ""}
              onClick={() => setFeature("multiplayer")}
            >
              <Users size={14} /> Better together
            </button>
            <span className="preview-label">
              Interactive preview · desktop app
            </span>
          </div>
        </section>
        <section className="features wrap" id="features">
          <div className="section-eyebrow">LESS FRICTION. MORE CREATION.</div>
          <div className="section-heading">
            <h2>
              Everything you need.
              <br />
              <span>Right where you need it.</span>
            </h2>
            <p>
              Stay in the zone, from your first line
              <br />
              to your next big release.
            </p>
          </div>
          <div className="feature-grid">
            <article>
              <div className="feature-icon">
                <Sparkles />
              </div>
              <h3>A second pair of hands.</h3>
              <p>
                From the next line to the bigger picture. Get suggestions, edit
                inline, and talk through ideas with AI that understands your
                code.
              </p>
              <span>YOUR FAVORITE MODELS. ONE WORKSPACE.</span>
              <div className="model-chips">
                <span>◉ OpenAI</span>
                <span>✳ Claude</span>
                <span>✧ Gemini</span>
                <span>◌ Ollama</span>
              </div>
            </article>
            <article>
              <div className="feature-icon">
                <Zap />
              </div>
              <h3>Find your flow. Keep it.</h3>
              <p>
                Catch the little mistakes before they become big distractions.
                Helpful diagnostics and one-click fixes keep you moving.
              </p>
              <div className="mini-fix">
                <span>
                  <CheckCheck size={15} /> Looking good.
                </span>
                <small>
                  Auto-fix: on save <ChevronDown size={11} />
                </small>
              </div>
            </article>
            <article>
              <div className="feature-icon">
                <Users />
              </div>
              <h3>Same code. Same moment.</h3>
              <p>
                Share a room, not your screen. Edit together with live cursors,
                shared context, and a terminal that keeps everyone in sync.
              </p>
              <div className="mini-session">
                <div className="preview-avatars">
                  <b>J</b>
                  <b>M</b>
                  <b>A</b>
                </div>
                <span>
                  Your team is here.
                  <small>
                    <span className="live-dot" /> Ready when you are
                  </small>
                </span>
              </div>
            </article>
          </div>
          <div className="trust-row">
            <span>
              <Code2 /> A familiar, keyboard-first editor
            </span>
            <span>
              <Terminal /> Real terminal. Real possibilities.
            </span>
            <span>
              <Shield /> Local files. Full control.
            </span>
            <span>
              <Globe /> Windows & macOS
            </span>
          </div>
        </section>
        <section className="download-section wrap" id="downloads">
          <div className="download-copy">
            <span className="section-eyebrow">
              MAKE ROOM FOR YOUR NEXT IDEA
            </span>
            <h2>
              Good things
              <br />
              start with a download<span>.</span>
            </h2>
            <p>
              Your workspace is waiting. Pick your platform
              <br />
              and make yourself at home.
            </p>
            <span className="version-note">
              <span className="live-dot" /> Relay v{release.version}{" "}
              <span>·</span> Development preview
            </span>
          </div>
          <div className="download-card">
            <div className="platform-tabs">
              <button
                className={platform === "windows" ? "active" : ""}
                onClick={() => {
                  setPlatform("windows");
                  setArch("x64");
                  setFormat("exe");
                }}
              >
                <Windows /> Windows {os === "windows" && <small>YOUR OS</small>}
              </button>
              <button
                className={platform === "mac" ? "active" : ""}
                onClick={() => {
                  setPlatform("mac");
                  setArch("arm64");
                  setFormat("dmg");
                }}
              >
                <Apple /> macOS {os === "mac" && <small>YOUR OS</small>}
              </button>
            </div>
            <div className="download-card-body">
              <div className="download-title">
                <h3>
                  {platform === "windows"
                    ? "Made for Windows."
                    : "At home on your Mac."}
                </h3>
                <Monitor size={23} />
              </div>
              <p>
                {platform === "windows"
                  ? "Windows 10 / 11 · 64-bit"
                  : "macOS 12 or later · Apple Silicon & Intel"}
              </p>
              <div className="download-options">
                <label>
                  Architecture
                  <select
                    value={arch}
                    onChange={(e) => setArch(e.target.value)}
                  >
                    <option value={platform === "windows" ? "x64" : "arm64"}>
                      {platform === "windows"
                        ? "Intel / AMD (x64)"
                        : "Apple Silicon (M1 or later)"}
                    </option>
                    <option value={platform === "windows" ? "arm64" : "x64"}>
                      {platform === "windows"
                        ? "Windows on ARM (ARM64)"
                        : "Intel (x64)"}
                    </option>
                  </select>
                </label>
                <label>
                  Installer
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                  >
                    {platform === "windows" ? (
                      <>
                        <option value="exe">.exe installer</option>
                        <option value="msi">.msi package</option>
                      </>
                    ) : (
                      <option value="dmg">.dmg disk image</option>
                    )}
                  </select>
                </label>
              </div>
              <button
                className="primary full"
                onClick={() => download(platform, arch, format)}
              >
                <ArrowDown size={17} /> Download for{" "}
                {platform === "windows" ? "Windows" : "macOS"}
                <ArrowRight size={16} />
              </button>
              <p className="requirements">
                4 GB RAM minimum · 1 GB free disk space
              </p>
              <p className="requirements">
                {platform === "windows"
                  ? "Unsigned development build. Windows may show a publisher warning."
                  : "macOS installers are coming soon and are not available yet."}
              </p>
              <details>
                <summary>
                  Up and running in a minute <ChevronDown size={13} />
                </summary>
                <ol>
                  {platform === "windows" ? (
                    <>
                      <li>Download the installer for your processor.</li>
                      <li>Run the .exe or .msi and follow the setup steps.</li>
                      <li>Open Relay and choose your project folder.</li>
                    </>
                  ) : (
                    <>
                      <li>Open the downloaded .dmg file.</li>
                      <li>Drag Relay to your Applications folder.</li>
                      <li>Launch Relay and open a project folder.</li>
                    </>
                  )}
                </ol>
                <p>
                  Install language runtimes separately to run code. AI needs a
                  configured provider; multiplayer needs a reachable Relay
                  server.
                </p>
              </details>
            </div>
          </div>
        </section>
        {notice && (
          <div className="toast" role="status">
            <span>{notice}</span>
            <button
              aria-label="Dismiss notification"
              onClick={() => setNotice("")}
            >
              <X size={17} />
            </button>
          </div>
        )}
        <section className="closing wrap">
          <div className="brand">
            <img src="/icon.svg" alt="" /> Built for the way you build.
          </div>
          <span>On your desktop. In your element.</span>
        </section>
      </main>
      <footer className="wrap">
        <span>
          © {new Date().getFullYear()} Relay. Make something that matters.
        </span>
        <div>
          <a href="#downloads">System requirements</a>
          <a href="#experience">
            Explore Relay <ArrowUpRight size={12} />
          </a>
          <span>
            <span className="live-dot" /> Crafted for developers
          </span>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
