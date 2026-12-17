"use client";

import { useEffect, useRef } from "react";
import { Mic, MicOff, UserRound, Video, VideoOff } from "lucide-react";
import type { UserRole } from "@/types/database";
import { cn } from "@/lib/utils";

export interface VideoPanelProps {
  readonly localStream: MediaStream | null;
  readonly remoteStream: MediaStream | null;
  readonly connectionState: RTCPeerConnectionState | "idle";
  readonly handshakeStage?: string;
  readonly peerPresent: boolean;
  readonly peerConnected: boolean;
  readonly peerDisconnected: boolean;
  readonly peerName: string | null;
  readonly userRole: UserRole;
  readonly isMuted: boolean;
  readonly isCameraOff: boolean;
  readonly mediaError: string | null;
  readonly onToggleMute: () => void;
  readonly onToggleCamera: () => void;
  readonly onRetryVideo?: () => void;
}

function getStatusLabel(
  connectionState: RTCPeerConnectionState | "idle",
  handshakeStage: string | undefined,
  peerPresent: boolean,
  peerConnected: boolean,
  peerDisconnected: boolean
): string {
  if (peerConnected || connectionState === "connected") {
    return "Connected";
  }
  if (connectionState === "failed") {
    return "Video connection failed (firewall/NAT blocked P2P)";
  }
  if (peerDisconnected) {
    return "Waiting for peer to reconnect...";
  }
  if (connectionState === "connecting") {
    return `Establishing video call (${handshakeStage ?? "connecting"})...`;
  }
  if (peerPresent) {
    return `Peer joined (${handshakeStage ?? "waiting for video"})`;
  }
  return "Waiting for peer...";
}

export function VideoPanel({
  localStream,
  remoteStream,
  connectionState,
  handshakeStage,
  peerPresent,
  peerConnected,
  peerDisconnected,
  peerName,
  userRole,
  isMuted,
  isCameraOff,
  mediaError,
  onToggleMute,
  onToggleCamera,
  onRetryVideo,
}: VideoPanelProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (videoEl) {
      videoEl.srcObject = localStream;
    }
  }, [localStream, isCameraOff]);

  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (videoEl) {
      videoEl.srcObject = remoteStream;
      if (remoteStream) {
        void videoEl.play().catch(() => undefined);
      }
    }
  }, [remoteStream, peerConnected]);

  const peerLabel =
    peerName ?? (userRole === "mentor" ? "Student" : "Mentor");
  const statusLabel = getStatusLabel(
    connectionState,
    handshakeStage,
    peerPresent,
    peerConnected,
    peerDisconnected
  );

  const remoteHasVideo =
    Boolean(remoteStream) && remoteStream!.getVideoTracks().length > 0;

  return (
    <section
      aria-label="1-on-1 Video Panel"
      className="flex h-full flex-col bg-zinc-950 text-zinc-100"
    >
      {/* Main Remote Video Frame + Local PiP */}
      <div className="relative flex-1 overflow-hidden bg-zinc-900">
        {remoteStream && peerConnected && remoteHasVideo ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
            {remoteStream && peerConnected && (
              <audio
                ref={(el) => {
                  if (el && el.srcObject !== remoteStream) {
                    el.srcObject = remoteStream;
                    void el.play().catch(() => undefined);
                  }
                }}
                autoPlay
              />
            )}
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800 text-zinc-400">
              <UserRound className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-zinc-200">{peerLabel}</p>
            <p className="text-xs text-zinc-400">
              {peerConnected ? "Audio connected (camera off)" : statusLabel}
            </p>
            {peerPresent && !peerConnected && onRetryVideo && (
              <button
                type="button"
                onClick={onRetryVideo}
                className="mt-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-700"
              >
                Retry Video
              </button>
            )}
          </div>
        )}

        {/* Remote Peer Status Badge */}
        <div className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-zinc-950/75 px-2.5 py-1 text-xs font-medium backdrop-blur">
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              peerConnected ? "bg-emerald-400" : "bg-amber-400"
            )}
          />
          <span>{peerLabel}</span>
        </div>

        {/* Local Video Picture-in-Picture (muted to prevent audio feedback) */}
        <div className="absolute bottom-3 right-3 h-24 w-36 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 shadow-lg">
          {localStream && !isCameraOff ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-zinc-400">
              <VideoOff className="h-4 w-4" />
              <span className="text-[11px]">Camera Off</span>
            </div>
          )}
          <span className="absolute bottom-1 left-1.5 rounded bg-zinc-950/80 px-1.5 py-0.5 text-[10px] text-zinc-200">
            You
          </span>
        </div>
      </div>

      {/* Media Permission Error Banner */}
      {mediaError && (
        <div className="border-t border-red-900/60 bg-red-950/60 px-3 py-1.5 text-xs text-red-200">
          {mediaError}
        </div>
      )}

      {/* Mic & Camera Toggle Controls */}
      <div className="flex items-center justify-center gap-3 border-t border-[#2d374b] bg-[#1b2230] px-4 py-2.5">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
          title={isMuted ? "Unmute microphone" : "Mute microphone"}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border transition",
            isMuted
              ? "border-red-700/70 bg-red-950/70 text-red-300 hover:bg-red-900/70"
              : "border-[#364259] bg-[#232c3d] text-slate-100 hover:bg-[#2b364a]"
          )}
        >
          {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          aria-label={isCameraOff ? "Turn camera on" : "Turn camera off"}
          title={isCameraOff ? "Turn camera on" : "Turn camera off"}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border transition",
            isCameraOff
              ? "border-red-700/70 bg-red-950/70 text-red-300 hover:bg-red-900/70"
              : "border-[#364259] bg-[#232c3d] text-slate-100 hover:bg-[#2b364a]"
          )}
        >
          {isCameraOff ? (
            <VideoOff className="h-4 w-4" />
          ) : (
            <Video className="h-4 w-4" />
          )}
        </button>
      </div>
    </section>
  );
}
