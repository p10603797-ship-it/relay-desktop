const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { confined, runCommand } = require("../desktop-app/electron/core.cjs");
test("workspace paths reject traversal and allow new files inside root", async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "relay-test-"));
  try {
    const root = await fs.realpath(temp);
    assert.equal(await confined(root, "new.ts"), path.join(root, "new.ts"));
    await assert.rejects(confined(root, "../secret"));
    await assert.rejects(confined(root, path.parse(root).root));
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
});
test("runner quotes hostile filenames without interpreting shell expressions", () => {
  assert.equal(
    runCommand("C:\\project\\hello world.py", "win32", "cmd"),
    'python "C:\\project\\hello world.py"\r',
  );
  assert.throws(
    () => runCommand("C:\\project\\%PATH%.py", "win32", "cmd"),
    /PowerShell/,
  );
  assert.equal(
    runCommand("C:\\project\\a'$(whoami).py", "win32"),
    "python 'C:\\project\\a''$(whoami).py'\r",
  );
  assert.equal(
    runCommand("/tmp/a'$(whoami).js", "darwin"),
    "node '/tmp/a'\\''$(whoami).js'\r",
  );
  assert.throws(() => runCommand("hello\nworld.py"));
  assert.throws(() => runCommand("notes.md"));
  assert.match(runCommand("/tmp/main.cpp", "darwin"), /g\+\+ .* && /);
  assert.match(runCommand("C:\\main.rs", "win32"), /LASTEXITCODE/);
});
