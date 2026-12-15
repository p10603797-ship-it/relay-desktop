export type FileNode = { name: string; path: string; children?: FileNode[] };
export type WorkspaceChange = {
  path: string;
  original: string | null;
  content: string;
};
export type Settings = {
  provider: string;
  model: string;
  endpoint: string;
  apiKey: string;
  hasKey?: boolean;
  server: string;
  name: string;
  backgroundChecks?: boolean;
};
declare global {
  interface Window {
    relay: {
      open(): Promise<{ name: string; files: FileNode[] } | null>;
      tree(): Promise<FileNode[]>;
      read(p: string): Promise<string>;
      save(p: string, c: string, original: string): Promise<void>;
      applyWorkspaceEdits(changes: WorkspaceChange[]): Promise<FileNode[]>;
      undoWorkspaceEdits(): Promise<FileNode[]>;
      create(p: string, folder: boolean): Promise<FileNode[]>;
      rename(a: string, b: string): Promise<FileNode[]>;
      trash(p: string): Promise<FileNode[]>;
      git(): Promise<{ branch: string; status: string }>;
      terminalStart(profile?: string): Promise<boolean>;
      terminalProfiles(): Promise<{ profiles: string[]; active: string }>;
      terminalInput(s: string): Promise<void>;
      terminalResize(c: number, r: number): Promise<void>;
      run(p: string): Promise<void>;
      onTerminal(cb: (s: string) => void): () => void;
      onMenu(cb: (s: string) => void): () => void;
      settings(): Promise<Settings>;
      saveSettings(s: Settings): Promise<boolean>;
      ai(r: { id: string; prompt: string; system?: string }): Promise<string>;
      onAI(cb: (d: { id: string; chunk: string }) => void): () => void;
      cancelAI(id: string): Promise<void>;
    };
  }
}
