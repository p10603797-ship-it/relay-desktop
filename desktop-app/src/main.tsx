import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Editor, { DiffEditor, loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import TsWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";
import JsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
import CssWorker from "monaco-editor/esm/vs/language/css/css.worker?worker";
import HtmlWorker from "monaco-editor/esm/vs/language/html/html.worker?worker";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { MonacoBinding } from "y-monaco";
import {
  Files,
  Search,
  GitBranch,
  Play,
  Users,
  Sparkles,
  Settings as SettingsIcon,
  FolderOpen,
  Plus,
  X,
  ChevronRight,
  ChevronDown,
  Save,
  Columns2,
  Terminal as TerminalIcon,
  Send,
  Check,
  Square,
  RefreshCw,
} from "lucide-react";
import type { FileNode, Settings, WorkspaceChange } from "./types";
import { collectCorrections, applyCorrection } from "./corrections";
import type { Suggestion } from "./correction-policy";
import { parseProposal } from "./proposal-policy";
import { WorkspaceProposal } from "./WorkspaceProposal";
import "./style.css";
(self as any).MonacoEnvironment = {
  getWorker(_: string, label: string) {
    return label === "typescript" || label === "javascript"
      ? new TsWorker()
      : label === "json"
        ? new JsonWorker()
        : label === "css"
          ? new CssWorker()
          : label === "html"
            ? new HtmlWorker()
            : new EditorWorker();
  },
};
loader.config({ monaco });
monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
  allowJs: true,
  checkJs: true,
  allowNonTsExtensions: true,
  target: monaco.languages.typescript.ScriptTarget.ESNext,
});
monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
  allowNonTsExtensions: true,
  target: monaco.languages.typescript.ScriptTarget.ESNext,
  jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
  moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
});
const api = window.relay;
const language = (p: string) =>
  ({
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    py: "python",
    rs: "rust",
    go: "go",
    c: "c",
    cpp: "cpp",
    h: "cpp",
    java: "java",
    html: "html",
    css: "css",
    json: "json",
    md: "markdown",
    sh: "shell",
    yml: "yaml",
  })[p.split(".").pop() || ""] || "plaintext";
const flatten = (nodes: FileNode[]): string[] =>
  nodes.flatMap((n) => (n.children ? flatten(n.children) : [n.path]));
type Tab = { path: string; text: string; saved: string };
type Session = {
  doc: Y.Doc;
  provider: WebsocketProvider;
  room: string;
  host: boolean;
  disk: Map<string, string>;
  binding?: MonacoBinding;
};
function App() {
  const [tree, setTree] = useState<FileNode[]>([]),
    [workspace, setWorkspace] = useState("No folder open"),
    [tabs, setTabs] = useState<Tab[]>([]),
    [active, setActive] = useState(""),
    [side, setSide] = useState("files"),
    [panel, setPanel] = useState("Terminal"),
    [message, setMessage] = useState(""),
    [split, setSplit] = useState(false),
    [palette, setPalette] = useState(false),
    [query, setQuery] = useState(""),
    [searchResults, setSearchResults] = useState<
      { path: string; line: number; text: string }[]
    >([]),
    [git, setGit] = useState({ branch: "No repository", status: "" }),
    [markers, setMarkers] = useState<monaco.editor.IMarker[]>([]),
    [position, setPosition] = useState({ lineNumber: 1, column: 1 }),
    [fixMode, setFixMode] = useState("Suggest Only"),
    [suggestions, setSuggestions] = useState<Suggestion[]>([]),
    [proposal, setProposal] = useState<WorkspaceChange[] | null>(null),
    [shellProfiles, setShellProfiles] = useState<{
      profiles: string[];
      active: string;
    }>({ profiles: [], active: "" }),
    [aiIssues, setAiIssues] = useState<{ line: number; message: string }[]>([]),
    [settings, setSettings] = useState<Settings>({
      provider: "ollama",
      model: "qwen2.5-coder:7b",
      endpoint: "http://127.0.0.1:11434",
      apiKey: "",
      server: "ws://127.0.0.1:1234",
      name: "Developer",
    }),
    [chat, setChat] = useState<{ role: string; text: string }[]>([]),
    [prompt, setPrompt] = useState(""),
    [busy, setBusy] = useState(false),
    [inline, setInline] = useState(false),
    [instruction, setInstruction] = useState(""),
    [diff, setDiff] = useState<{
      original: string;
      modified: string;
      path: string;
      version: number;
    } | null>(null),
    [roomInput, setRoomInput] = useState(""),
    [session, setSession] = useState<Session | null>(null),
    [peers, setPeers] = useState<any[]>([]),
    [connection, setConnection] = useState("offline"),
    [sessionMessages, setSessionMessages] = useState<any[]>([]),
    [sessionChat, setSessionChat] = useState(""),
    [follow, setFollow] = useState<number | null>(null),
    [shareTerminal, setShareTerminal] = useState(false),
    [editorEpoch, setEditorEpoch] = useState(0),
    [inputDialog, setInputDialog] = useState<{
      title: string;
      value: string;
    } | null>(null);
  const inputResolve = useRef<((value: string | null) => void) | null>(null);
  function requestInput(title: string, value = ""): Promise<string | null> {
    setInputDialog({ title, value });
    return new Promise((resolve) => {
      inputResolve.current = resolve;
    });
  }
  function finishInput(value: string | null) {
    inputResolve.current?.(value);
    inputResolve.current = null;
    setInputDialog(null);
  }
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null),
    terminalEl = useRef<HTMLDivElement>(null),
    terminal = useRef<Terminal | null>(null),
    terminalLog = useRef(""),
    current = useRef({ tabs, active, session, shareTerminal }),
    aiRequest = useRef(""),
    bindings = useRef<MonacoBinding | null>(null);
  current.current = { tabs, active, session, shareTerminal };
  const tab = tabs.find((t) => t.path === active);
  const correcting = useRef(false);
  const backgroundRetry = useRef(0);
  useEffect(() => {
    const model = editor.current?.getModel();
    setAiIssues([]);
    if (
      !settings.backgroundChecks ||
      !model ||
      !tab ||
      busy ||
      tab.text.length < 20 ||
      tab.text.length > 50000
    )
      return;
    let canceled = false;
    const id = crypto.randomUUID(),
      version = model.getVersionId();
    const timer = setTimeout(() => {
      if (Date.now() < backgroundRetry.current) return;
      void api
        .ai({
          id,
          system:
            'Review this code for concrete logic bugs or missing imports. Return ONLY JSON {"issues":[{"line":1,"message":"plain English explanation"}]}. Maximum 5 issues. No speculative style advice. Return an empty array if there is no clear bug.',
          prompt: `File: ${active}\n${tab.text}`,
        })
        .then((response) => {
          if (
            canceled ||
            model.isDisposed() ||
            model.getVersionId() !== version
          )
            return;
          const parsed = JSON.parse(
            response.replace(/^```(?:json)?\s*|\s*```$/g, ""),
          );
          if (!Array.isArray(parsed.issues)) return;
          const issues = parsed.issues
            .filter(
              (i: any) =>
                Number.isInteger(i.line) &&
                i.line > 0 &&
                i.line <= model.getLineCount() &&
                typeof i.message === "string",
            )
            .slice(0, 5);
          setAiIssues(issues);
          monaco.editor.setModelMarkers(
            model,
            "relay-ai",
            issues.map((i: any) => ({
              startLineNumber: i.line,
              endLineNumber: i.line,
              startColumn: 1,
              endColumn: model.getLineMaxColumn(i.line),
              severity: monaco.MarkerSeverity.Warning,
              message: "Relay AI: " + i.message,
            })),
          );
        })
        .catch(() => {
          backgroundRetry.current = Date.now() + 30000;
        });
    }, 2500);
    return () => {
      canceled = true;
      clearTimeout(timer);
      void api.cancelAI(id);
      if (!model.isDisposed())
        monaco.editor.setModelMarkers(model, "relay-ai", []);
    };
  }, [tab?.text, active, settings.backgroundChecks, busy, editorEpoch]);
  const ignoreAutoVersion = useRef<{ uri: string; version: number } | null>(
    null,
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      const ed = editor.current,
        model = ed?.getModel();
      if (!ed || !model) {
        setSuggestions([]);
        return;
      }
      const uri = model.uri.toString();
      void collectCorrections(model)
        .then((found) => {
          if (editor.current?.getModel() !== model || model.isDisposed())
            return;
          setSuggestions(found);
          const skip = ignoreAutoVersion.current;
          if (
            fixMode === "Instant" &&
            !correcting.current &&
            !(skip?.uri === uri && skip.version === model.getVersionId())
          ) {
            const fix = found.find((f) => f.automatic);
            if (fix) {
              correcting.current = true;
              try {
                applyCorrection(ed, fix);
              } finally {
                correcting.current = false;
              }
            }
          }
        })
        .catch(() => setSuggestions([]));
    }, 900);
    return () => clearTimeout(timer);
  }, [tab?.text, active, fixMode, editorEpoch]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const state = current.current;
      const sharedDirty =
        state.session?.host &&
        [...state.session.doc.getMap<Y.Text>("files")].some(
          ([p, t]) => t.toString() !== state.session!.disk.get(p),
        );
      if (state.tabs.some((t) => t.text !== t.saved) || sharedDirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  const attempt = async (fn: () => Promise<any>) => {
    try {
      return await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };
  const updateText = (path: string, text: string) =>
    setTabs((ts) => ts.map((t) => (t.path === path ? { ...t, text } : t)));
  useEffect(() => {
    if (!api) return;
    void api.settings().then(setSettings);
    void api.terminalProfiles().then(setShellProfiles);
    const off = api.onTerminal((data) => {
      terminal.current?.write(data);
      terminalLog.current = (terminalLog.current + data).slice(-12000);
      const s = current.current.session;
      if (s?.host && current.current.shareTerminal) {
        const out = s.doc.getText("terminal");
        s.doc.transact(() => {
          out.insert(out.length, data);
          if (out.length > 50000) out.delete(0, out.length - 50000);
        });
      }
    });
    return off;
  }, []);
  useEffect(() => {
    if (!terminalEl.current) return;
    const term = new Terminal({
      theme: {
        background: "#14181e",
        foreground: "#c5d1dd",
        cursor: "#b9ef8b",
      },
      fontFamily: "Consolas, monospace",
      fontSize: 12,
      cursorBlink: true,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(terminalEl.current);
    terminal.current = term;
    const observer = new ResizeObserver(() => {
      if (terminalEl.current?.offsetHeight) {
        fit.fit();
        void api?.terminalResize(term.cols, term.rows);
      }
    });
    observer.observe(terminalEl.current);
    const input = term.onData((d) => {
      if (current.current.session && !current.current.session.host) {
        setMessage(
          "Shared terminal is read-only. Leave the session to use a local terminal.",
        );
        return;
      }
      void attempt(() => api.terminalInput(d));
    });
    return () => {
      observer.disconnect();
      input.dispose();
      term.dispose();
    };
  }, []);
  useEffect(() => {
    const d = monaco.editor.onDidChangeMarkers(() =>
      setMarkers(monaco.editor.getModelMarkers({})),
    );
    return () => d.dispose();
  }, []);
  useEffect(() => {
    if (side === "git") void attempt(async () => setGit(await api.git()));
  }, [side]);
  async function openFolder() {
    if (session) {
      setMessage(
        "Leave the multiplayer session before opening another workspace.",
      );
      return;
    }
    if (
      tabs.some((t) => t.text !== t.saved) &&
      !confirm("Discard unsaved changes and open another folder?")
    )
      return;
    const result = await api.open();
    if (result) {
      setWorkspace(result.name);
      setTree(result.files);
      setTabs([]);
      setActive("");
      setGit(await api.git());
      await api.terminalStart();
    }
  }
  async function openFile(path: string) {
    const s = current.current.session;
    if (!current.current.tabs.some((t) => t.path === path)) {
      const text = s
        ? (s.doc.getMap<Y.Text>("files").get(path)?.toString() ?? "")
        : await api.read(path);
      setTabs((ts) =>
        ts.some((t) => t.path === path)
          ? ts
          : [
              ...ts,
              {
                path,
                text,
                saved: s?.host ? (s.disk.get(path) ?? text) : text,
              },
            ],
      );
    }
    setActive(path);
  }
  async function save() {
    const t = current.current.tabs.find(
      (t) => t.path === current.current.active,
    );
    if (!t) return;
    const ed = editor.current,
      model = ed?.getModel();
    if (session && !session.host) {
      setMessage(
        "The host saves shared files to disk. Your edits are synced to the room.",
      );
      return;
    }
    if (fixMode === "On Save") {
      if (ed?.getModel()) {
        const fixes = await collectCorrections(ed.getModel()!);
        const fix = fixes.find((f) => f.automatic);
        if (fix) applyCorrection(ed, fix);
      }
      await format();
    }
    if (
      current.current.active !== t.path ||
      editor.current !== ed ||
      ed?.getModel() !== model
    )
      throw new Error("The active file changed while saving. Save again.");
    const content = model?.getValue() ?? t.text;
    await api.save(
      t.path,
      content,
      session?.host ? (session.disk.get(t.path) ?? t.saved) : t.saved,
    );
    session?.disk.set(t.path, content);
    setTabs((ts) =>
      ts.map((x) =>
        x.path === t.path ? { ...x, text: content, saved: content } : x,
      ),
    );
    setMessage("Saved " + t.path);
  }
  async function saveAll() {
    const state = current.current;
    if (state.session && !state.session.host)
      throw new Error("Only the host saves shared files.");
    const changes: WorkspaceChange[] = state.session
      ? [...state.session.doc.getMap<Y.Text>("files")].map(([path, text]) => ({
          path,
          content: text.toString(),
          original: state.session!.disk.get(path) ?? null,
        }))
      : state.tabs.map((t) => ({
          path: t.path,
          content: t.text,
          original: t.saved,
        }));
    const dirty = changes.filter((c) => c.content !== c.original);
    if (!dirty.length) {
      setMessage("All files are saved.");
      return;
    }
    await api.applyWorkspaceEdits(dirty);
    for (const c of dirty) state.session?.disk.set(c.path, c.content);
    setTabs((ts) =>
      ts.map((t) => {
        const c = dirty.find((c) => c.path === t.path);
        return c ? { ...t, saved: c.content } : t;
      }),
    );
    setMessage(
      `Saved ${dirty.length} files, including shared files not currently open.`,
    );
  }
  async function run() {
    if (session && !session.host) {
      setMessage("Only the host can execute shared code.");
      return;
    }
    await save();
    if (active) {
      setPanel("Terminal");
      await api.run(active);
    }
  }
  async function format() {
    const action = editor.current?.getAction("editor.action.formatDocument");
    await action?.run();
  }
  useEffect(() => {
    if (!api) return;
    const handle = (name: string) => {
      if (name === "open") void attempt(openFolder);
      if (name === "save") void attempt(save);
      if (name === "save-all") void attempt(saveAll);
      if (name === "run") void attempt(run);
      if (name === "palette") setPalette(true);
      if (name === "terminal") {
        setPanel("Terminal");
        void attempt(() => api.terminalStart());
      }
      if (name === "multiplayer") setSide("multiplayer");
      if (name === "about")
        setMessage("Relay 0.1.0 · Desktop development preview");
    };
    const off = api.onMenu(handle);
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
        e.preventDefault();
        setInline(true);
      }
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void attempt(run);
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "s"
      ) {
        e.preventDefault();
        void attempt(saveAll);
      }
      if (e.key === "Escape") {
        setPalette(false);
        setInline(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      off();
      window.removeEventListener("keydown", key);
    };
  }, [active, tabs, fixMode, session]);
  useEffect(() => {
    const disposable = monaco.languages.registerInlineCompletionsProvider(
      { pattern: "**" },
      {
        provideInlineCompletions: async (model, pos, _, token) => {
          if (!api || busy || !settings.model) return { items: [] };
          await new Promise((r) => setTimeout(r, 650));
          if (token.isCancellationRequested) return { items: [] };
          const id = crypto.randomUUID();
          const cancel = token.onCancellationRequested(
            () => void api.cancelAI(id),
          );
          try {
            const prefix = model.getValueInRange(
              new monaco.Range(
                Math.max(1, pos.lineNumber - 60),
                1,
                pos.lineNumber,
                pos.column,
              ),
            );
            const text = await api.ai({
              id,
              system:
                "Complete the code at the cursor. Return only the insertion, no markdown, explanation, or repeated prefix. Keep it concise.",
              prompt: prefix,
            });
            if (token.isCancellationRequested) return { items: [] };
            return {
              items: [
                {
                  insertText: text.replace(/^```\w*\n|\n```$/g, ""),
                  range: new monaco.Range(
                    pos.lineNumber,
                    pos.column,
                    pos.lineNumber,
                    pos.column,
                  ),
                },
              ],
            };
          } catch {
            return { items: [] };
          } finally {
            cancel.dispose();
          }
        },
        freeInlineCompletions: () => {},
      },
    );
    return () => disposable.dispose();
  }, [settings.model, busy]);
  useEffect(() => {
    bindings.current?.destroy();
    bindings.current = null;
    if (!session || !active || !editor.current?.getModel()) return;
    const text = session.doc.getMap<Y.Text>("files").get(active);
    if (text) {
      bindings.current = new MonacoBinding(
        text,
        editor.current.getModel()!,
        new Set([editor.current]),
        session.provider.awareness,
      );
      session.provider.awareness.setLocalStateField("file", active);
    }
    return () => {
      bindings.current?.destroy();
      bindings.current = null;
    };
  }, [session, active, editorEpoch]);
  async function startSession(host: boolean) {
    if (session) return;
    let code = roomInput.trim().replace(/^relay:\/\/join\//, "");
    if (host) {
      if (!tree.length)
        throw new Error("Open a workspace containing files first.");
      if (tabs.some((t) => t.text !== t.saved))
        throw new Error("Save your open files before hosting.");
      if (
        !confirm(
          "Share this workspace with anyone holding the room code? Files may contain credentials. Review the project before continuing.",
        )
      )
        return;
      code = crypto.randomUUID().replaceAll("-", "");
    }
    if (!/^[a-f0-9]{32}$/.test(code))
      throw new Error("Enter a valid 32-character room code.");
    if (
      !host &&
      tabs.some((t) => t.text !== t.saved) &&
      !confirm(
        "Joining replaces this workspace view. Discard unsaved local edits?",
      )
    )
      return;
    const doc = new Y.Doc(),
      disk = new Map<string, string>();
    if (host) {
      const paths = flatten(tree);
      if (paths.length > 500)
        throw new Error("Share a smaller workspace (maximum 500 files).");
      let total = 0;
      for (const p of paths) {
        const content = await api.read(p);
        total += content.length;
        if (total > 4 * 1024 * 1024)
          throw new Error("Workspace exceeds the 4 MB sharing limit.");
        const text = new Y.Text(content);
        disk.set(p, content);
        doc.getMap<Y.Text>("files").set(p, text);
      }
      doc.getMap("meta").set("name", workspace);
      doc.getMap("meta").set("tree", tree);
    }
    const provider = new WebsocketProvider(settings.server, code, doc);
    const s = { doc, provider, room: code, host, disk };
    provider.awareness.setLocalStateField("user", {
      name: settings.name,
      color: ["#bbef8b", "#b59bea", "#82c9e8", "#e9ae78"][doc.clientID % 4],
    });
    provider.awareness.on("change", () => {
      const states = [...provider.awareness.getStates()].map(([id, state]) => ({
        id,
        ...state,
      }));
      setPeers(states);
    });
    provider.on("status", ({ status }: { status: string }) =>
      setConnection(status),
    );
    let initialized = false;
    provider.on("sync", (synced: boolean) => {
      if (synced && !host && !initialized) {
        initialized = true;
        setTree((doc.getMap("meta").get("tree") as FileNode[]) || []);
        setWorkspace(
          String(doc.getMap("meta").get("name") || "Shared workspace"),
        );
        setTabs([]);
        setActive("");
      }
    });
    doc
      .getArray("chat")
      .observe(() => setSessionMessages(doc.getArray("chat").toArray()));
    doc.getText("terminal").observe((event) => {
      if (!host) {
        for (const delta of event.delta)
          if (delta.insert) terminal.current?.write(String(delta.insert));
      }
    });
    setSession(s);
    setRoomInput(code);
  }
  function leave() {
    if (
      session?.host &&
      [...session.doc.getMap<Y.Text>("files")].some(
        ([p, t]) => t.toString() !== session.disk.get(p),
      ) &&
      !confirm(
        "Shared edits have not all been saved. Leave anyway? Use Save All to keep them first.",
      )
    )
      return;
    bindings.current?.destroy();
    bindings.current = null;
    session?.provider.destroy();
    session?.doc.destroy();
    setSession(null);
    setPeers([]);
    setConnection("offline");
    setFollow(null);
    if (session && !session.host) {
      setTabs([]);
      setTree([]);
      setActive("");
      setWorkspace("No folder open");
    }
  }
  useEffect(() => {
    if (follow === null) return;
    const peer = peers.find((p) => p.id === follow);
    if (peer?.file) {
      void attempt(async () => {
        await openFile(peer.file);
        if (peer.position) {
          editor.current?.revealLineInCenter(peer.position.lineNumber);
          editor.current?.setPosition(peer.position);
        }
      });
    }
  }, [peers, follow]);
  async function search() {
    const results = [];
    for (const path of flatten(tree)) {
      const text = session
        ? session.doc.getMap<Y.Text>("files").get(path)?.toString() || ""
        : await api.read(path);
      for (const [i, line] of text.split("\n").entries()) {
        if (line.toLowerCase().includes(query.toLowerCase()))
          results.push({ path, line: i + 1, text: line.trim() });
        if (results.length >= 200) break;
      }
      if (results.length >= 200) break;
    }
    setSearchResults(results);
  }
  function context() {
    return `Current file: ${active}\n${editor.current?.getValue() || ""}\nSelection:\n${editor.current?.getModel()?.getValueInRange(editor.current.getSelection()!) || ""}\nWorkspace files:\n${flatten(tree).join("\n")}\nRecent terminal output:\n${terminalLog.current}`;
  }
  async function ask(edit = false) {
    const input = edit ? instruction : prompt;
    if (!input.trim() || busy) return;
    setBusy(true);
    const id = crypto.randomUUID();
    aiRequest.current = id;
    const original = editor.current?.getValue() || "",
      version = editor.current?.getModel()?.getVersionId() || 0,
      path = active;
    let output = "";
    if (!edit) {
      setChat((c) => [
        ...c,
        { role: "you", text: input },
        { role: "relay", text: "" },
      ]);
      setPrompt("");
    }
    const off = api.onAI((d) => {
      if (d.id === id) {
        output += d.chunk;
        if (!edit)
          setChat((c) => [...c.slice(0, -1), { role: "relay", text: output }]);
      }
    });
    try {
      const response = await api.ai({
        id,
        system: edit
          ? "Return only the complete revised current file. No markdown fences or explanations. Preserve unrelated code. Follow the requested edit."
          : "You are Relay. Help with the supplied workspace context. Do not claim to have modified files. Return code and explain changes clearly.",
        prompt: context() + "\nRequest: " + input,
      });
      if (edit) {
        setDiff({
          original,
          modified: response.replace(/^```\w*\n|\n```$/g, ""),
          path,
          version,
        });
        setInline(false);
      }
    } finally {
      off();
      setBusy(false);
    }
  }
  async function askWorkspace() {
    if (busy || !prompt.trim()) return;
    if (session)
      throw new Error(
        "Leave the session before applying structural AI workspace changes.",
      );
    if (tabs.some((t) => t.text !== t.saved))
      throw new Error(
        "Save your open files before generating a workspace edit.",
      );
    setBusy(true);
    const id = crypto.randomUUID();
    aiRequest.current = id;
    try {
      const paths = flatten(tree);
      if (!paths.length) throw new Error("Open a project first.");
      const snapshot = new Map<string, string>();
      let size = 0;
      const candidates = [
        active,
        ...paths.filter(
          (p) =>
            p !== active &&
            !/lock\.|\.lock$|\.(png|jpg|ico|pdf|zip|exe|dmg|msi)$/.test(p),
        ),
      ].filter(Boolean);
      for (const path of candidates.slice(0, 40)) {
        const text = await api.read(path);
        if (size + text.length > 100000) break;
        snapshot.set(path, text);
        size += text.length;
      }
      const response = await api.ai({
        id,
        system:
          'Propose a multi-file code change. Return ONLY JSON: {"files":[{"path":"relative/path","content":"complete new file content"}]}. Maximum 20 files. Edit only files whose contents are supplied, or create new relative paths. No deletions, no shell commands. Preserve unrelated code.',
        prompt: JSON.stringify({
          request: prompt,
          allPaths: paths,
          files: [...snapshot].map(([path, content]) => ({ path, content })),
        }),
      });
      setProposal(parseProposal(response, snapshot, paths));
    } finally {
      setBusy(false);
    }
  }
  async function acceptWorkspace() {
    if (!proposal) return;
    if (current.current.tabs.some((t) => t.text !== t.saved))
      throw new Error(
        "Save or discard edits made while the AI proposal was generated.",
      );
    const files = await api.applyWorkspaceEdits(proposal);
    setTree(files);
    for (const change of proposal) {
      const model = monaco.editor
        .getModels()
        .find((m) => m.uri.path.replace(/^\//, "") === change.path);
      if (model) {
        model.pushStackElement();
        model.pushEditOperations(
          [],
          [{ range: model.getFullModelRange(), text: change.content }],
          () => null,
        );
        model.pushStackElement();
      }
    }
    setTabs((ts) =>
      ts.map((t) => {
        const c = proposal.find((c) => c.path === t.path);
        return c ? { ...t, text: c.content, saved: c.content } : t;
      }),
    );
    setMessage(
      `Applied and saved ${proposal.length} files. Undo is available in the command palette.`,
    );
    setProposal(null);
  }
  async function undoWorkspace() {
    if (session)
      throw new Error("Leave the session before undoing workspace edits.");
    if (tabs.some((t) => t.text !== t.saved))
      throw new Error(
        "Save or discard open edits before undoing a workspace change.",
      );
    const files = await api.undoWorkspaceEdits();
    setTree(files);
    const paths = flatten(files),
      refreshed: Tab[] = [];
    for (const t of tabs) {
      if (paths.includes(t.path)) {
        const text = await api.read(t.path);
        refreshed.push({ ...t, text, saved: text });
      }
    }
    setTabs(refreshed);
    if (!paths.includes(active)) setActive("");
    setMessage("Workspace edit undone.");
  }
  function acceptDiff() {
    if (
      !diff ||
      active !== diff.path ||
      editor.current?.getModel()?.getVersionId() !== diff.version ||
      editor.current?.getValue() !== diff.original
    ) {
      setMessage(
        "The file changed during the AI request. Reject and retry to avoid overwriting edits.",
      );
      return;
    }
    const model = editor.current.getModel()!;
    editor.current.pushUndoStop();
    editor.current.executeEdits("relay-ai", [
      { range: model.getFullModelRange(), text: diff.modified },
    ]);
    editor.current.pushUndoStop();
    setDiff(null);
  }
  function fileTree(nodes: FileNode[]) {
    return nodes.map((n) =>
      n.children ? (
        <details key={n.path} open>
          <summary
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", n.path)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (session) return;
              const from = e.dataTransfer.getData("text/plain");
              void attempt(async () =>
                setTree(
                  await api.rename(from, n.path + "/" + from.split("/").pop()),
                ),
              );
            }}
          >
            ▾ {n.name}
          </summary>
          <div className="nested">{fileTree(n.children)}</div>
        </details>
      ) : (
        <button
          key={n.path}
          className={"file " + (active === n.path ? "chosen" : "")}
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/plain", n.path)}
          onClick={() => void attempt(() => openFile(n.path))}
          onContextMenu={async (e) => {
            e.preventDefault();
            if (session) {
              setMessage("Leave the session to rename or remove files.");
              return;
            }
            const choice = await requestInput(
              "Rename file (relative path), or type DELETE to move to Trash:",
              n.path,
            );
            if (!choice || choice === n.path) return;
            void attempt(async () => {
              setTree(
                choice === "DELETE"
                  ? await api.trash(n.path)
                  : await api.rename(n.path, choice),
              );
              setTabs((ts) => ts.filter((t) => t.path !== n.path));
              if (active === n.path) setActive("");
            });
          }}
        >
          <span className={"file-icon " + language(n.path)}>
            {n.path.endsWith("tsx")
              ? "⚛"
              : n.path.split(".").pop()?.slice(0, 2)}
          </span>
          {n.name}
        </button>
      ),
    );
  }
  if (!api)
    return (
      <div className="browser-block">
        <h1>Relay is a desktop application.</h1>
        <p>
          Run <code>npm run dev:desktop</code> to open the native IDE. The
          public web interface is the separate download page.
        </p>
      </div>
    );
  return (
    <div className="app">
      <style>
        {peers
          .filter((p) => Number.isInteger(p.id))
          .map((p) => {
            const color = ["#bbef8b", "#b59bea", "#82c9e8", "#e9ae78"][
              p.id % 4
            ];
            const name = String(p.user?.name || "Peer")
              .replace(/[^a-zA-Z0-9 _-]/g, "")
              .slice(0, 30);
            return `.yRemoteSelection-${p.id}{background:${color}44}.yRemoteSelectionHead-${p.id}{border-color:${color}}.yRemoteSelectionHead-${p.id}::after{content:"${name}";background:${color};color:#162015}`;
          })
          .join("\n")}
      </style>
      <header className="titlebar">
        <strong className="logo">◩</strong>
        <span>Relay</span>
        <button className="command-trigger" onClick={() => setPalette(true)}>
          <Search size={13} />
          {workspace}
          <kbd>Ctrl / ⌘ ⇧ P</kbd>
        </button>
        <div className="peers">
          {peers.map((p) => (
            <button
              title={"Follow " + (p.user?.name || "Developer")}
              className={follow === p.id ? "following" : ""}
              key={p.id}
              onClick={() => setFollow(follow === p.id ? null : p.id)}
            >
              {p.user?.name?.slice(0, 2) || "D"}
            </button>
          ))}
        </div>
        <button onClick={() => setSide("multiplayer")}>
          <Users size={14} /> Collaborate
        </button>
      </header>
      <div className="main">
        <nav className="activity">
          {[
            [Files, "files"],
            [Search, "search"],
            [GitBranch, "git"],
            [Play, "run"],
            [Users, "multiplayer"],
            [Sparkles, "ai"],
          ].map(([Icon, id]) => (
            <button
              key={String(id)}
              aria-label={String(id)}
              title={String(id)}
              className={side === id ? "selected" : ""}
              onClick={() => setSide(String(id))}
            >
              {React.createElement(Icon as typeof Files, { size: 22 })}
            </button>
          ))}
          <button
            className="settings-icon"
            aria-label="Settings"
            onClick={() => setSide("settings")}
          >
            <SettingsIcon size={22} />
          </button>
        </nav>
        <aside
          className={
            "sidebar " + (side === "ai" || side === "settings" ? "wide" : "")
          }
        >
          <div className="sidebar-title">
            {
              (
                {
                  files: "EXPLORER",
                  search: "SEARCH",
                  git: "SOURCE CONTROL",
                  run: "RUN & DEBUG",
                  multiplayer: "MULTIPLAYER",
                  ai: "RELAY AI",
                  settings: "SETTINGS",
                } as any
              )[side]
            }
            <button
              title="Open folder"
              onClick={() => void attempt(openFolder)}
            >
              <FolderOpen size={15} />
            </button>
          </div>
          {side === "files" && (
            <>
              <div className="workspace-label">
                {workspace}
                <button
                  title="New file or folder"
                  onClick={async () => {
                    if (session) {
                      setMessage("Leave the session to add files.");
                      return;
                    }
                    const p = await requestInput(
                      "Relative path (end with / to create a folder)",
                    );
                    if (p)
                      void attempt(async () =>
                        setTree(
                          await api.create(
                            p.replace(/\/$/, ""),
                            p.endsWith("/"),
                          ),
                        ),
                      );
                  }}
                >
                  <Plus size={14} />
                </button>
                <button
                  title="Refresh files"
                  onClick={() =>
                    void attempt(async () => setTree(await api.tree()))
                  }
                >
                  <RefreshCw size={12} />
                </button>
              </div>
              {tree.length ? (
                fileTree(tree)
              ) : (
                <div className="sidebar-empty">
                  <FolderOpen size={32} />
                  <p>Your next idea starts here.</p>
                  <button
                    className="accent"
                    onClick={() => void attempt(openFolder)}
                  >
                    Open folder
                  </button>
                </div>
              )}
            </>
          )}
          {side === "search" && (
            <div className="side-content">
              <input
                placeholder="Search workspace…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && query && void attempt(search)
                }
              />
              <button onClick={() => query && void attempt(search)}>
                Search all files
              </button>
              {searchResults.map((r, i) => (
                <button
                  className="search-result"
                  key={i}
                  onClick={() =>
                    void attempt(async () => {
                      await openFile(r.path);
                      setTimeout(
                        () => editor.current?.revealLineInCenter(r.line),
                        100,
                      );
                    })
                  }
                >
                  <b>
                    {r.path}:{r.line}
                  </b>
                  <span>{r.text}</span>
                </button>
              ))}
            </div>
          )}
          {side === "git" && (
            <div className="side-content">
              <p>
                <GitBranch size={14} /> {git.branch}
              </p>
              <pre>{git.status || "No working tree changes."}</pre>
              <p className="muted">
                Use the integrated terminal for commit, branch, pull, and push.
              </p>
            </div>
          )}
          {side === "run" && (
            <div className="side-content">
              <button className="accent" onClick={() => void attempt(run)}>
                <Play size={14} /> Run active file
              </button>
              <p>F5 or Ctrl+Alt+N</p>
              <p className="muted">
                Uses your installed runtime and an interactive terminal. Install
                Node, Python, GCC, Java, Rust, or Go for the corresponding
                language.
              </p>
              <p className="muted">
                Interactive breakpoint debugging is not yet implemented.
              </p>
            </div>
          )}
          {side === "multiplayer" && (
            <div className="side-content">
              <h3>Build together.</h3>
              <p className="muted">
                Share a private room code with your teammates. Everyone with the
                code can edit shared files.
              </p>
              <input
                placeholder="Your name"
                value={settings.name}
                onChange={(e) =>
                  setSettings({ ...settings, name: e.target.value })
                }
              />
              <input
                placeholder="WebSocket server"
                value={settings.server}
                onChange={(e) =>
                  setSettings({ ...settings, server: e.target.value })
                }
              />
              {!session ? (
                <>
                  <button
                    className="accent"
                    onClick={() => void attempt(() => startSession(true))}
                  >
                    Start multiplayer session
                  </button>
                  <input
                    placeholder="32-character room code"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                  />
                  <button
                    onClick={() => void attempt(() => startSession(false))}
                  >
                    Join session
                  </button>
                </>
              ) : (
                <>
                  <p className="connection">
                    ● {connection} · {peers.length} participants
                  </p>
                  <code className="room-code">{session.room}</code>
                  <button
                    onClick={() =>
                      void attempt(() =>
                        navigator.clipboard.writeText(session.room),
                      )
                    }
                  >
                    Copy room code
                  </button>
                  {session.host && (
                    <button
                      className="accent"
                      onClick={() => void attempt(saveAll)}
                    >
                      Save all shared files
                    </button>
                  )}
                  {session.host && (
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={shareTerminal}
                        onChange={(e) => setShareTerminal(e.target.checked)}
                      />{" "}
                      Share read-only terminal output
                    </label>
                  )}
                  <button onClick={leave}>Leave session</button>
                  <div className="session-chat">
                    {sessionMessages.map((m, i) => (
                      <p key={i}>
                        <b>{m.name}: </b>
                        {m.text}
                      </p>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (sessionChat.trim()) {
                        session.doc.getArray("chat").push([
                          {
                            name: settings.name,
                            text: sessionChat.slice(0, 2000),
                          },
                        ]);
                        setSessionChat("");
                      }
                    }}
                  >
                    <input
                      placeholder="Message your team…"
                      value={sessionChat}
                      onChange={(e) => setSessionChat(e.target.value)}
                    />
                    <button>
                      <Send size={14} />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
          {side === "ai" && (
            <div className="ai-sidebar">
              <div className="context">
                ✳ {active || "Workspace context"} · {settings.provider}
              </div>
              <div className="chat-log">
                {chat.length ? (
                  chat.map((m, i) => (
                    <article key={i} className={m.role}>
                      <b>{m.role === "you" ? "You" : "✳ Relay"}</b>
                      <pre>{m.text || "Thinking…"}</pre>
                    </article>
                  ))
                ) : (
                  <div className="ai-welcome">
                    <Sparkles size={30} />
                    <h3>
                      A little help.
                      <br />A lot of possibility.
                    </h3>
                    <p>
                      Ask about your code, explain an error, or sketch your next
                      feature.
                    </p>
                    <small>
                      Requests include the current file, selection, file paths
                      and recent terminal output. Configure a provider in
                      Settings.
                    </small>
                  </div>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void attempt(() => ask());
                }}
              >
                <textarea
                  placeholder="Ask Relay…"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
                <button disabled={busy || !prompt.trim()}>
                  <Send size={15} />
                </button>
              </form>
              {busy && (
                <button onClick={() => void api.cancelAI(aiRequest.current)}>
                  Stop generation
                </button>
              )}
              <button
                disabled={busy || !prompt.trim() || !!session}
                onClick={() => void attempt(askWorkspace)}
              >
                Generate multi-file edit
              </button>
            </div>
          )}
          {side === "settings" && (
            <div className="side-content">
              <h3>Your model. Your choice.</h3>
              <label>
                AI provider
                <select
                  value={settings.provider}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      provider: e.target.value,
                      model: (
                        {
                          ollama: "qwen2.5-coder:7b",
                          openai: "gpt-4.1-mini",
                          anthropic: "claude-sonnet-4-20250514",
                          gemini: "gemini-2.5-flash",
                        } as any
                      )[e.target.value],
                    })
                  }
                >
                  {["ollama", "openai", "anthropic", "gemini"].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Model
                <input
                  value={settings.model}
                  onChange={(e) =>
                    setSettings({ ...settings, model: e.target.value })
                  }
                />
              </label>
              {settings.provider === "ollama" ? (
                <label>
                  Ollama endpoint
                  <input
                    value={settings.endpoint}
                    onChange={(e) =>
                      setSettings({ ...settings, endpoint: e.target.value })
                    }
                  />
                </label>
              ) : (
                <label>
                  API key
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder={
                      settings.hasKey
                        ? "Saved securely · leave blank to keep"
                        : "Provider API key"
                    }
                    value={settings.apiKey}
                    onChange={(e) =>
                      setSettings({ ...settings, apiKey: e.target.value })
                    }
                  />
                </label>
              )}
              <button
                className="accent"
                onClick={() =>
                  void attempt(async () => {
                    await api.saveSettings(settings);
                    setSettings(await api.settings());
                    setMessage("Settings saved.");
                  })
                }
              >
                Save settings
              </button>
              <p className="muted">
                API credentials are encrypted with your operating system. Ollama
                runs locally. Hosted providers receive the context included in
                your requests.
              </p>
              <label>
                Correction mode
                <select
                  value={fixMode}
                  onChange={(e) => setFixMode(e.target.value)}
                >
                  {["Instant", "On Save", "Suggest Only"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <p className="muted">
                Automatic modes fix unambiguous JavaScript/TypeScript spelling
                mistakes using the compiler. Imports and structural fixes appear
                as explicit suggestions. Undo never immediately reapplies an
                automatic fix. AI edits require review.
              </p>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={!!settings.backgroundChecks}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      backgroundChecks: e.target.checked,
                    })
                  }
                />{" "}
                Background AI code review
              </label>
              <p className="muted">
                When enabled, sends the active file to your saved provider after
                a typing pause. Findings appear as underlines and in Problems.
                Save settings to retain this choice.
              </p>
            </div>
          )}
        </aside>
        <section className="workbench">
          <div className="tabbar">
            {tabs.map((t) => (
              <div className={active === t.path ? "active" : ""} key={t.path}>
                <button onClick={() => setActive(t.path)}>
                  {t.path.split("/").pop()}
                  {t.text !== t.saved && <span className="dirty">●</span>}
                </button>
                <button
                  aria-label={"Close " + t.path}
                  onClick={() => {
                    if (
                      t.text !== t.saved &&
                      !confirm("Discard unsaved changes to " + t.path + "?")
                    )
                      return;
                    setTabs((ts) => ts.filter((x) => x.path !== t.path));
                    if (active === t.path)
                      setActive(
                        tabs.find((x) => x.path !== t.path)?.path || "",
                      );
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            <div className="editor-tools">
              <button title="Save" onClick={() => void attempt(save)}>
                <Save size={14} />
              </button>
              <button title="Split editor" onClick={() => setSplit(!split)}>
                <Columns2 size={14} />
              </button>
              <button className="run" onClick={() => void attempt(run)}>
                <Play size={13} /> Run Code
              </button>
            </div>
          </div>
          <div className="breadcrumbs">
            {active ? active.split("/").join("  ›  ") : "Relay"}
            <span>{language(active)}</span>
          </div>
          {inline && (
            <div className="inline-prompt">
              <Sparkles size={16} />
              <input
                autoFocus
                value={instruction}
                placeholder="Describe an edit to this file or selection…"
                onChange={(e) => setInstruction(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && void attempt(() => ask(true))
                }
              />
              <button
                disabled={busy || !active}
                onClick={() => void attempt(() => ask(true))}
              >
                Preview edit
              </button>
              <button onClick={() => setInline(false)}>
                <X size={14} />
              </button>
            </div>
          )}
          {suggestions.length > 0 && (
            <div className="correction-helper">
              <span>✦ {suggestions[0].explanation}</span>
              <button
                title={suggestions[0].title}
                onClick={() =>
                  void attempt(async () => {
                    if (editor.current)
                      applyCorrection(editor.current, suggestions[0]);
                    setSuggestions([]);
                  })
                }
              >
                Fix it · {suggestions[0].title}
              </button>
              <button onClick={() => setPanel("Problems")}>
                All suggestions
              </button>
            </div>
          )}
          <div className="editor-space">
            {tab ? (
              <>
                <Editor
                  theme="vs-dark"
                  path={tab.path}
                  language={language(tab.path)}
                  value={tab.text}
                  onChange={(value) => {
                    updateText(active, value || "");
                  }}
                  onMount={(ed) => {
                    editor.current = ed;
                    setEditorEpoch((v) => v + 1);
                    ed.onDidChangeModel(() => setEditorEpoch((v) => v + 1));
                    ed.onDidChangeModelContent((e) => {
                      if (e.isUndoing || e.isRedoing) {
                        const model = ed.getModel();
                        if (model)
                          ignoreAutoVersion.current = {
                            uri: model.uri.toString(),
                            version: model.getVersionId(),
                          };
                      }
                    });
                    ed.onDidChangeCursorPosition((e) => {
                      setPosition(e.position);
                      current.current.session?.provider.awareness.setLocalStateField(
                        "position",
                        e.position,
                      );
                    });
                    ed.addAction({
                      id: "relay-inline-edit",
                      label: "Relay: Edit with AI",
                      keybindings: [
                        monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI,
                      ],
                      run: () => setInline(true),
                    });
                  }}
                  options={{
                    fontSize: 13,
                    fontFamily: "Consolas, Menlo, monospace",
                    minimap: { enabled: true },
                    automaticLayout: true,
                    padding: { top: 14 },
                    smoothScrolling: true,
                    inlineSuggest: { enabled: true },
                    bracketPairColorization: { enabled: true },
                    scrollBeyondLastLine: false,
                  }}
                />
                {split && (
                  <Editor
                    theme="vs-dark"
                    path={tab.path}
                    language={language(tab.path)}
                    options={{
                      readOnly: false,
                      fontSize: 13,
                      automaticLayout: true,
                      minimap: { enabled: false },
                    }}
                  />
                )}
              </>
            ) : (
              <div className="welcome">
                <div className="welcome-logo">◩</div>
                <h1>
                  A little idea.
                  <br />
                  <span>A big possibility.</span>
                </h1>
                <p>Your code. Your people. One place to build.</p>
                <button
                  className="accent"
                  onClick={() => void attempt(openFolder)}
                >
                  <FolderOpen size={16} /> Open a project folder
                </button>
                <button onClick={() => setSide("multiplayer")}>
                  <Users size={16} /> Join your team
                </button>
                <small>
                  Open folder <kbd>Ctrl / ⌘ O</kbd> &nbsp; Commands{" "}
                  <kbd>Ctrl / ⌘ ⇧ P</kbd>
                </small>
              </div>
            )}
          </div>
          <div className="bottom-panel">
            <div className="panel-tabs">
              {["Problems", "Output", "Debug Console", "Terminal"].map((p) => (
                <button
                  key={p}
                  className={p === panel ? "selected" : ""}
                  onClick={() => {
                    setPanel(p);
                    if (p === "Terminal" && (!session || session.host))
                      void attempt(() => api.terminalStart());
                  }}
                >
                  {p}
                  {p === "Problems" && <small>{markers.length}</small>}
                </button>
              ))}
              <button
                title="Stop running program"
                onClick={() => void attempt(() => api.terminalInput("\x03"))}
              >
                <Square size={11} />
              </button>
              <select
                aria-label="Terminal shell"
                className="shell-select"
                disabled={!!session && !session.host}
                value={shellProfiles.active}
                onChange={(e) => {
                  const profile = e.target.value;
                  if (
                    confirm(
                      "Changing shells ends the current terminal process. Continue?",
                    )
                  )
                    void attempt(async () => {
                      await api.terminalStart(profile);
                      setShellProfiles({ ...shellProfiles, active: profile });
                      terminal.current?.clear();
                    });
                }}
              >
                {shellProfiles.profiles.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div
              ref={terminalEl}
              className="terminal"
              style={{ display: panel === "Terminal" ? "block" : "none" }}
            />
            {panel === "Problems" && (
              <div className="problems">
                {aiIssues.map((issue, i) => (
                  <button
                    key={"ai-" + i}
                    onClick={() => {
                      setInstruction(
                        `Fix this issue at line ${issue.line}: ${issue.message}`,
                      );
                      setInline(true);
                    }}
                  >
                    <span>✳</span>
                    {issue.message}
                    <small>Line {issue.line} · Review AI fix</small>
                  </button>
                ))}
                {suggestions.map((s, i) => (
                  <button
                    key={"fix-" + i}
                    title={s.explanation}
                    onClick={() =>
                      void attempt(async () => {
                        if (editor.current) applyCorrection(editor.current, s);
                        setSuggestions([]);
                      })
                    }
                  >
                    <span>✦</span>
                    {s.title}
                    <small>Line {s.line} · Fix it</small>
                  </button>
                ))}
                {markers.length ? (
                  markers.map((m, i) => (
                    <button
                      key={i}
                      onClick={() =>
                        void attempt(async () => {
                          await openFile(m.resource.path.replace(/^\//, ""));
                          editor.current?.setPosition({
                            lineNumber: m.startLineNumber,
                            column: m.startColumn,
                          });
                          editor.current?.focus();
                          await editor.current
                            ?.getAction("editor.action.quickFix")
                            ?.run();
                        })
                      }
                    >
                      <span>{m.severity === 8 ? "×" : "△"}</span>
                      {m.message}
                      <small>
                        {m.startLineNumber}:{m.startColumn} · Quick fix
                      </small>
                    </button>
                  ))
                ) : (
                  <p>✓ No problems detected in open files.</p>
                )}
              </div>
            )}
            {panel === "Output" && (
              <pre className="output">
                {message || "Relay is ready. Open a workspace to begin."}
              </pre>
            )}
            {panel === "Debug Console" && (
              <pre className="output">
                Run output appears in Terminal. A debug adapter is not
                configured.
              </pre>
            )}
          </div>
        </section>
      </div>
      <footer className="status">
        <span>
          <GitBranch size={12} /> {git.branch} &nbsp; ×{" "}
          {markers.filter((m) => m.severity === 8).length} &nbsp; △{" "}
          {markers.filter((m) => m.severity !== 8).length}
        </span>
        <button
          onClick={() =>
            setFixMode((m) =>
              m === "Suggest Only"
                ? "Instant"
                : m === "Instant"
                  ? "On Save"
                  : "Suggest Only",
            )
          }
        >
          ✓ Auto-Fix: {fixMode}
        </button>
        <button onClick={() => setSide("multiplayer")}>
          <Users size={12} />{" "}
          {session
            ? `${peers.length} peers · ${connection}`
            : "Start a session"}
        </button>
        <span className="status-right">
          Ln {position.lineNumber}, Col {position.column} &nbsp; UTF-8 &nbsp;{" "}
          {language(active)} &nbsp; ✳{" "}
          {busy ? "AI thinking" : "AI " + settings.provider}
        </span>
      </footer>
      {message && (
        <div className="notification" role="status">
          {message}
          <button onClick={() => setMessage("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {palette && (
        <div className="overlay" onClick={() => setPalette(false)}>
          <div className="palette" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              placeholder="Search commands or files…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {[
              { name: "Open Folder", fn: openFolder },
              { name: "Save File", fn: save },
              { name: "Save All Files", fn: saveAll },
              { name: "Undo last workspace edit", fn: undoWorkspace },
              { name: "Run Code", fn: run },
              { name: "AI: Edit current file", fn: () => setInline(true) },
              {
                name: "Multiplayer: Start or Join",
                fn: () => setSide("multiplayer"),
              },
              ...flatten(tree).map((p) => ({ name: p, fn: () => openFile(p) })),
            ]
              .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
              .slice(0, 30)
              .map((c) => (
                <button
                  key={c.name}
                  onClick={() => {
                    setPalette(false);
                    void attempt(async () => c.fn());
                  }}
                >
                  {c.name}
                  <ChevronRight size={13} />
                </button>
              ))}
          </div>
        </div>
      )}
      {inputDialog && (
        <div className="overlay">
          <form
            className="palette"
            onSubmit={(e) => {
              e.preventDefault();
              finishInput(inputDialog.value);
            }}
          >
            <p>{inputDialog.title}</p>
            <input
              autoFocus
              value={inputDialog.value}
              onChange={(e) =>
                setInputDialog({ ...inputDialog, value: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  finishInput(null);
                }
              }}
            />
            <button type="submit" className="accent">
              Continue
            </button>
            <button type="button" onClick={() => finishInput(null)}>
              Cancel
            </button>
          </form>
        </div>
      )}
      {proposal && (
        <WorkspaceProposal
          changes={proposal}
          onAccept={acceptWorkspace}
          onReject={() => setProposal(null)}
        />
      )}
      {diff && (
        <div className="diff-overlay">
          <header>
            <b>Review AI edit · {diff.path}</b>
            <button className="accent" onClick={acceptDiff}>
              <Check size={14} /> Accept
            </button>
            <button onClick={() => setDiff(null)}>
              <X size={14} /> Reject
            </button>
          </header>
          <DiffEditor
            theme="vs-dark"
            original={diff.original}
            modified={diff.modified}
            language={language(diff.path)}
            options={{ readOnly: true, automaticLayout: true }}
          />
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
