import type { Server as SocketIOServer } from "socket.io";
import { supabase } from "../config/supabase.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  RoomPeerPayload,
  ServerToClientEvents,
  SocketData,
  UserRole,
} from "../types/models.js";
import type { TypedSocket } from "./authMiddleware.js";
import {
  emitSystemChatMessage,
  formatPresenceSystemMessage,
  registerChatHandlers,
} from "./chatHandler.js";
import {
  persistEditorSnapshot,
  registerEditorHandlers,
  startEditorBackupLoop,
} from "./editorHandler.js";
import {
  cancelEmptyRoomTimeout,
  recordSessionActivity,
  scheduleEmptyRoomTimeout,
} from "./sessionTimeout.js";
import { registerWebRTCHandlers } from "./webrtcHandler.js";

export type TypedIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const REFRESH_GRACE_MS = 3000;

// Key: `${sessionId}:${userId}` -> pending leave timer for refresh overlap
const pendingLeaveTimers = new Map<string, NodeJS.Timeout>();

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function presenceKey(sessionId: string, userId: string): string {
  return `${sessionId}:${userId}`;
}

async function shouldEmitJoinSystemMessage(
  sessionId: string,
  role: UserRole
): Promise<boolean> {
  const joinContent = formatPresenceSystemMessage(role, "joined");
  const { data: lastMsg } = await supabase
    .from("messages")
    .select("type, content")
    .eq("session_id", sessionId)
    .eq("type", "system")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // Avoid duplicate consecutive "Mentor/Student joined" after server restarts
  if (lastMsg && lastMsg.content === joinContent) {
    return false;
  }

  return true;
}

export function registerSessionHandlers(io: TypedIOServer): void {
  startEditorBackupLoop();

  io.on("connection", (socket: TypedSocket) => {
    const currentUser = socket.data.user;
    if (!currentUser) {
      socket.disconnect(true);
      return;
    }

    registerEditorHandlers(io, socket);
    registerChatHandlers(io, socket);
    registerWebRTCHandlers(io, socket);

    socket.on("join-session", async ({ sessionId }) => {
      try {
        if (typeof sessionId !== "string" || !isValidUuid(sessionId)) {
          socket.emit("session:error", { message: "Invalid session ID." });
          return;
        }

        const { data: session, error: sessionError } = await supabase
          .from("sessions")
          .select("id, mentor_id, student_id, status")
          .eq("id", sessionId)
          .maybeSingle();

        if (sessionError || !session) {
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
          session.mentor_id === currentUser.id ||
          session.student_id === currentUser.id;

        if (!isParticipant) {
          socket.emit("session:error", {
            message: "You are not a participant of this session.",
          });
          return;
        }

        const key = presenceKey(sessionId, currentUser.id);
        const pendingLeave = pendingLeaveTimers.get(key);
        const reconnectedWithinGrace = Boolean(pendingLeave);
        if (pendingLeave) {
          clearTimeout(pendingLeave);
          pendingLeaveTimers.delete(key);
        }

        const previousSessionId = socket.data.activeSessionId;
        if (previousSessionId && previousSessionId !== sessionId) {
          await socket.leave(previousSessionId);
          socket.data.mediaReady = false;
          socket.to(previousSessionId).emit("user-left", {
            userId: currentUser.id,
            role: currentUser.role,
          });
        }

        const existingSockets = await io.in(sessionId).fetchSockets();
        const existingPeers: RoomPeerPayload[] = [];
        let userAlreadyPresent = false;

        for (const peerSocket of existingSockets) {
          const peerUser = peerSocket.data.user;
          if (!peerUser) continue;
          if (peerUser.id === currentUser.id) {
            userAlreadyPresent = true;
          } else {
            existingPeers.push({
              userId: peerUser.id,
              role: peerUser.role,
              fullName: peerUser.full_name,
            });
          }
        }

        await socket.join(sessionId);
        socket.data.activeSessionId = sessionId;

        cancelEmptyRoomTimeout(sessionId);
        recordSessionActivity(io, sessionId);

        socket.emit("session:joined", {
          sessionId,
          peers: existingPeers,
        });

        socket.to(sessionId).emit("user-joined", {
          userId: currentUser.id,
          role: currentUser.role,
          fullName: currentUser.full_name,
        });

        if (!userAlreadyPresent && !reconnectedWithinGrace) {
          const shouldEmit = await shouldEmitJoinSystemMessage(
            sessionId,
            currentUser.role
          );
          if (shouldEmit) {
            void emitSystemChatMessage(
              io,
              sessionId,
              formatPresenceSystemMessage(currentUser.role, "joined")
            );
          }
        }
      } catch (error) {
        console.error("Error in join-session:", error);
        socket.emit("session:error", {
          message: "Failed to join session room.",
        });
      }
    });

    socket.on("disconnect", async () => {
      const sessionId = socket.data.activeSessionId;
      socket.data.mediaReady = false;
      if (!sessionId) {
        return;
      }

      const remainingSockets = await io.in(sessionId).fetchSockets();
      const userStillConnected = remainingSockets.some(
        (s) => s.data.user?.id === currentUser.id
      );

      if (!userStillConnected) {
        const payload = {
          userId: currentUser.id,
          role: currentUser.role,
        };
        socket.to(sessionId).emit("peer:disconnected", payload);
        socket.to(sessionId).emit("user-left", payload);

        // Wait briefly before persisting "left" so quick page refreshes don't spam chat
        const key = presenceKey(sessionId, currentUser.id);
        const existingTimer = pendingLeaveTimers.get(key);
        if (existingTimer) {
          clearTimeout(existingTimer);
        }

        const leaveTimer = setTimeout(() => {
          pendingLeaveTimers.delete(key);
          void emitSystemChatMessage(
            io,
            sessionId,
            formatPresenceSystemMessage(currentUser.role, "left")
          );
        }, REFRESH_GRACE_MS);

        leaveTimer.unref();
        pendingLeaveTimers.set(key, leaveTimer);
      }

      if (remainingSockets.length === 0) {
        scheduleEmptyRoomTimeout(io, sessionId);
      }

      void persistEditorSnapshot(sessionId);
    });
  });
}
