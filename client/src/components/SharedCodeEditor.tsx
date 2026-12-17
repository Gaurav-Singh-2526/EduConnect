"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Monaco, OnMount } from "@monaco-editor/react";
import { Check, Copy } from "lucide-react";
import { throttle } from "@/lib/throttle";
import type { SupportedLanguage } from "@/types/database";
import type {
  EditorCodeUpdatePayload,
  EditorCursorUpdatePayload,
  EditorInitPayload,
  EditorLanguageUpdatePayload,
  TypedClientSocket,
} from "@/types/socket";
import { cn } from "@/lib/utils";

type MonacoEditorInstance = Parameters<OnMount>[0];

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-sm text-zinc-400">
      Loading code editor...
    </div>
  ),
});

const LANGUAGE_OPTIONS: ReadonlyArray<{
  readonly value: SupportedLanguage;
  readonly label: string;
}> = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
];

const CODE_THROTTLE_MS = 280;
const CURSOR_THROTTLE_MS = 120;

export interface SharedCodeEditorProps {
  readonly sessionId: string;
  readonly socket: TypedClientSocket | null;
  readonly roomJoined: boolean;
}

export function SharedCodeEditor({
  sessionId,
  socket,
  roomJoined,
}: SharedCodeEditorProps) {
  const [code, setCode] = useState<string>("// Start coding together...\n");
  const [language, setLanguage] = useState<SupportedLanguage>("javascript");
  const [syncStatus, setSyncStatus] = useState<"Synced" | "Syncing...">(
    "Synced"
  );
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const isRemoteUpdate = useRef<boolean>(false);
  const remoteDecorationsRef = useRef<string[]>([]);
  const codeRef = useRef<string>(code);

  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  const throttledEmitCode = useMemo(
    () =>
      throttle((nextCode: string) => {
        if (!socket || !roomJoined) return;
        socket.emit("editor:code-change", {
          sessionId,
          code: nextCode,
          timestamp: Date.now(),
        });
        setSyncStatus("Synced");
      }, CODE_THROTTLE_MS),
    [roomJoined, sessionId, socket]
  );

  const throttledEmitCursor = useMemo(
    () =>
      throttle((lineNumber: number, column: number) => {
        if (!socket || !roomJoined) return;
        socket.emit("editor:cursor-change", {
          sessionId,
          lineNumber,
          column,
        });
      }, CURSOR_THROTTLE_MS),
    [roomJoined, sessionId, socket]
  );

  useEffect(() => {
    return () => {
      throttledEmitCode.cancel();
      throttledEmitCursor.cancel();
    };
  }, [throttledEmitCode, throttledEmitCursor]);

  // Join editor channel and bind incoming Socket.io updates
  useEffect(() => {
    if (!socket || !roomJoined) {
      return;
    }

    const applyRemoteCode = (nextCode: string): void => {
      const editor = editorRef.current;
      codeRef.current = nextCode;
      setCode(nextCode);

      if (!editor) {
        return;
      }

      const model = editor.getModel();
      if (!model || model.getValue() === nextCode) {
        return;
      }

      const savedPosition = editor.getPosition();
      isRemoteUpdate.current = true;
      editor.setValue(nextCode);
      if (savedPosition) {
        editor.setPosition(savedPosition);
      }
      isRemoteUpdate.current = false;
    };

    const handleEditorInit = (payload: EditorInitPayload): void => {
      setLanguage(payload.language);
      applyRemoteCode(payload.code);
      setSyncStatus("Synced");
    };

    const handleCodeUpdate = (payload: EditorCodeUpdatePayload): void => {
      applyRemoteCode(payload.code);
      setSyncStatus("Synced");
    };

    const handleLanguageUpdate = (
      payload: EditorLanguageUpdatePayload
    ): void => {
      setLanguage(payload.language);
    };

    const handleCursorUpdate = (payload: EditorCursorUpdatePayload): void => {
      const editor = editorRef.current;
      const monaco = monacoRef.current;
      if (!editor || !monaco) return;

      const range = new monaco.Range(
        payload.lineNumber,
        payload.column,
        payload.lineNumber,
        payload.column
      );

      remoteDecorationsRef.current = editor.deltaDecorations(
        remoteDecorationsRef.current,
        [
          {
            range,
            options: {
              isWholeLine: true,
              className: "remote-cursor-line",
              glyphMarginClassName: "remote-cursor-glyph",
            },
          },
        ]
      );
    };

    const handleUserLeft = (): void => {
      const editor = editorRef.current;
      if (!editor) return;
      remoteDecorationsRef.current = editor.deltaDecorations(
        remoteDecorationsRef.current,
        []
      );
    };

    socket.on("editor:init", handleEditorInit);
    socket.on("editor:code-update", handleCodeUpdate);
    socket.on("editor:language-update", handleLanguageUpdate);
    socket.on("editor:cursor-update", handleCursorUpdate);
    socket.on("user-left", handleUserLeft);

    socket.emit("editor:join", { sessionId });

    return () => {
      socket.off("editor:init", handleEditorInit);
      socket.off("editor:code-update", handleCodeUpdate);
      socket.off("editor:language-update", handleLanguageUpdate);
      socket.off("editor:cursor-update", handleCursorUpdate);
      socket.off("user-left", handleUserLeft);
    };
  }, [roomJoined, sessionId, socket]);

  const handleEditorMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;

    // Ensure initial value matches latest hydrated state
    if (editor.getValue() !== codeRef.current) {
      isRemoteUpdate.current = true;
      editor.setValue(codeRef.current);
      isRemoteUpdate.current = false;
    }

    editor.onDidChangeCursorPosition((event) => {
      if (isRemoteUpdate.current) return;
      throttledEmitCursor(event.position.lineNumber, event.position.column);
    });
  };

  const handleEditorChange = (value: string | undefined): void => {
    if (isRemoteUpdate.current) {
      return;
    }
    const nextCode = value ?? "";
    setCode(nextCode);
    setSyncStatus("Syncing...");
    throttledEmitCode(nextCode);
  };

  const handleLanguageChange = (nextLanguage: SupportedLanguage): void => {
    setLanguage(nextLanguage);
    if (socket && roomJoined) {
      socket.emit("editor:language-change", {
        sessionId,
        language: nextLanguage,
      });
    }
  };

  const handleCopyCode = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(codeRef.current);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#1e1e1e]">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2d374b] bg-[#1b2230] px-4 py-2">
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <span>Language</span>
            <select
              value={language}
              onChange={(e) =>
                handleLanguageChange(e.target.value as SupportedLanguage)
              }
              className="rounded-lg border border-[#364259] bg-[#232c3d] px-2.5 py-1 text-xs font-medium text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              syncStatus === "Synced"
                ? "border-emerald-700/70 bg-emerald-950/60 text-emerald-300"
                : "border-amber-700/70 bg-amber-950/60 text-amber-300"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                syncStatus === "Synced" ? "bg-emerald-400" : "bg-amber-400"
              )}
            />
            {syncStatus}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            void handleCopyCode();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#364259] bg-[#232c3d] px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-[#2b364a]"
        >
          {copiedCode ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-slate-300" />
              Copy Code
            </>
          )}
        </button>
      </div>

      {/* Monaco Editor */}
      <div className="min-h-0 flex-1">
        <MonacoEditor
          height="100%"
          language={language}
          value={code}
          theme="vs-dark"
          onMount={handleEditorMount}
          onChange={handleEditorChange}
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            wordWrap: "on",
            automaticLayout: true,
            tabSize: 2,
            glyphMargin: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
}
