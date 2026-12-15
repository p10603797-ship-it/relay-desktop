import type { WorkspaceChange } from "./types";
export function parseProposal(
  response: string,
  snapshot: Map<string, string>,
  existingPaths: string[],
): WorkspaceChange[] {
  const data = JSON.parse(response.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (
    !Array.isArray(data.files) ||
    !data.files.length ||
    data.files.length > 20
  )
    throw new Error(
      "AI must return a JSON object with 1–20 files. Try a smaller request.",
    );
  const seen = new Set<string>();
  let size = 0;
  return data.files.map((file: { path: string; content: string }) => {
    if (
      typeof file.path !== "string" ||
      !file.path ||
      file.path.startsWith("/") ||
      file.path.includes("\\") ||
      file.path.includes(":") ||
      file.path
        .split("/")
        .some(
          (p) =>
            !p ||
            p === "." ||
            p === ".." ||
            p === ".git" ||
            p === "node_modules",
        ) ||
      typeof file.content !== "string"
    )
      throw new Error("AI returned an invalid project path or file content.");
    if (seen.has(file.path.toLowerCase()))
      throw new Error("AI returned duplicate file paths.");
    seen.add(file.path.toLowerCase());
    if (existingPaths.includes(file.path) && !snapshot.has(file.path))
      throw new Error(
        `AI tried to edit a file it had not read: ${file.path}. Narrow the request.`,
      );
    size += file.content.length;
    if (size > 4 * 1024 * 1024) throw new Error("AI proposal exceeds 4 MB.");
    return {
      path: file.path,
      original: snapshot.get(file.path) ?? null,
      content: file.content,
    };
  });
}
