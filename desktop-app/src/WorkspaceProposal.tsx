import { useState } from "react";
import { DiffEditor } from "@monaco-editor/react";
import type { WorkspaceChange } from "./types";
export function WorkspaceProposal({
  changes,
  onAccept,
  onReject,
}: {
  changes: WorkspaceChange[];
  onAccept: () => Promise<void>;
  onReject: () => void;
}) {
  const [index, setIndex] = useState(0),
    [applying, setApplying] = useState(false),
    [error, setError] = useState("");
  const file = changes[index];
  return (
    <div className="diff-overlay">
      <header>
        <b>Review workspace changes · {changes.length} files</b>
        <button
          disabled={applying}
          className="accent"
          onClick={async () => {
            setApplying(true);
            try {
              await onAccept();
            } catch (e) {
              setError(String(e));
            } finally {
              setApplying(false);
            }
          }}
        >
          {applying ? "Applying…" : "Accept all & save"}
        </button>
        <button disabled={applying} onClick={onReject}>
          Reject
        </button>
      </header>
      <div className="proposal-files">
        {changes.map((c, i) => (
          <button
            className={i === index ? "chosen" : ""}
            key={c.path}
            onClick={() => setIndex(i)}
          >
            {c.original === null ? "+ " : "~ "}
            {c.path}
          </button>
        ))}
      </div>
      {error && (
        <p className="proposal-error" role="alert">
          {error}
        </p>
      )}
      <DiffEditor
        theme="vs-dark"
        original={file.original || ""}
        modified={file.content}
        options={{ readOnly: true, automaticLayout: true }}
      />
      <p className="proposal-note">
        Review every file. Acceptance writes these changes to disk. Use “Undo
        last workspace edit” in the command palette to revert.
      </p>
    </div>
  );
}
