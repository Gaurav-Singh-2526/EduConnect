import type { Server as SocketIOServer } from "socket.io";
import { supabase } from "../config/supabase.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
  UserRole,
} from "../types/models.js";
import type { TypedSocket } from "./authMiddleware.js";
import { recordSessionActivity } from "./sessionTimeout.js";

export type ChatIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const MAX_CHAT_LENGTH = 4000;

function formatRoleLabel(role: UserRole): string {
  return role === "mentor" ? "Mentor" : "Student";
}

function isAuthorizedInRoom(socket: TypedSocket, sessionId: string): boolean {
  if (!socket.data.user || !sessionId) {
    return false;
  }
  return (
    socket.data.activeSessionId === sessionId && socket.rooms.has(sessionId)
  );
}

export async function emitSystemChatMessage(
  io: ChatIOServer,
  sessionId: string,
  content: string
): Promise<void> {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    return;
  }

  const { data: inserted, error } = await supabase
    .from("messages")
    .insert({
      session_id: sessionId,
      sender_id: null,
      type: "system",
      content: trimmed,
    })
    .select("id, session_id, sender_id, type, content, created_at")
    .single();

  if (error || !inserted) {
    console.error("Failed to insert system chat message:", error?.message);
    return;
  }

  io.to(sessionId).emit("chat:message", {
    id: inserted.id,
    sessionId: inserted.session_id,
    senderId: null,
    senderName: "System",
    senderRole: null,
    type: "system",
    content: inserted.content,
    createdAt: inserted.created_at,
  });
}

export function formatPresenceSystemMessage(
  role: UserRole,
  action: "joined" | "left"
): string {
  return `${formatRoleLabel(role)} ${action} the session`;
}

export function registerChatHandlers(
  io: ChatIOServer,
  socket: TypedSocket
): void {
  const user = socket.data.user;
  if (!user) {
    return;
  }

  socket.on("chat:send", async ({ sessionId, content }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      socket.emit("session:error", {
        message: "Not authorized for this session chat.",
      });
      return;
    }

    if (typeof content !== "string") {
      socket.emit("session:error", { message: "Invalid message content." });
      return;
    }

    const sanitized = content.trim();
    if (sanitized.length === 0 || sanitized.length > MAX_CHAT_LENGTH) {
      socket.emit("session:error", {
        message: "Message must be between 1 and 4000 characters.",
      });
      return;
    }

    const { data: inserted, error } = await supabase
      .from("messages")
      .insert({
        session_id: sessionId,
        sender_id: user.id,
        type: "user",
        content: sanitized,
      })
      .select("id, session_id, sender_id, type, content, created_at")
      .single();

    if (error || !inserted) {
      console.error("Failed to insert chat message:", error?.message);
      socket.emit("session:error", {
        message: "Failed to save chat message.",
      });
      return;
    }

    recordSessionActivity(io, sessionId);

    io.to(sessionId).emit("chat:message", {
      id: inserted.id,
      sessionId: inserted.session_id,
      senderId: inserted.sender_id,
      senderName: user.full_name ?? user.email,
      senderRole: user.role,
      type: "user",
      content: inserted.content,
      createdAt: inserted.created_at,
    });
  });
}
