# Relay

A desktop code editor and a separate, download-only website. The public site contains a read-only interactive illustration, never an editor or a login wall.

Public download website: **https://relay-code-editor-philip.p10603797.chatgpt.site**. This hosted page works without a local development server or sign-in. Windows x64/ARM64 EXE and MSI files are stored in the site's R2 bucket. macOS installers have not been published.

The separate Sites checkout is `sites/relay-download/`; `.openai/hosting.json` preserves its project identity. After rebuilding the web page, run `node scripts/sync-hosted-site.mjs`, then build and publish that checkout with the Sites workflow. Installers are never embedded in the page bundle. `scripts/upload-hosted-releases.mjs` accepts an origin and temporary upload key through hidden stdin; provision `RELEASE_UPLOAD_KEY` only during an upload, then remove it and redeploy. `node scripts/verify-hosted-releases.mjs` downloads and checks every public installer against the release manifest. Keep the upload key out of Git and command arguments.

## Projects

- `web-download-page/`: React + TypeScript download portal, responsive dark design, OS detection, architecture/package selection, installation instructions and a release manifest.
- `desktop-app/`: Electron + React + TypeScript, Monaco, xterm/node-pty, provider configuration and Yjs collaboration.
- `multiplayer-signaling-server/`: Yjs WebSocket relay with room validation, origin checks, connection limits and a health endpoint.

## Development

Use Node.js 22 or newer and npm. From this directory:

```sh
npm install
npm run dev
```

The download site runs at `http://localhost:5173`. In separate terminals:

```sh
npm run dev:server
npm run dev:desktop
```

The desktop renderer's development server is on `127.0.0.1:5174`; it displays a desktop-only notice if opened in an ordinary browser. Coding requires the Electron application. The native application is never embedded into the public site.

Packaging uses node-pty's bundled N-API prebuilds (`npmRebuild: false`); the Windows x64 prebuild has been smoke-tested inside Electron. If developing a custom native build, run `npm run rebuild -w desktop-app`. Native compilation requires Visual Studio C++ Build Tools including the matching Spectre-mitigated libraries on Windows, or Xcode Command Line Tools on macOS. Windows 10/11 x64 and ARM64, and macOS 12+ Intel and Apple Silicon are configured targets. Building is not evidence of native compatibility: test each installer on its target architecture.

## Desktop workflows

- Open a folder with Ctrl/Cmd+O. Select files, edit in tabs and save with Ctrl/Cmd+S. Right-click a file to rename or move it to the OS trash. The plus button creates files or folders; end the path with `/` for a folder. Drag a file into a folder to move it. Refresh the tree after external disk changes.
- F5 or Ctrl+Alt+N saves and runs the active file in a real PTY. JavaScript, TypeScript (Node's strip-types mode), Python, Go, Java single-file source, Rust, C and C++ have runners. Install the corresponding runtime/compiler separately. TSX and full TypeScript project builds need project scripts. C/C++/Rust runs write `.relay-run` beside the source. Ctrl+C or the square toolbar button stops a program. For HTML/CSS and project frameworks, launch your project's development command in the terminal.
- The terminal provides PowerShell/CMD profiles on Windows and zsh/bash profiles on macOS. Changing profiles restarts the terminal. Run HTML files in the system browser; project servers still use terminal commands. Git status is shown in Source Control; Git operations use the terminal.
- Ctrl/Cmd+Shift+P opens commands and file search. Ctrl/Cmd+I requests an AI edit, shows a diff and applies accepted edits as one undoable operation. Stale proposals are rejected when the model changes. Inline completions are debounced, displayed as ghost text, accepted with Tab and dismissed with Escape.
- Configure Ollama, OpenAI, Anthropic or Gemini in Settings. Model IDs are editable; availability depends on the account/provider. Ollama defaults to `qwen2.5-coder:7b` and requires a running local Ollama installation with that model downloaded. Hosted keys are encrypted with Electron safeStorage and are never returned to the renderer. Chat and edits stream through the main process. Chat context includes the current file, selection, workspace paths and recent terminal output. Do not submit sensitive context to a provider unless you intend to share it.
- Monaco supplies JavaScript/TypeScript, JSON, HTML and CSS language services and syntax highlighting for other languages. JavaScript/TypeScript diagnostics feed a live Fix It helper and Problems suggestions. Auto-Fix can correct an unambiguous compiler spelling suggestion or a compiler-reported missing closing delimiter at end of file. Other code fixes, including imports, remain explicit choices. Every correction is undoable; undo suppresses immediate reapplication. On Save also formats the document. Optional background AI review sends the active file to the configured provider after a typing pause and displays potential logic bugs as warnings. AI fixes use the reviewed edit flow.
- Enter a request in AI chat and choose **Generate multi-file edit** to review up to 20 proposed files. The request includes up to 40 text files / 100,000 characters and a list of workspace paths. All proposed files have a diff; **Accept all & save** validates original disk contents before writing. **Undo last workspace edit** in the command palette reverts the latest group if no files have changed since. Save open edits before generating/applying a proposal. Structural AI edits are disabled during multiplayer sessions.
- Normal saves also check the original disk contents and refuse to overwrite external changes. Ctrl/Cmd+Shift+S saves all open changes, or all shared files when hosting. Closing with unsaved edits prompts before discarding them. External filesystem changes still need a manual refresh/reopen; there is no filesystem watcher yet.

## Multiplayer

Run the relay, then open Multiplayer in the desktop app. The host opens a local workspace, saves edits, reviews it for secrets, and starts a session. Teammates configure the same server and join with the generated 128-bit room code. Room codes are bearer access: any holder can read and edit the room. The app asks the host before sharing a workspace; `.env*`, `.git`, `node_modules`, `dist`, and symlinks are skipped, but other sensitive files may still exist. Sharing is capped at 500 files / 4 MB and individual opened files at 2 MB. Share a small text-only project.

Files are Y.Text objects bound to Monaco, giving concurrent edits CRDT semantics. Awareness carries usernames, cursors, selections and file/position; avatars toggle follow mode. Session chat is synchronized. The host can stream read-only terminal output. Guests cannot use IPC to execute host code: the host runs and saves deliberately. Guests' files live in memory; the host uses **Save all shared files** to persist all changed shared documents, including unopened files. Leaving a host session with unsaved shared edits prompts first. File creation/deletion/renaming during a room is disabled; leave and rehost after structural changes. The relay stores rooms in memory; no durable recovery is implemented. Latency depends on network and server location; sub-50ms is not guaranteed.

For remote teams, deploy the relay behind TLS with WebSocket upgrade support and configure a `wss://` address. It binds loopback by default. Set `HOST=0.0.0.0` and `PORT` for a deployed service. `ALLOWED_ORIGINS` is a comma-separated allowlist (default `http://127.0.0.1:5174,null`, where packaged Electron has a null origin). The room code is the access token; this prototype has no identity service or per-peer authorization. Do not expose it as a public production service without authentication, abuse protection and operational monitoring. `/health` returns health JSON.

## Build and installers

For Mac development downloads, `.github/workflows/mac-release.yml` builds Apple Silicon on `macos-15` and Intel on `macos-15-intel`. It runs manually or on pushes to `codex/mac-release`, uses ad-hoc signing, verifies the DMG and bundle signature, and tests the packaged zsh terminal on each architecture. The resulting Actions artifacts contain the DMGs and SHA-256 files. Ad-hoc signing is not Apple Developer ID signing or notarization; these remain development builds. Download both artifacts into `desktop-app/release/`, regenerate the combined release manifest, and publish/upload using the hosted-site workflow above.

```sh
npm run typecheck
npm test
npm run build
npm run dist:win -w desktop-app
```

On a Mac:

```sh
npm run dist:mac -w desktop-app
```

Electron Builder produces `.exe` (NSIS), `.msi`, and `.dmg`, each for x64 and ARM64, under `desktop-app/release/`. Build Windows installers on Windows and macOS installers on macOS. Production distribution needs your signing certificates and macOS notarization credentials configured using Electron Builder's environment variables. No certificates or signing identities are included.

Collect installers from both build hosts into one directory, then:

```sh
npm run release:manifest -- path/to/collected-installers
npm run build -w web-download-page
```

Deploy `web-download-page/dist/` to a static host. The manifest script copies existing installers and records SHA-256 hashes; buttons resolve against this manifest. No binaries are fabricated. Unbuilt platform variants display a clear unpublished-release message. The initial `0.1.0` release is a development preview. Unsigned Windows x64 and ARM64 EXE/MSI installers were generated locally and wired into the manifest; they have not been installed or platform-certified. The unpacked x64 executable is at `desktop-app/release/win-unpacked/Relay.exe`; ARM64 is at `desktop-app/release/win-arm64-unpacked/Relay.exe`. macOS DMGs must be generated on a Mac or by the supplied CI workflow.

`.github/workflows/build.yml` validates pull requests and provides a manually triggered four-target Windows/macOS × x64/ARM64 installer matrix with downloadable CI artifacts. This workflow is supplied but has not been run on GitHub. Add signing/notarization secrets for production releases.

## Scope and remaining production work

Validation in this workspace: both frontend production builds and TypeScript checks passed; tests passed for workspace traversal protection, shell filename quoting, two-client concurrent CRDT convergence, and invalid-room rejection. The download portal's UI interactions were checked in a browser. The compiled Electron application was opened on Windows, a local workspace loaded, and a file displayed in Monaco with a live PowerShell terminal. An unpacked Windows x64 application was built successfully. macOS/ARM64, signed installers, AI provider responses and full desktop-to-desktop sessions have not been verified. `npm audit` still reports development packaging-tool dependencies (glob/minimatch/tar); review and update these before production distribution. Runtime Electron was upgraded to 45.7.0 after audit.

Additional validation: compiler-backed spelling and missing-delimiter fixes, unread-file/traversal rejection for AI proposals, and multi-file apply/undo with external-change conflicts have regression tests. The native Fix It button was exercised on an intentional TypeScript typo; the diagnostic cleared, and Ctrl+Z restored the original text. Hosted/local AI responses still need testing with a configured provider. Workspace writes are serialized within Relay and preflight-checked, with best-effort rollback on failures; they are not a crash-proof cross-process filesystem transaction.

This is an implemented development foundation, not a finished replacement for VS Code. Full language-server coverage, breakpoint/debug-adapter integration, filesystem watching/conflict comparison UI, shared writable terminals, durable room storage, authenticated host roles, updater, signing and platform certification remain to be implemented. The split view shares the same model. Inline completions appear after the streamed provider response completes, while chat streams visibly. Background AI review is opt-in and its accuracy depends on the configured model. No latency SLA is asserted.

Electron security configuration follows [Electron's security guidance](https://www.electronjs.org/docs/latest/tutorial/security): isolated sandboxed renderers, narrow preload methods, IPC sender validation, blocked navigation, encrypted keys and realpath-based workspace containment. Yjs integration follows [y-websocket](https://github.com/yjs/y-websocket) and [y-monaco](https://github.com/yjs/y-monaco).
