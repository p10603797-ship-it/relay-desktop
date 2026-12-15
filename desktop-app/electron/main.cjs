const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  Menu,
  shell,
  safeStorage,
} = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { confined, runCommand } = require("./core.cjs");
const { applyWorkspaceEdits, readExisting } = require("./workspace-edits.cjs");
let lastWorkspaceEdit = null;
let mutationQueue = Promise.resolve();
function mutate(fn) {
  const result = mutationQueue.then(fn);
  mutationQueue = result.catch(() => {});
  return result;
}
let win, root, pty;
let terminalProfile = process.platform === "win32" ? "powershell" : "zsh";
const requests = new Map();
const dev = process.argv.includes("--dev");
const settingsPath = () => path.join(app.getPath("userData"), "settings.json");
const defaultSettings = {
  provider: "ollama",
  model: "qwen2.5-coder:7b",
  endpoint: "http://127.0.0.1:11434",
  apiKey: "",
  server: "ws://127.0.0.1:1234",
  name: "Developer",
  backgroundChecks: false,
};
async function settings() {
  try {
    const s = JSON.parse(await fs.readFile(settingsPath(), "utf8"));
    return {
      ...defaultSettings,
      ...s,
      apiKey: s.secret
        ? safeStorage.decryptString(Buffer.from(s.secret, "base64"))
        : "",
    };
  } catch {
    return { ...defaultSettings };
  }
}
function register(name, handler) {
  ipcMain.handle(name, async (e, ...args) => {
    if (
      e.sender !== win.webContents ||
      e.senderFrame !== win.webContents.mainFrame
    )
      throw new Error("Unauthorized IPC sender");
    return handler(...args);
  });
}
async function tree(dir = "", depth = 0) {
  if (depth > 10) return [];
  const entries = await fs.readdir(await confined(root, dir), {
    withFileTypes: true,
  });
  const result = [];
  for (const ent of entries) {
    if (
      ent.isSymbolicLink() ||
      ["node_modules", ".git", "dist", ".env"].includes(ent.name) ||
      ent.name.startsWith(".env.")
    )
      continue;
    const p = path.posix.join(dir, ent.name);
    if (ent.isDirectory())
      result.push({
        name: ent.name,
        path: p,
        children: await tree(p, depth + 1),
      });
    else result.push({ name: ent.name, path: p });
    if (result.length >= 1500) break;
  }
  return result.sort(
    (a, b) =>
      Number(!!b.children) - Number(!!a.children) ||
      a.name.localeCompare(b.name),
  );
}
function startTerminal(profile) {
  const profiles =
    process.platform === "win32" ? ["powershell", "cmd"] : ["zsh", "bash"];
  if (profile && !profiles.includes(profile))
    throw new Error("Unsupported shell profile");
  if (profile && profile !== terminalProfile) {
    const old = pty;
    pty = null;
    old?.kill();
    terminalProfile = profile;
  }
  if (pty) return;
  if (!root) throw new Error("Open a local workspace first.");
  const shellPath =
    process.platform === "win32"
      ? terminalProfile === "cmd"
        ? "cmd.exe"
        : "powershell.exe"
      : "/bin/" + terminalProfile;
  const instance = require("node-pty").spawn(
    shellPath,
    process.platform === "win32"
      ? terminalProfile === "cmd"
        ? []
        : ["-NoLogo"]
      : ["-l"],
    {
      name: "xterm-256color",
      cols: 100,
      rows: 24,
      cwd: root,
      env: process.env,
    },
  );
  pty = instance;
  instance.onData((data) => {
    if (!win.isDestroyed()) win.webContents.send("terminal:data", data);
  });
  instance.onExit(() => {
    if (pty !== instance) return;
    pty = null;
    if (!win.isDestroyed())
      win.webContents.send(
        "terminal:data",
        "\r\n[Terminal exited. Reopen Terminal to restart.]\r\n",
      );
  });
}
register("workspace:open", async () => {
  const result = await dialog.showOpenDialog(win, {
    properties: ["openDirectory"],
  });
  if (result.canceled) return null;
  root = await fs.realpath(result.filePaths[0]);
  pty?.kill();
  pty = null;
  return { name: path.basename(root), files: await tree() };
});
register("workspace:tree", () => tree());
register("file:read", async (p) => {
  const f = await confined(root, p);
  if ((await fs.stat(f)).size > 2 * 1024 * 1024)
    throw new Error("File exceeds the 2 MB editor limit.");
  return fs.readFile(f, "utf8");
});
register("file:save", async (p, content, original) =>
  mutate(async () => {
    if (typeof content !== "string" || content.length > 4 * 1024 * 1024)
      throw new Error("Invalid file content");
    const file = await confined(root, p);
    if (typeof original !== "string" || (await readExisting(file)) !== original)
      throw new Error(
        `File changed on disk: ${p}. Reopen it and compare before saving.`,
      );
    await fs.writeFile(file, content, "utf8");
  }),
);
register("workspace:apply", (changes) =>
  mutate(async () => {
    lastWorkspaceEdit = {
      root,
      inverse: await applyWorkspaceEdits(root, changes),
    };
    return tree();
  }),
);
register("workspace:undo", () =>
  mutate(async () => {
    if (!lastWorkspaceEdit || lastWorkspaceEdit.root !== root)
      throw new Error("No workspace edit to undo.");
    await applyWorkspaceEdits(root, lastWorkspaceEdit.inverse, true);
    lastWorkspaceEdit = null;
    return tree();
  }),
);
register("file:create", async (p, folder) => {
  const f = await confined(root, p);
  if (folder) await fs.mkdir(f);
  else await fs.writeFile(f, "", { flag: "wx" });
  return tree();
});
register("file:rename", async (from, to) => {
  const src = await confined(root, from),
    dst = await confined(root, to);
  if (src === root) throw new Error("Cannot rename workspace root");
  try {
    await fs.access(dst);
    throw new Error("Destination already exists");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  await fs.rename(src, dst);
  return tree();
});
register("file:trash", async (p) => {
  const f = await confined(root, p);
  if (f === root) throw new Error("Cannot trash workspace root");
  await shell.trashItem(f);
  return tree();
});
register("git:status", async () => {
  if (!root) return { branch: "No folder", status: "" };
  try {
    const run = promisify(execFile);
    const [branch, status] = await Promise.all([
      run("git", ["branch", "--show-current"], { cwd: root }),
      run("git", ["status", "--short"], { cwd: root }),
    ]);
    return { branch: branch.stdout.trim(), status: status.stdout };
  } catch {
    return { branch: "No repository", status: "" };
  }
});
register("terminal:profiles", () => ({
  profiles:
    process.platform === "win32" ? ["powershell", "cmd"] : ["zsh", "bash"],
  active: terminalProfile,
}));
register("terminal:start", (profile) => {
  startTerminal(profile);
  return true;
});
register("terminal:input", (data) => {
  if (typeof data !== "string" || data.length > 65536)
    throw new Error("Invalid input");
  startTerminal();
  pty.write(data);
});
register("terminal:resize", (cols, rows) => {
  if (
    Number.isInteger(cols) &&
    Number.isInteger(rows) &&
    cols > 0 &&
    rows > 0 &&
    cols < 1000 &&
    rows < 1000
  )
    pty?.resize(cols, rows);
});
register("code:run", async (p) => {
  const f = await confined(root, p);
  await fs.access(f);
  if (/\.html?$/i.test(f)) {
    await shell.openExternal(require("node:url").pathToFileURL(f).href);
    return;
  }
  startTerminal();
  pty.write(runCommand(f, process.platform, terminalProfile));
});
register("settings:get", async () => {
  const s = await settings();
  return { ...s, secret: undefined, apiKey: "", hasKey: !!s.apiKey };
});
register("settings:save", async (s) => {
  const old = await settings();
  if (!["ollama", "openai", "anthropic", "gemini"].includes(s.provider))
    throw new Error("Unknown provider");
  const endpoint = new URL(s.endpoint);
  if (!["http:", "https:"].includes(endpoint.protocol))
    throw new Error("Invalid endpoint");
  const key = s.apiKey || (s.provider === old.provider ? old.apiKey : "");
  if (key && !safeStorage.isEncryptionAvailable())
    throw new Error("OS key encryption is not available.");
  await fs.writeFile(
    settingsPath(),
    JSON.stringify({
      ...s,
      apiKey: undefined,
      secret: key
        ? safeStorage.encryptString(key).toString("base64")
        : undefined,
    }),
  );
  return true;
});
register("ai:cancel", (id) => {
  requests.get(id)?.abort();
});
register("ai:request", async ({ id, prompt, system }) => {
  if (typeof prompt !== "string" || prompt.length > 200000)
    throw new Error("Prompt too large");
  const s = await settings(),
    controller = new AbortController();
  requests.set(id, controller);
  const timeout = setTimeout(() => controller.abort(), 120000);
  let answer = "";
  try {
    let url,
      body,
      headers = { "Content-Type": "application/json" };
    const messages = [
      {
        role: "system",
        content: system || "You are Relay, a concise coding assistant.",
      },
      { role: "user", content: prompt },
    ];
    if (s.provider === "ollama") {
      url = s.endpoint.replace(/\/$/, "") + "/api/chat";
      body = { model: s.model, messages, stream: true };
    }
    if (s.provider === "openai") {
      url = "https://api.openai.com/v1/chat/completions";
      headers.Authorization = `Bearer ${s.apiKey}`;
      body = { model: s.model, messages, stream: true };
    }
    if (s.provider === "anthropic") {
      url = "https://api.anthropic.com/v1/messages";
      headers["x-api-key"] = s.apiKey;
      headers["anthropic-version"] = "2023-06-01";
      body = {
        model: s.model,
        system: messages[0].content,
        messages: [messages[1]],
        max_tokens: 4096,
        stream: true,
      };
    }
    if (s.provider === "gemini") {
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.model)}:streamGenerateContent?alt=sse`;
      headers["x-goog-api-key"] = s.apiKey;
      body = {
        systemInstruction: { parts: [{ text: messages[0].content }] },
        contents: [{ parts: [{ text: prompt }] }],
      };
    }
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok)
      throw new Error(
        `AI provider returned HTTP ${response.status}. Check model, credentials and quota.`,
      );
    let buffer = "";
    const decoder = new TextDecoder();
    for await (const bytes of response.body) {
      buffer += decoder.decode(bytes, { stream: true });
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        const payload =
          s.provider === "ollama"
            ? line
            : line.startsWith("data:")
              ? line.slice(5).trim()
              : "";
        if (!payload || payload === "[DONE]") continue;
        let obj;
        try {
          obj = JSON.parse(payload);
        } catch {
          continue;
        }
        if (obj.error)
          throw new Error(
            "AI provider reported an error. Check the model and provider configuration.",
          );
        const chunk =
          obj.message?.content ||
          obj.choices?.[0]?.delta?.content ||
          obj.delta?.text ||
          obj.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("") ||
          "";
        answer += chunk;
        win.webContents.send("ai:chunk", { id, chunk });
      }
    }
    return answer;
  } finally {
    clearTimeout(timeout);
    requests.delete(id);
  }
});
function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 960,
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: "#14181e",
    title: "Relay",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("will-prevent-unload", (event) => {
    const response = dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: ["Keep editing", "Discard and close"],
      defaultId: 0,
      cancelId: 0,
      title: "Unsaved changes",
      message: "Some changes have not been saved to disk.",
    });
    if (response === 1) event.preventDefault();
  });
  win.webContents.session.setPermissionRequestHandler((_, __, callback) =>
    callback(false),
  );
  if (dev) win.loadURL("http://127.0.0.1:5174");
  else win.loadFile(path.join(__dirname, "../dist/index.html"));
  const action = (label, id, accelerator) => ({
    label,
    accelerator,
    click: () => win.webContents.send("menu:action", id),
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
      {
        label: "File",
        submenu: [
          action("Open Folder…", "open", "CmdOrCtrl+O"),
          action("Save", "save", "CmdOrCtrl+S"),
          action("Save All", "save-all", "CmdOrCtrl+Shift+S"),
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      { label: "Selection", submenu: [{ role: "selectAll" }] },
      {
        label: "View",
        submenu: [
          action("Command Palette", "palette", "CmdOrCtrl+Shift+P"),
          { role: "toggleDevTools" },
          { role: "togglefullscreen" },
        ],
      },
      { label: "Go", submenu: [action("Find File", "palette", "CmdOrCtrl+P")] },
      { label: "Run", submenu: [action("Run Code", "run", "F5")] },
      {
        label: "Terminal",
        submenu: [action("New Terminal", "terminal", "Ctrl+`")],
      },
      {
        label: "Multiplayer",
        submenu: [action("Start or Join Session", "multiplayer")],
      },
      { label: "Help", submenu: [action("About Relay", "about")] },
    ]),
  );
}
app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  pty?.kill();
  for (const c of requests.values()) c.abort();
  app.quit();
});
