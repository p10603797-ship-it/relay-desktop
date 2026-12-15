const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
test("an EOF closing-token correction repairs syntax without changing interior errors", async () => {
  const { closingTokenFix, applyTextChanges } =
    await import("../desktop-app/src/correction-policy.ts");
  const source = 'function greet() { return "hello";';
  const parsed = ts.createSourceFile(
    "sample.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const correction = closingTokenFix(parsed.parseDiagnostics[0], source);
  assert.ok(correction);
  const fixed = applyTextChanges(source, [correction]);
  assert.equal(
    ts.createSourceFile("sample.ts", fixed, ts.ScriptTarget.Latest, true)
      .parseDiagnostics.length,
    0,
  );
  assert.equal(
    closingTokenFix(
      { code: 1005, start: 3, messageText: "'}' expected." },
      source,
    ),
    null,
  );
});
test("compiler-backed typo correction resolves a real diagnostic and rejects unsafe auto-fixes", async () => {
  const { selectCompilerFixes, applyTextChanges } =
    await import("../desktop-app/src/correction-policy.ts");
  const file = "/sample.ts";
  let text = 'const user = { displayName: "Ada" }; user.dispayName;';
  let version = 1;
  const host = {
    getScriptFileNames: () => [file],
    getScriptVersion: () => String(version),
    getScriptSnapshot: (p) =>
      p === file
        ? ts.ScriptSnapshot.fromString(text)
        : ts.sys.fileExists(p)
          ? ts.ScriptSnapshot.fromString(ts.sys.readFile(p))
          : undefined,
    getCurrentDirectory: () => "/",
    getCompilationSettings: () => ({ target: ts.ScriptTarget.ESNext }),
    getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
  };
  const service = ts.createLanguageService(host);
  try {
    const diagnostic = service
      .getSemanticDiagnostics(file)
      .find((d) => d.code === 2551);
    assert.ok(diagnostic);
    const fixes = service.getCodeFixesAtPosition(
      file,
      diagnostic.start,
      diagnostic.start + diagnostic.length,
      [diagnostic.code],
      {},
      {},
    );
    const selected = selectCompilerFixes(fixes, file, text.length);
    assert.ok(selected.some((f) => f.automatic));
    text = applyTextChanges(
      text,
      selected.find((f) => f.automatic).changes[0].textChanges,
    );
    version++;
    assert.equal(service.getSemanticDiagnostics(file).length, 0);
    assert.equal(
      selectCompilerFixes([...fixes, ...fixes], file, text.length).some(
        (f) => f.automatic,
      ),
      false,
    );
    assert.equal(
      selectCompilerFixes([{ ...fixes[0], commands: [{}] }], file, text.length)
        .length,
      0,
    );
  } finally {
    service.dispose();
  }
});
test("workspace AI proposal cannot modify unread files or escape the project", async () => {
  const { parseProposal } =
    await import("../desktop-app/src/proposal-policy.ts");
  const snapshot = new Map([["app.ts", "before"]]);
  assert.equal(
    parseProposal(
      JSON.stringify({ files: [{ path: "app.ts", content: "after" }] }),
      snapshot,
      ["app.ts"],
    )[0].original,
    "before",
  );
  assert.throws(
    () =>
      parseProposal(
        JSON.stringify({ files: [{ path: "hidden.ts", content: "bad" }] }),
        snapshot,
        ["hidden.ts"],
      ),
    /had not read/,
  );
  assert.throws(
    () =>
      parseProposal(
        JSON.stringify({ files: [{ path: "../escape.ts", content: "bad" }] }),
        snapshot,
        [],
      ),
    /invalid project path/,
  );
});
