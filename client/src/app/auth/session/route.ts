import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];

  const turnUrl = process.env.TURN_URL?.trim();
  if (turnUrl) {
    const turnServer: RTCIceServer = { urls: turnUrl };
    const turnUsername = process.env.TURN_USERNAME?.trim();
    const turnCredential = process.env.TURN_CREDENTIAL?.trim();
    if (turnUsername) turnServer.username = turnUsername;
    if (turnCredential) turnServer.credential = turnCredential;
    servers.push(turnServer);
  }

  return servers;
}

export async function GET(): Promise<NextResponse> {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { session: currentSession },
    } = await supabase.auth.getSession();

    if (!currentSession) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    let activeSession = currentSession;
    const expiresAtMs = (currentSession.expires_at ?? 0) * 1000;
    const needsRefresh = expiresAtMs <= Date.now() + 60_000;

    if (needsRefresh) {
      const { data: refreshed, error: refreshError } =
        await supabase.auth.refreshSession();

      if (refreshError || !refreshed.session) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { message: "Session expired. Please log in again." },
          { status: 401 }
        );
      }

      activeSession = refreshed.session;
    }

    const socketUrl = (
      process.env.SOCKET_URL?.trim() ||
      process.env.API_URL?.trim() ||
      "http://localhost:4000"
    ).replace(/\/+$/, "");

    return NextResponse.json({
      accessToken: activeSession.access_token,
      userId: activeSession.user.id,
      socketUrl,
      iceServers: buildIceServers(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to read session.",
      },
      { status: 500 }
    );
  }
}
