"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, Copy, LogOut, StopCircle } from "lucide-react";
import { io } from "socket.io-client";
import { SessionChat } from "@/components/SessionChat";
import { SharedCodeEditor } from "@/components/SharedCodeEditor";
import { VideoPanel } from "@/components/VideoPanel";
import { useWebRTC } from "@/hooks/useWebRTC";
import type { MentorshipSession, Profile, UserRole } from "@/types/database";
import type { RoomPeerPayload, TypedClientSocket } from "@/types/socket";
import { cn } from "@/lib/utils";

export default function SessionWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sessionId = params.id;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<MentorshipSession | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [socketUrl, setSocketUrl] = useState<string | null>(null);
  const [iceServers, setIceServers] = useState<RTCIceServer[] | undefined>(
    undefined
  );
  const [socket, setSocket] = useState<TypedClientSocket | null>(null);
  const [roomJoined, setRoomJoined] = useState<boolean>(false);
  const [peerPresent, setPeerPresent] = useState<boolean>(false);
  const [peerWasDisconnected, setPeerWasDisconnected] =
    useState<boolean>(false);
  const [peerName, setPeerName] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);
  const [endingSession, setEndingSession] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 1. Load authenticated profile, JWT, socket URL, and session metadata
  useEffect(() => {
    let cancelled = false;

    const bootstrapSession = async (): Promise<void> => {
      setLoading(true);
      setErrorMessage(null);

      try {
        const authRes = await fetch("/auth/session");
        if (cancelled) return;

        if (!authRes.ok) {
          window.location.assign("/login");
          return;
        }

        const authData = (await authRes.json()) as {
          accessToken: string;
          socketUrl: string;
          iceServers?: RTCIceServer[];
        };

        const sessionRes = await fetch(`/api/sessions/${sessionId}`, {
          headers: {
            Authorization: `Bearer ${authData.accessToken}`,
          },
        });

        if (cancelled) return;

        if (sessionRes.status === 401) {
          await fetch("/auth/logout", { method: "POST" });
          window.location.assign("/login");
          return;
        }

        if (!sessionRes.ok) {
          const body = (await sessionRes.json().catch(() => null)) as {
            message?: string;
          } | null;
          setErrorMessage(
            body?.message ?? "Session not found or access denied."
          );
          setLoading(false);
          return;
        }

        const data = (await sessionRes.json()) as {
          profile: {
            id: string;
            email: string;
            full_name: string | null;
            role: UserRole;
          };
          session: MentorshipSession;
        };

        if (data.session.status === "ended") {
          setErrorMessage("This mentorship session has already ended.");
          setLoading(false);
          return;
        }

        setProfile({
          ...data.profile,
          created_at: new Date().toISOString(),
        });
        setSession(data.session);
        setAccessToken(authData.accessToken);
        setSocketUrl(authData.socketUrl);
        setIceServers(authData.iceServers);
        setLoading(false);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Unable to load mentorship session."
          );
          setLoading(false);
        }
      }
    };

    void bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, [router, sessionId]);

  const profileId = profile?.id ?? null;
  const sessionRowId = session?.id ?? null;

  // 2. Connect authenticated Socket.io client & handle room/reconnect lifecycle
  useEffect(() => {
    if (!accessToken || !socketUrl || !profileId || !sessionRowId) {
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1" &&
      socketUrl.includes("localhost")
    ) {
      setSocketError(
        `SOCKET_URL is not configured in production (currently ${socketUrl}). Set SOCKET_URL and API_URL in Vercel and redeploy.`
      );
    }

    const clientSocket: TypedClientSocket = io(socketUrl, {
      auth: { token: accessToken },
      transports: ["polling", "websocket"],
    });

    setSocket(clientSocket);
    setRoomJoined(false);

    const handleConnect = (): void => {
      setRoomJoined(false);
      setSocketError(null);
      clientSocket.emit("join-session", { sessionId });
    };

    const handleConnectError = (err: Error): void => {
      setRoomJoined(false);
      setSocketError(`Realtime connection failed (${socketUrl}): ${err.message}`);
    };

    const handleDisconnect = (): void => {
      setRoomJoined(false);
    };

    const handleSessionJoined = (payload: {
      sessionId: string;
      peers: readonly RoomPeerPayload[];
    }): void => {
      if (payload.sessionId !== sessionId) return;
      setRoomJoined(true);
      const firstPeer = payload.peers[0];
      if (firstPeer) {
        setPeerPresent(true);
        setPeerWasDisconnected(false);
        setPeerName(firstPeer.fullName);
      } else {
        setPeerPresent(false);
      }
    };

    const handleUserJoined = (peer: RoomPeerPayload): void => {
      setPeerPresent(true);
      setPeerWasDisconnected(false);
      setPeerName(peer.fullName);
      setSession((prev) => (prev ? { ...prev, status: "active" } : prev));
    };

    const handlePeerReady = (): void => {
      setPeerPresent(true);
      setPeerWasDisconnected(false);
    };

    const handlePeerDisconnected = (): void => {
      setPeerPresent(false);
      setPeerWasDisconnected(true);
    };

    const handleSessionError = (payload: { message: string }): void => {
      setErrorMessage(payload.message);
    };

    clientSocket.on("connect", handleConnect);
    clientSocket.on("connect_error", handleConnectError);
    clientSocket.on("disconnect", handleDisconnect);
    clientSocket.on("session:joined", handleSessionJoined);
    clientSocket.on("user-joined", handleUserJoined);
    clientSocket.on("webrtc:ready", handlePeerReady);
    clientSocket.on("peer:disconnected", handlePeerDisconnected);
    clientSocket.on("user-left", handlePeerDisconnected);
    clientSocket.on("session:error", handleSessionError);

    return () => {
      clientSocket.off("connect", handleConnect);
      clientSocket.off("connect_error", handleConnectError);
      clientSocket.off("disconnect", handleDisconnect);
      clientSocket.off("session:joined", handleSessionJoined);
      clientSocket.off("user-joined", handleUserJoined);
      clientSocket.off("webrtc:ready", handlePeerReady);
      clientSocket.off("peer:disconnected", handlePeerDisconnected);
      clientSocket.off("user-left", handlePeerDisconnected);
      clientSocket.off("session:error", handleSessionError);
      clientSocket.disconnect();
      setRoomJoined(false);
      setSocket(null);
    };
  }, [accessToken, profileId, sessionId, sessionRowId, socketUrl]);

  const handleSessionEndedRedirect = useCallback(() => {
    socket?.disconnect();
    router.replace("/dashboard");
  }, [router, socket]);

  const webrtc = useWebRTC({
    socket,
    sessionId,
    userRole: profile?.role ?? "student",
    roomJoined,
    iceServers,
    enabled: Boolean(profile && session),
    onSessionEnded: handleSessionEndedRedirect,
  });

  const handleCopyInvite = async (): Promise<void> => {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.invite_code);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleLeaveSession = (): void => {
    webrtc.cleanup();
    socket?.disconnect();
    router.replace("/dashboard");
  };

  const handleEndSession = async (): Promise<void> => {
    if (!profile || profile.role !== "mentor" || !accessToken || endingSession) {
      return;
    }

    setEndingSession(true);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/end`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to end session.");
      }

      webrtc.cleanup();
      socket?.disconnect();
      router.replace("/dashboard");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to end session."
      );
      setEndingSession(false);
    }
  };

  if (loading) {
    return (
      <main className="flex h-screen items-center justify-center bg-[#141923] text-sm text-slate-300">
        Loading mentorship session...
      </main>
    );
  }

  if (errorMessage || !profile || !session) {
    return (
      <main className="flex h-screen flex-col items-center justify-center gap-4 bg-[#141923] px-6 text-center text-slate-100">
        <p className="text-base font-medium text-red-400">
          {errorMessage ?? "Unable to open session."}
        </p>
        <button
          type="button"
          onClick={() => router.replace("/dashboard")}
          className="rounded-lg border border-[#323e54] bg-[#1b2230] px-4 py-2 text-sm font-medium text-slate-100 transition hover:bg-[#242e40]"
        >
          Back to Dashboard
        </button>
      </main>
    );
  }

  const isConnected = peerPresent || webrtc.peerConnected;
  const peerStatusText = isConnected
    ? "Connected"
    : peerWasDisconnected || webrtc.peerDisconnected
      ? "Waiting for peer to reconnect..."
      : "Waiting for peer...";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#141923] text-slate-100">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2d374b] bg-[#1b2230] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-sm font-semibold tracking-tight text-slate-100">
            EduConnect Session
          </h1>

          <span className="rounded-md border border-[#364259] bg-[#232c3d] px-2 py-0.5 text-[11px] font-medium capitalize text-slate-200">
            {session.status}
          </span>

          <button
            type="button"
            onClick={() => {
              void handleCopyInvite();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#364259] bg-[#232c3d] px-2.5 py-1 text-xs font-mono text-slate-100 transition hover:bg-[#2b364a]"
            title="Copy session invite code"
          >
            <span>Code: {session.invite_code}</span>
            {copiedInvite ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-300" />
            )}
          </button>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              isConnected
                ? "border-emerald-700/70 bg-emerald-950/60 text-emerald-300"
                : "border-amber-700/70 bg-amber-950/60 text-amber-300"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isConnected ? "bg-emerald-400" : "bg-amber-400"
              )}
            />
            {peerStatusText}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleLeaveSession}
            title="Leave the room without ending the session so you can rejoin later"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#364259] bg-[#232c3d] px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-[#2b364a]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave Session
          </button>

          {profile.role === "mentor" && (
            <button
              type="button"
              disabled={endingSession}
              onClick={() => {
                void handleEndSession();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <StopCircle className="h-3.5 w-3.5" />
              {endingSession ? "Ending..." : "End Session"}
            </button>
          )}
        </div>
      </header>

      {socketError && (
        <div className="border-b border-red-800/70 bg-red-950/70 px-4 py-2 text-xs text-red-200">
          {socketError}
        </div>
      )}

      {/* Main Split-Screen Workspace */}
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left (65%): Shared Monaco Code Editor */}
        <section className="h-[55%] min-h-0 w-full border-b border-[#2d374b] lg:h-full lg:w-[65%] lg:border-b-0 lg:border-r">
          <SharedCodeEditor
            sessionId={sessionId}
            socket={socket}
            roomJoined={roomJoined}
          />
        </section>

        {/* Right (35%): Stacked 1-on-1 Video Panel + Session Chat */}
        <aside className="flex h-[45%] min-h-0 w-full flex-col lg:h-full lg:w-[35%]">
          <div className="h-1/2 min-h-0">
            <VideoPanel
              localStream={webrtc.localStream}
              remoteStream={webrtc.remoteStream}
              connectionState={webrtc.connectionState}
              handshakeStage={webrtc.handshakeStage}
              peerPresent={peerPresent}
              peerConnected={webrtc.peerConnected}
              peerDisconnected={
                webrtc.peerDisconnected || peerWasDisconnected
              }
              peerName={peerName}
              userRole={profile.role}
              isMuted={webrtc.isMuted}
              isCameraOff={webrtc.isCameraOff}
              mediaError={webrtc.mediaError}
              onToggleMute={webrtc.toggleMute}
              onToggleCamera={webrtc.toggleCamera}
              onRetryVideo={webrtc.retryConnection}
            />
          </div>

          <div className="h-1/2 min-h-0">
            <SessionChat
              sessionId={sessionId}
              currentUserId={profile.id}
              socket={roomJoined ? socket : null}
              accessToken={accessToken}
            />
          </div>
        </aside>
      </main>
    </div>
  );
}
