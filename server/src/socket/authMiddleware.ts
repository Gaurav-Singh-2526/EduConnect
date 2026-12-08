import type { Socket } from "socket.io";
import { supabase } from "../config/supabase.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../types/models.js";
import { getOrCreateProfileForAuthUser } from "../utils/profileSync.js";

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

function extractHandshakeToken(socket: TypedSocket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim().length > 0) {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket.handshake.headers.authorization;
  if (typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }

  return null;
}

export async function socketAuthMiddleware(
  socket: TypedSocket,
  next: (err?: Error) => void
): Promise<void> {
  try {
    const token = extractHandshakeToken(socket);
    if (!token) {
      next(new Error("Unauthorized: Missing authentication token."));
      return;
    }

    const { data: authData, error: authError } = await supabase.auth.getUser(
      token
    );

    if (authError || !authData.user) {
      next(new Error("Unauthorized: Invalid or expired Supabase JWT."));
      return;
    }

    const profile = await getOrCreateProfileForAuthUser(authData.user);
    if (!profile) {
      next(new Error("Unauthorized: User profile could not be loaded."));
      return;
    }

    socket.data.user = profile;
    next();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Socket authentication failed.";
    next(new Error(message));
  }
}
