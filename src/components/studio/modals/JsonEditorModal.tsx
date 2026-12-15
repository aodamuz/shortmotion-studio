import {
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default function JsonEditorModal() {
  const open = useProjectStore((s: ProjectStoreState) => s.jsonModalOpen);
  const setOpen = useProjectStore((s: ProjectStoreState) => s.setJsonModalOpen);

  const [jsonText, setJsonText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setCopied(false);
    setJsonText(studioRuntime.getPortableJsonText());
    window.requestAnimationFrame(() => textareaRef.current?.focus());

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, setOpen]);

  if (!open) return null;

  const handleCopy = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(jsonText).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  const handleApply = () => {
    const res = studioRuntime.applyScriptJson(jsonText);
    if (!res.ok) {
      setErrorMessage(res.error);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-json-title"
      onClick={(e: ReactMouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget) {
          setOpen(false);
        }
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl bg-studio-panel border border-white/15 rounded-xl shadow-2xl flex flex-col max-h-modal">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2
            id="modal-json-title"
            className="font-display font-bold text-base text-white"
          >
            PROJECT_SCRIPT JSON
          </h2>
          <button
            type="button"
            aria-label="Close JSON modal"
            onClick={() => setOpen(false)}
            className="text-slate-400 hover:text-white text-sm px-2 py-1 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="p-4 flex-1 min-h-0 flex flex-col gap-2">
          <p className="text-xs text-slate-400">
            Edit, copy, or paste the full deterministic{" "}
            <code className="font-mono text-slate-200">PROJECT_SCRIPT</code>{" "}
            schema below.
          </p>
          <textarea
            ref={textareaRef}
            aria-label="Project script JSON"
            spellCheck={false}
            value={jsonText}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
              setJsonText(e.target.value)
            }
            className="flex-1 min-h-json-editor w-full bg-studio-bg border border-white/10 rounded-lg p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-studio-accent resize-none"
          />
          {errorMessage && (
            <p className="text-xs text-rose-400 font-medium">{errorMessage}</p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-1.5 rounded-md bg-studio-surface hover:bg-studio-elevated border border-white/10 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-1.5 rounded-md bg-studio-accent hover:bg-studio-accentHover text-xs font-semibold text-white cursor-pointer"
            >
              Apply Script
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
