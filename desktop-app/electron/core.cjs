const path = require("node:path");
const fs = require("node:fs/promises");
async function confined(root, relative) {
  if (
    !root ||
    typeof relative !== "string" ||
    relative.includes("\0") ||
    path.isAbsolute(relative)
  )
    throw new Error("Open a workspace and use a relative path.");
  const target = path.resolve(root, relative);
  const inside = (p) => p === root || p.startsWith(root + path.sep);
  if (!inside(target)) throw new Error("Path escapes workspace.");
  let existing = target;
  while (true) {
    try {
      if (!inside(await fs.realpath(existing)))
        throw new Error("Symlink escapes workspace.");
      break;
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      existing = path.dirname(existing);
    }
  }
  return target;
}
function runCommand(file, platform = process.platform, profile = "powershell") {
  if (/[\r\n\0]/.test(file)) throw new Error("Invalid filename.");
  const cmd = platform === "win32" && profile === "cmd";
  if (cmd && /[%!^\"]/.test(file))
    throw new Error(
      "This filename contains CMD expansion characters. Switch to PowerShell to run it safely.",
    );
  const q = (s) =>
    cmd
      ? '"' + s + '"'
      : platform === "win32"
        ? "'" + s.replaceAll("'", "''") + "'"
        : "'" + s.replaceAll("'", "'\\''") + "'";
  const f = q(file),
    ext = path.extname(file).toLowerCase(),
    out = q(
      path.join(
        path.dirname(file),
        ".relay-run" + (platform === "win32" ? ".exe" : ""),
      ),
    );
  const commands = {
    ".js": `node ${f}`,
    ".mjs": `node ${f}`,
    ".cjs": `node ${f}`,
    ".ts": `node --experimental-strip-types ${f}`,
    ".py": `${platform === "win32" ? "python" : "python3"} ${f}`,
    ".go": `go run ${f}`,
    ".java": `java ${f}`,
    ".rs": `rustc ${f} -o ${out}`,
    ".c": `gcc ${f} -o ${out}`,
    ".cpp": `g++ ${f} -o ${out}`,
  };
  if (!commands[ext])
    throw new Error(
      "This file is not directly executable. Use the terminal for project builds, HTML/CSS previews, and other runtimes.",
    );
  return (
    commands[ext] +
    ([".rs", ".c", ".cpp"].includes(ext)
      ? cmd
        ? ` && ${out}`
        : platform === "win32"
          ? `; if ($LASTEXITCODE -eq 0) { & ${out} }`
          : ` && ${out}`
      : "") +
    "\r"
  );
}
module.exports = { confined, runCommand };
