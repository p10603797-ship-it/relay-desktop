import * as monaco from "monaco-editor";
import {
  selectCompilerFixes,
  closingTokenFix,
  type Suggestion,
} from "./correction-policy";

export async function collectCorrections(
  model: monaco.editor.ITextModel,
): Promise<Suggestion[]> {
  const language = model.getLanguageId();
  if (!["typescript", "javascript"].includes(language)) return [];
  const version = model.getVersionId(),
    source = model.getValue(),
    file = model.uri.toString();
  const factory = await (language === "typescript"
    ? monaco.languages.typescript.getTypeScriptWorker()
    : monaco.languages.typescript.getJavaScriptWorker());
  const worker = await factory(model.uri);
  const diagnostics = [
    ...(await worker.getSyntacticDiagnostics(file)),
    ...(await worker.getSemanticDiagnostics(file)),
  ];
  const suggestions: Suggestion[] = [];
  for (const d of diagnostics.slice(0, 15)) {
    if (d.start === undefined || d.length === undefined) continue;
    const explanation =
      typeof d.messageText === "string"
        ? d.messageText
        : d.messageText.messageText;
    const closing = closingTokenFix(d, source);
    if (closing)
      suggestions.push({
        uri: file,
        title: `Add missing ${closing.newText}`,
        explanation,
        changes: [closing],
        automatic: true,
        line: model.getPositionAt(d.start).lineNumber,
        version,
      });
    const fixes = await worker.getCodeFixesAtPosition(
      file,
      d.start,
      d.start + d.length,
      [d.code],
      {
        tabSize: 2,
        indentSize: 2,
        convertTabsToSpaces: true,
        newLineCharacter: "\n",
      },
    );
    for (const fix of selectCompilerFixes(fixes, file, source.length).slice(
      0,
      3,
    ))
      suggestions.push({
        uri: file,
        title: fix.description,
        explanation,
        changes: fix.changes[0].textChanges,
        automatic: fix.automatic,
        line: model.getPositionAt(d.start).lineNumber,
        version,
      });
  }
  return model.isDisposed() || model.getVersionId() !== version
    ? []
    : suggestions;
}

export function applyCorrection(
  editor: monaco.editor.IStandaloneCodeEditor,
  suggestion: Suggestion,
) {
  const model = editor.getModel();
  if (
    !model ||
    model.uri.toString() !== suggestion.uri ||
    model.getVersionId() !== suggestion.version
  )
    throw new Error("Code changed. Wait for a refreshed suggestion.");
  const edits = suggestion.changes.map((c) => {
    const a = model.getPositionAt(c.span.start),
      b = model.getPositionAt(c.span.start + c.span.length);
    return {
      range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column),
      text: c.newText,
    };
  });
  editor.pushUndoStop();
  editor.executeEdits("relay-corrector", edits);
  editor.pushUndoStop();
}
