const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const {
  applyWorkspaceEdits,
} = require("../desktop-app/electron/workspace-edits.cjs");
test("multi-file changes create, update and undo without overwriting external changes", async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "relay-edits-")),
    root = await fs.realpath(temporary);
  try {
    await fs.writeFile(path.join(root, "app.ts"), "original");
    const inverse = await applyWorkspaceEdits(root, [
      { path: "app.ts", original: "original", content: "updated" },
      { path: "src/new.ts", original: null, content: "new" },
    ]);
    assert.equal(
      await fs.readFile(path.join(root, "src/new.ts"), "utf8"),
      "new",
    );
    await fs.writeFile(path.join(root, "app.ts"), "external");
    await assert.rejects(
      applyWorkspaceEdits(root, inverse, true),
      /changed on disk/,
    );
    assert.equal(
      await fs.readFile(path.join(root, "src/new.ts"), "utf8"),
      "new",
    );
    await fs.writeFile(path.join(root, "app.ts"), "updated");
    await applyWorkspaceEdits(root, inverse, true);
    assert.equal(
      await fs.readFile(path.join(root, "app.ts"), "utf8"),
      "original",
    );
    await assert.rejects(fs.access(path.join(root, "src/new.ts")));
    await assert.rejects(
      applyWorkspaceEdits(root, [
        { path: "new.ts", original: null, content: "new" },
        { path: "app.ts", original: "stale", content: "bad" },
      ]),
      /changed on disk/,
    );
    await assert.rejects(fs.access(path.join(root, "new.ts")));
    await assert.rejects(
      applyWorkspaceEdits(root, [
        { path: "../escape.ts", original: null, content: "bad" },
      ]),
      /Invalid file/,
    );
    await assert.rejects(
      applyWorkspaceEdits(root, [
        { path: "A.ts", original: null, content: "" },
        { path: "a.ts", original: null, content: "" },
      ]),
      /Duplicate/,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
