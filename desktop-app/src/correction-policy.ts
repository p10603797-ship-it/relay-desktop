export type TextChange = {
  span: { start: number; length: number };
  newText: string;
};
export function closingTokenFix(
  diagnostic: { code: number; start?: number; messageText: unknown },
  source: string,
): TextChange | null {
  if (
    diagnostic.code !== 1005 ||
    diagnostic.start === undefined ||
    diagnostic.start < source.trimEnd().length ||
    typeof diagnostic.messageText !== "string"
  )
    return null;
  const match = diagnostic.messageText.match(/^'([\]\)}])' expected\.$/);
  return match
    ? { span: { start: source.length, length: 0 }, newText: match[1] }
    : null;
}
export type CompilerFix = {
  fixName: string;
  description: string;
  commands?: unknown[];
  changes: {
    fileName: string;
    isNewFile?: boolean;
    textChanges: TextChange[];
  }[];
};
export type Suggestion = {
  uri: string;
  title: string;
  explanation: string;
  changes: TextChange[];
  automatic: boolean;
  line: number;
  version: number;
};

// Only a single unambiguous compiler-provided spelling correction is automatic.
// Imports and structural edits remain explicit choices because multiple sources may fit.
export function selectCompilerFixes(
  fixes: readonly CompilerFix[],
  fileName: string,
  sourceLength: number,
) {
  const candidates = fixes.filter(
    (f) =>
      !f.commands?.length &&
      f.changes.length === 1 &&
      f.changes[0].fileName === fileName &&
      !f.changes[0].isNewFile &&
      f.changes[0].textChanges.length > 0 &&
      f.changes[0].textChanges.every(
        (c) =>
          Number.isInteger(c.span.start) &&
          Number.isInteger(c.span.length) &&
          c.span.start >= 0 &&
          c.span.length >= 0 &&
          c.span.start + c.span.length <= sourceLength,
      ),
  );
  return candidates.map((f) => ({
    ...f,
    automatic: candidates.length === 1 && f.fixName === "spelling",
  }));
}

export function applyTextChanges(
  source: string,
  changes: TextChange[],
): string {
  const sorted = [...changes].sort((a, b) => b.span.start - a.span.start);
  let boundary = source.length;
  for (const c of sorted) {
    if (
      c.span.start < 0 ||
      c.span.length < 0 ||
      c.span.start + c.span.length > boundary
    )
      throw new Error("Overlapping or invalid code edits");
    source =
      source.slice(0, c.span.start) +
      c.newText +
      source.slice(c.span.start + c.span.length);
    boundary = c.span.start;
  }
  return source;
}
