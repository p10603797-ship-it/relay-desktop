const { contextBridge, ipcRenderer } = require("electron");
const invoke =
  (channel) =>
  (...args) =>
    ipcRenderer.invoke(channel, ...args);
const subscribe = (channel) => (callback) => {
  const handler = (_, data) => callback(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};
contextBridge.exposeInMainWorld("relay", {
  open: invoke("workspace:open"),
  tree: invoke("workspace:tree"),
  read: invoke("file:read"),
  save: invoke("file:save"),
  applyWorkspaceEdits: invoke("workspace:apply"),
  undoWorkspaceEdits: invoke("workspace:undo"),
  create: invoke("file:create"),
  rename: invoke("file:rename"),
  trash: invoke("file:trash"),
  git: invoke("git:status"),
  terminalStart: invoke("terminal:start"),
  terminalProfiles: invoke("terminal:profiles"),
  terminalInput: invoke("terminal:input"),
  terminalResize: invoke("terminal:resize"),
  run: invoke("code:run"),
  onTerminal: subscribe("terminal:data"),
  onMenu: subscribe("menu:action"),
  settings: invoke("settings:get"),
  saveSettings: invoke("settings:save"),
  ai: invoke("ai:request"),
  onAI: subscribe("ai:chunk"),
  cancelAI: invoke("ai:cancel"),
});
