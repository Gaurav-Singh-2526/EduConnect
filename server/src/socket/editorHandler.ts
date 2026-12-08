import type { Server as SocketIOServer } from "socket.io";
import { supabase } from "../config/supabase.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
  SupportedLanguage,
} from "../types/models.js";
import type { TypedSocket } from "./authMiddleware.js";
import { recordSessionActivity } from "./sessionTimeout.js";

type EditorIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const DEFAULT_STARTER_CODE = "// Start coding together...\n";
const DEFAULT_LANGUAGE: SupportedLanguage = "javascript";
const BACKUP_INTERVAL_MS = 30_000;

const ALLOWED_LANGUAGES: ReadonlySet<SupportedLanguage> = new Set([
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "html",
  "css",
]);

export interface ActiveEditorState {
  code: string;
  language: SupportedLanguage;
  updatedAt: number;
  dirty: boolean;
}

// Fast in-memory store keyed by sessionId for active 1-on-1 sessions
const activeEditorStates = new Map<string, ActiveEditorState>();
let backupTimer: NodeJS.Timeout | null = null;

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isSupportedLanguage(value: string): value is SupportedLanguage {
  return ALLOWED_LANGUAGES.has(value as SupportedLanguage);
}

function isAuthorizedInRoom(socket: TypedSocket, sessionId: string): boolean {
  if (!socket.data.user || !sessionId) {
    return false;
  }
  return (
    socket.data.activeSessionId === sessionId && socket.rooms.has(sessionId)
  );
}

async function getOrInitializeEditorState(
  sessionId: string
): Promise<ActiveEditorState> {
  const existing = activeEditorStates.get(sessionId);
  if (existing) {
    return existing;
  }

  // Seed from Supabase backup once if not yet cached in memory
  const { data: snapshot } = await supabase
    .from("code_snapshots")
    .select("code_content, language")
    .eq("session_id", sessionId)
    .maybeSingle();

  const seededState: ActiveEditorState = {
    code: snapshot?.code_content ?? DEFAULT_STARTER_CODE,
    language:
      snapshot && isSupportedLanguage(snapshot.language)
        ? snapshot.language
        : DEFAULT_LANGUAGE,
    updatedAt: 0,
    dirty: false,
  };

  activeEditorStates.set(sessionId, seededState);
  return seededState;
}

export async function persistEditorSnapshot(sessionId: string): Promise<void> {
  const state = activeEditorStates.get(sessionId);
  if (!state || !state.dirty) {
    return;
  }

  state.dirty = false;
  const { error } = await supabase.from("code_snapshots").upsert(
    {
      session_id: sessionId,
      code_content: state.code,
      language: state.language,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "session_id" }
  );

  if (error) {
    state.dirty = true;
    console.error(
      `Failed to persist code snapshot for ${sessionId}:`,
      error.message
    );
  }
}

export async function flushAndClearEditorState(
  sessionId: string
): Promise<void> {
  await persistEditorSnapshot(sessionId);
  activeEditorStates.delete(sessionId);
}

export function startEditorBackupLoop(): void {
  if (backupTimer) {
    return;
  }
  backupTimer = setInterval(() => {
    for (const [sessionId, state] of activeEditorStates.entries()) {
      if (state.dirty) {
        void persistEditorSnapshot(sessionId);
      }
    }
  }, BACKUP_INTERVAL_MS);
  backupTimer.unref();
}

export function registerEditorHandlers(
  io: EditorIOServer,
  socket: TypedSocket
): void {
  const user = socket.data.user;
  if (!user) {
    return;
  }

  // Verify user belongs to sessionId, join room, and send fast in-memory init state
  socket.on("editor:join", async ({ sessionId }) => {
    try {
      if (typeof sessionId !== "string" || !isValidUuid(sessionId)) {
        socket.emit("session:error", { message: "Invalid session ID." });
        return;
      }

      const { data: session, error } = await supabase
        .from("sessions")
        .select("id, mentor_id, student_id, status")
        .eq("id", sessionId)
        .maybeSingle();

      if (error || !session) {
        socket.emit("session:error", { message: "Session not found." });
        return;
      }

      if (session.status === "ended") {
        socket.emit("session:error", {
          message: "This session has already ended.",
        });
        return;
      }

      const isParticipant =
        session.mentor_id === user.id || session.student_id === user.id;

      if (!isParticipant) {
        socket.emit("session:error", {
          message: "Not authorized to access this editor session.",
        });
        return;
      }

      await socket.join(sessionId);
      socket.data.activeSessionId = sessionId;

      const state = await getOrInitializeEditorState(sessionId);
      socket.emit("editor:init", {
        code: state.code,
        language: state.language,
      });
    } catch (err) {
      console.error("Error in editor:join:", err);
      socket.emit("session:error", {
        message: "Failed to initialize shared editor.",
      });
    }
  });

  // Last-Write-Wins code synchronization
  socket.on("editor:code-change", ({ sessionId, code, timestamp }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      socket.emit("session:error", {
        message: "Not authorized for this editor session.",
      });
      return;
    }

    if (
      typeof code !== "string" ||
      typeof timestamp !== "number" ||
      !Number.isFinite(timestamp)
    ) {
      return;
    }

    const current = activeEditorStates.get(sessionId) ?? {
      code: DEFAULT_STARTER_CODE,
      language: DEFAULT_LANGUAGE,
      updatedAt: 0,
      dirty: false,
    };

    if (timestamp < current.updatedAt) {
      return;
    }

    current.code = code;
    current.updatedAt = timestamp;
    current.dirty = true;
    activeEditorStates.set(sessionId, current);
    recordSessionActivity(io, sessionId);

    socket.to(sessionId).emit("editor:code-update", {
      code,
      senderId: user.id,
      timestamp,
    });
  });

  // Language change broadcast + in-memory state update
  socket.on("editor:language-change", ({ sessionId, language }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      socket.emit("session:error", {
        message: "Not authorized for this editor session.",
      });
      return;
    }

    if (!isSupportedLanguage(language)) {
      socket.emit("session:error", {
        message: `Unsupported language: ${language}`,
      });
      return;
    }

    const current = activeEditorStates.get(sessionId) ?? {
      code: DEFAULT_STARTER_CODE,
      language: DEFAULT_LANGUAGE,
      updatedAt: 0,
      dirty: false,
    };

    current.language = language;
    current.dirty = true;
    activeEditorStates.set(sessionId, current);
    recordSessionActivity(io, sessionId);

    socket.to(sessionId).emit("editor:language-update", {
      language,
      senderId: user.id,
    });
  });

  // Ephemeral cursor position relay (no in-memory storage)
  socket.on("editor:cursor-change", ({ sessionId, lineNumber, column }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      return;
    }

    if (
      typeof lineNumber !== "number" ||
      typeof column !== "number" ||
      !Number.isInteger(lineNumber) ||
      !Number.isInteger(column) ||
      lineNumber < 1 ||
      column < 1
    ) {
      return;
    }

    socket.to(sessionId).emit("editor:cursor-update", {
      lineNumber,
      column,
      senderId: user.id,
    });
  });
}
