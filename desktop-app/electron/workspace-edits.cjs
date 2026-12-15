const fs = require("node:fs/promises");
const path = require("node:path");
const { confined } = require("./core.cjs");

function validateChanges(changes, allowDeletion = false) {
  if (!Array.isArray(changes) || !changes.length || changes.length > 500)
    throw new Error("A workspace edit must contain 1–500 files.");
  const names = new Set();
  let bytes = 0;
  for (const c of changes) {
    if (
      typeof c.path !== "string" ||
      !c.path ||
      c.path.includes("\\") ||
      c.path.includes(":") ||
      c.path.startsWith("/") ||
      c.path
        .split("/")
        .some(
          (p) =>
            !p ||
            p === "." ||
            p === ".." ||
            p === ".git" ||
            p === "node_modules",
        ) ||
      !(
        typeof c.content === "string" ||
        (allowDeletion && c.content === null)
      ) ||
      !(c.original === null || typeof c.original === "string")
    )
      throw new Error("Invalid file proposal. Use relative project paths.");
    const key = c.path.toLowerCase();
    if (names.has(key)) throw new Error("Duplicate paths in proposal.");
    names.add(key);
    bytes += Buffer.byteLength(c.content || "");
    if (bytes > 4 * 1024 * 1024) throw new Error("Proposal exceeds 4 MB.");
  }
}
async function readExisting(file) {
  try {
    return await fs.readFile(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
async function applyWorkspaceEdits(root, changes, allowDeletion = false) {
  validateChanges(changes, allowDeletion);
  const checked = [];
  for (const change of changes) {
    const file = await confined(root, change.path);
    const actual = await readExisting(file);
    if (actual !== change.original)
      throw new Error(
        `File changed on disk: ${change.path}. Review the latest version before applying.`,
      );
    checked.push({ ...change, file });
  }
  const written = [];
  try {
    for (const c of checked) {
      // Recheck immediately before each write; no files are touched until all proposals pass preflight.
      if ((await readExisting(c.file)) !== c.original)
        throw new Error(`File changed on disk: ${c.path}`);
      if (c.content === null) await fs.unlink(c.file);
      else {
        await fs.mkdir(path.dirname(c.file), { recursive: true });
        await fs.writeFile(c.file, c.content, {
          encoding: "utf8",
          flag: c.original === null ? "wx" : "w",
        });
      }
      written.push(c);
    }
  } catch (error) {
    for (const c of written.reverse()) {
      // Preserve any third-party edits made after our write, even during rollback.
      if ((await readExisting(c.file)) === c.content) {
        if (c.original === null) await fs.unlink(c.file);
        else await fs.writeFile(c.file, c.original, "utf8");
      }
    }
    throw error;
  }
  return changes.map((c) => ({
    path: c.path,
    original: c.content,
    content: c.original,
  }));
}
module.exports = { validateChanges, applyWorkspaceEdits, readExisting };
