import type { Server as SocketIOServer } from "socket.io";
import { supabase } from "../config/supabase.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../types/models.js";
import { emitSystemChatMessage } from "./chatHandler.js";
import { flushAndClearEditorState } from "./editorHandler.js";

export type LifecycleIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const INACTIVITY_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 hours
const ALL_DISCONNECTED_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

const inactivityTimers = new Map<string, NodeJS.Timeout>();
const emptyRoomTimers = new Map<string, NodeJS.Timeout>();

export function clearSessionTimers(sessionId: string): void {
  const inactivityTimer = inactivityTimers.get(sessionId);
  if (inactivityTimer) {
    clearTimeout(inactivityTimer);
    inactivityTimers.delete(sessionId);
  }

  const emptyTimer = emptyRoomTimers.get(sessionId);
  if (emptyTimer) {
    clearTimeout(emptyTimer);
    emptyRoomTimers.delete(sessionId);
  }
}

export async function endSessionAndNotify(
  io: LifecycleIOServer,
  sessionId: string,
  reason: string
): Promise<void> {
  clearSessionTimers(sessionId);
  await flushAndClearEditorState(sessionId);

  const { error } = await supabase
    .from("sessions")
    .update({
      status: "ended",
      ended_at: new Date().toISOString(),
    })
    .eq("id", sessionId)
    .neq("status", "ended");

  if (error) {
    console.error(`Failed to auto-end session ${sessionId}:`, error.message);
    return;
  }

  await emitSystemChatMessage(io, sessionId, reason);
  io.to(sessionId).emit("session:ended", { sessionId, reason });
}

export function recordSessionActivity(
  io: LifecycleIOServer,
  sessionId: string
): void {
  const existing = inactivityTimers.get(sessionId);
  if (existing) {
    clearTimeout(existing);
  }

  const timer = setTimeout(() => {
    inactivityTimers.delete(sessionId);
    void endSessionAndNotify(
      io,
      sessionId,
      "Session ended automatically after 2 hours of inactivity"
    );
  }, INACTIVITY_TIMEOUT_MS);

  timer.unref();
  inactivityTimers.set(sessionId, timer);
}

export function cancelEmptyRoomTimeout(sessionId: string): void {
  const existing = emptyRoomTimers.get(sessionId);
  if (existing) {
    clearTimeout(existing);
    emptyRoomTimers.delete(sessionId);
  }
}

export function scheduleEmptyRoomTimeout(
  io: LifecycleIOServer,
  sessionId: string
): void {
  cancelEmptyRoomTimeout(sessionId);

  const timer = setTimeout(() => {
    emptyRoomTimers.delete(sessionId);
    void endSessionAndNotify(
      io,
      sessionId,
      "Session ended after both participants remained disconnected for 15 minutes"
    );
  }, ALL_DISCONNECTED_TIMEOUT_MS);

  timer.unref();
  emptyRoomTimers.set(sessionId, timer);
}
