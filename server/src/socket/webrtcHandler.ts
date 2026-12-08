import type { Server as SocketIOServer } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../types/models.js";
import type { TypedSocket } from "./authMiddleware.js";

export type WebRTCIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

function isAuthorizedInRoom(socket: TypedSocket, sessionId: string): boolean {
  if (!socket.data.user || !sessionId) {
    return false;
  }
  return (
    socket.data.activeSessionId === sessionId && socket.rooms.has(sessionId)
  );
}

export function registerWebRTCHandlers(
  io: WebRTCIOServer,
  socket: TypedSocket
): void {
  const user = socket.data.user;
  if (!user) {
    return;
  }

  socket.on("webrtc:ready", async ({ sessionId }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      socket.emit("session:error", {
        message: "Not authorized for WebRTC in this session.",
      });
      return;
    }

    socket.data.mediaReady = true;

    // Notify existing peer in room that this user's local media is ready
    socket.to(sessionId).emit("webrtc:ready", {
      userId: user.id,
      role: user.role,
    });

    // If peer is already media-ready in the room, notify this socket as well
    // so deterministic Mentor-offerer rule triggers regardless of join order.
    const roomSockets = await io.in(sessionId).fetchSockets();
    for (const peerSocket of roomSockets) {
      const peerUser = peerSocket.data.user;
      if (
        peerUser &&
        peerUser.id !== user.id &&
        peerSocket.data.mediaReady === true
      ) {
        socket.emit("webrtc:ready", {
          userId: peerUser.id,
          role: peerUser.role,
        });
      }
    }
  });

  socket.on("webrtc:offer", ({ sessionId, sdp }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      socket.emit("session:error", {
        message: "Not authorized for WebRTC in this session.",
      });
      return;
    }
    socket.to(sessionId).emit("webrtc:offer", {
      sdp,
      senderId: user.id,
    });
  });

  socket.on("webrtc:answer", ({ sessionId, sdp }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      socket.emit("session:error", {
        message: "Not authorized for WebRTC in this session.",
      });
      return;
    }
    socket.to(sessionId).emit("webrtc:answer", {
      sdp,
      senderId: user.id,
    });
  });

  socket.on("webrtc:ice-candidate", ({ sessionId, candidate }) => {
    if (!isAuthorizedInRoom(socket, sessionId)) {
      return;
    }
    socket.to(sessionId).emit("webrtc:ice-candidate", {
      candidate,
      senderId: user.id,
    });
  });
}
