// Run with Electron as Node to verify the bundled N-API terminal binary.
const pty = require("node-pty");
const terminal = pty.spawn(
  process.platform === "win32" ? "powershell.exe" : "/bin/sh",
  process.platform === "win32"
    ? ["-NoProfile", "-Command", "Write-Output relay-electron-pty-ok"]
    : ["-c", "echo relay-electron-pty-ok"],
  { cols: 80, rows: 24 },
);
let output = "";
terminal.onData((data) => (output += data));
terminal.onExit(({ exitCode }) => {
  console.log(output.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, ""));
  process.exit(
    exitCode === 0 && output.includes("relay-electron-pty-ok") ? 0 : 1,
  );
});
