"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UserRole } from "@/types/database";
import type {
  IceCandidatePayload,
  SessionDescriptionPayload,
  TypedClientSocket,
} from "@/types/socket";

export interface UseWebRTCParams {
  readonly socket: TypedClientSocket | null;
  readonly sessionId: string;
  readonly userRole: UserRole;
  readonly roomJoined: boolean;
  readonly iceServers?: readonly RTCIceServer[];
  readonly enabled?: boolean;
  readonly onSessionEnded?: () => void;
}

export interface UseWebRTCReturn {
  readonly localStream: MediaStream | null;
  readonly remoteStream: MediaStream | null;
  readonly connectionState: RTCPeerConnectionState | "idle";
  readonly handshakeStage: string;
  readonly peerConnected: boolean;
  readonly peerDisconnected: boolean;
  readonly isMuted: boolean;
  readonly isCameraOff: boolean;
  readonly mediaError: string | null;
  readonly toggleMute: () => void;
  readonly toggleCamera: () => void;
  readonly retryConnection: () => void;
  readonly cleanup: () => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

const MEDIA_TIMEOUT_MS = 15000;

function formatCameraFallbackReason(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "Camera permission denied — allow camera access in browser site settings (audio only).";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No camera device detected — connected with audio only.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Camera is in use by another app or failed to start — connected with audio only.";
    }
    return `Camera unavailable (${error.name}: ${error.message}) — connected with audio only.`;
  }
  if (error instanceof Error) {
    return `Camera unavailable (${error.message}) — connected with audio only.`;
  }
  return "Camera unavailable — connected with audio only.";
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function useWebRTC({
  socket,
  sessionId,
  userRole,
  roomJoined,
  iceServers,
  enabled = true,
  onSessionEnded,
}: UseWebRTCParams): UseWebRTCReturn {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<
    RTCPeerConnectionState | "idle"
  >("idle");
  const [peerConnected, setPeerConnected] = useState<boolean>(false);
  const [peerDisconnected, setPeerDisconnected] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isCameraOff, setIsCameraOff] = useState<boolean>(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaReady, setMediaReady] = useState<boolean>(false);
  const [handshakeStage, setHandshakeStage] = useState<string>("idle");

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localMediaPromiseRef = useRef<Promise<MediaStream | null> | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const isMountedRef = useRef<boolean>(true);
  const iceServersRef = useRef<RTCIceServer[]>(
    iceServers && iceServers.length > 0 ? [...iceServers] : DEFAULT_ICE_SERVERS
  );
  const onSessionEndedRef = useRef<(() => void) | undefined>(onSessionEnded);

  useEffect(() => {
    iceServersRef.current =
      iceServers && iceServers.length > 0
        ? [...iceServers]
        : DEFAULT_ICE_SERVERS;
  }, [iceServers]);

  useEffect(() => {
    onSessionEndedRef.current = onSessionEnded;
  }, [onSessionEnded]);

  const closePeerConnection = useCallback((markDisconnected = false) => {
    const pc = peerConnectionRef.current;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;
      pc.close();
      peerConnectionRef.current = null;
    }

    stopMediaStream(remoteStreamRef.current);
    remoteStreamRef.current = null;
    pendingIceCandidatesRef.current = [];

    if (isMountedRef.current) {
      setRemoteStream(null);
      setPeerConnected(false);
      setPeerDisconnected(markDisconnected);
      setConnectionState("idle");
    }
  }, []);

  const cleanup = useCallback(() => {
    closePeerConnection(false);
    stopMediaStream(localStreamRef.current);
    localStreamRef.current = null;
    localMediaPromiseRef.current = null;

    if (isMountedRef.current) {
      setLocalStream(null);
      setMediaReady(false);
    }
  }, [closePeerConnection]);

  const ensureLocalMedia = useCallback(async (): Promise<MediaStream | null> => {
    if (localStreamRef.current) {
      return localStreamRef.current;
    }
    if (localMediaPromiseRef.current) {
      return localMediaPromiseRef.current;
    }

    const promise = (async (): Promise<MediaStream | null> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (isMountedRef.current) {
          setMediaError("Media devices are not supported in this browser.");
          setMediaReady(true);
        }
        return null;
      }

      try {
        setHandshakeStage("acquiring-media");
        const stream = await withTimeout(
          navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          }),
          MEDIA_TIMEOUT_MS,
          "Camera/mic prompt timed out"
        );

        if (!isMountedRef.current) {
          stopMediaStream(stream);
          return null;
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        setMediaError(null);
        setMediaReady(true);
        setHandshakeStage("media-ready");
        return stream;
      } catch (primaryError) {
        try {
          const audioStream = await withTimeout(
            navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            }),
            MEDIA_TIMEOUT_MS,
            "Microphone prompt timed out"
          );

          if (!isMountedRef.current) {
            stopMediaStream(audioStream);
            return null;
          }

          localStreamRef.current = audioStream;
          setLocalStream(audioStream);
          setIsCameraOff(true);
          setMediaError(formatCameraFallbackReason(primaryError));
          setMediaReady(true);
          setHandshakeStage("media-ready");
          return audioStream;
        } catch {
          const message =
            primaryError instanceof Error
              ? primaryError.message
              : "Unable to access camera or microphone.";
          if (isMountedRef.current) {
            setMediaError(`${message} (receiving peer media only)`);
            setMediaReady(true);
            setHandshakeStage("media-ready");
          }
          return null;
        }
      }
    })();

    localMediaPromiseRef.current = promise;
    return promise;
  }, []);

  const createPeerConnection = useCallback(
    async (activeSocket: TypedClientSocket): Promise<RTCPeerConnection> => {
      if (peerConnectionRef.current) {
        closePeerConnection(false);
      }

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
      });
      peerConnectionRef.current = pc;
      if (isMountedRef.current) {
        setConnectionState("connecting");
      }

      const media = await ensureLocalMedia();
      if (media && media.getTracks().length > 0) {
        for (const track of media.getTracks()) {
          pc.addTrack(track, media);
        }
        if (media.getAudioTracks().length === 0) {
          pc.addTransceiver("audio", { direction: "sendrecv" });
        }
        if (media.getVideoTracks().length === 0) {
          pc.addTransceiver("video", { direction: "sendrecv" });
        }
      } else {
        pc.addTransceiver("audio", { direction: "sendrecv" });
        pc.addTransceiver("video", { direction: "sendrecv" });
      }

      const incomingStream = new MediaStream();
      remoteStreamRef.current = incomingStream;
      if (isMountedRef.current) {
        setRemoteStream(incomingStream);
      }

      pc.ontrack = (event: RTCTrackEvent) => {
        const [firstStream] = event.streams;
        if (firstStream) {
          for (const track of firstStream.getTracks()) {
            const exists = incomingStream
              .getTracks()
              .some((t) => t.id === track.id);
            if (!exists) {
              incomingStream.addTrack(track);
            }
          }
        } else {
          incomingStream.addTrack(event.track);
        }

        if (isMountedRef.current) {
          setRemoteStream(new MediaStream(incomingStream.getTracks()));
          setPeerConnected(true);
          setPeerDisconnected(false);
        }
      };

      pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
        if (!event.candidate) return;
        const candidateJson = event.candidate.toJSON();
        const payload: IceCandidatePayload = {
          candidate: candidateJson.candidate,
          sdpMid: candidateJson.sdpMid ?? null,
          sdpMLineIndex: candidateJson.sdpMLineIndex ?? null,
          usernameFragment: candidateJson.usernameFragment ?? null,
        };
        activeSocket.emit("webrtc:ice-candidate", {
          sessionId,
          candidate: payload,
        });
      };

      pc.oniceconnectionstatechange = () => {
        if (!isMountedRef.current) return;
        const iceState = pc.iceConnectionState;
        if (iceState === "connected" || iceState === "completed") {
          setPeerConnected(true);
          setPeerDisconnected(false);
          setConnectionState("connected");
        } else if (iceState === "failed") {
          setPeerConnected(false);
          setConnectionState("failed");
        }
      };

      pc.onconnectionstatechange = () => {
        if (!isMountedRef.current) return;
        const nextState = pc.connectionState;
        setConnectionState(nextState);
        if (nextState === "connected") {
          setPeerConnected(true);
          setPeerDisconnected(false);
        } else if (
          nextState === "disconnected" ||
          nextState === "failed" ||
          nextState === "closed"
        ) {
          setPeerConnected(false);
        }
      };

      return pc;
    },
    [closePeerConnection, ensureLocalMedia, sessionId]
  );

  const flushPendingIceCandidates = useCallback(
    async (pc: RTCPeerConnection): Promise<void> => {
      const queued = [...pendingIceCandidatesRef.current];
      pendingIceCandidatesRef.current = [];
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (error) {
          console.error("Failed to add buffered ICE candidate:", error);
        }
      }
    },
    []
  );

  const initiateOffer = useCallback(
    async (activeSocket: TypedClientSocket): Promise<void> => {
      try {
        setHandshakeStage("creating-offer");
        const pc = await createPeerConnection(activeSocket);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const sdpPayload: SessionDescriptionPayload = {
          type: offer.type,
          sdp: offer.sdp,
        };

        activeSocket.emit("webrtc:offer", {
          sessionId,
          sdp: sdpPayload,
        });
        setHandshakeStage("offer-sent");
      } catch (error) {
        console.error("Failed to initiate WebRTC offer:", error);
      }
    },
    [createPeerConnection, sessionId]
  );

  // Acquire local media stream on mount
  useEffect(() => {
    isMountedRef.current = true;
    if (!enabled) {
      return;
    }
    void ensureLocalMedia();

    return () => {
      isMountedRef.current = false;
      cleanup();
    };
  }, [cleanup, enabled, ensureLocalMedia]);

  // Bind Socket.io WebRTC signaling listeners BEFORE emitting webrtc:ready
  useEffect(() => {
    if (!enabled || !socket) {
      return;
    }

    const handlePeerReady = (peer: {
      userId: string;
      role: UserRole;
    }): void => {
      setPeerDisconnected(false);
      // Deterministic Offerer Rule: only Mentor creates and sends webrtc:offer
      if (userRole === "mentor" && peer.role === "student") {
        void initiateOffer(socket);
      }
    };

    const handleOffer = async (payload: {
      sdp: SessionDescriptionPayload;
      senderId: string;
    }): Promise<void> => {
      try {
        setPeerDisconnected(false);
        setHandshakeStage("offer-received");
        const pc = await createPeerConnection(socket);
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushPendingIceCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        const answerPayload: SessionDescriptionPayload = {
          type: answer.type,
          sdp: answer.sdp,
        };

        socket.emit("webrtc:answer", {
          sessionId,
          sdp: answerPayload,
        });
        setHandshakeStage("answer-sent");
      } catch (error) {
        console.error("Failed to handle WebRTC offer:", error);
      }
    };

    const handleAnswer = async (payload: {
      sdp: SessionDescriptionPayload;
      senderId: string;
    }): Promise<void> => {
      const pc = peerConnectionRef.current;
      if (!pc) return;
      try {
        setPeerDisconnected(false);
        setHandshakeStage("answer-received");
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushPendingIceCandidates(pc);
      } catch (error) {
        console.error("Failed to handle WebRTC answer:", error);
      }
    };

    const handleIceCandidate = async (payload: {
      candidate: IceCandidatePayload;
      senderId: string;
    }): Promise<void> => {
      const pc = peerConnectionRef.current;
      const candidateInit: RTCIceCandidateInit = {
        candidate: payload.candidate.candidate,
        sdpMid: payload.candidate.sdpMid ?? undefined,
        sdpMLineIndex: payload.candidate.sdpMLineIndex ?? undefined,
        usernameFragment: payload.candidate.usernameFragment ?? undefined,
      };

      if (!pc || !pc.remoteDescription) {
        pendingIceCandidatesRef.current.push(candidateInit);
        return;
      }

      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch (error) {
        console.error("Failed to add ICE candidate:", error);
      }
    };

    const handlePeerDisconnected = (): void => {
      closePeerConnection(true);
    };

    const handleSessionEnded = (payload: {
      sessionId: string;
      reason?: string;
    }): void => {
      if (payload.sessionId !== sessionId) return;
      cleanup();
      onSessionEndedRef.current?.();
    };

    socket.on("webrtc:ready", handlePeerReady);
    socket.on("webrtc:offer", handleOffer);
    socket.on("webrtc:answer", handleAnswer);
    socket.on("webrtc:ice-candidate", handleIceCandidate);
    socket.on("peer:disconnected", handlePeerDisconnected);
    socket.on("user-left", handlePeerDisconnected);
    socket.on("session:ended", handleSessionEnded);

    return () => {
      socket.off("webrtc:ready", handlePeerReady);
      socket.off("webrtc:offer", handleOffer);
      socket.off("webrtc:answer", handleAnswer);
      socket.off("webrtc:ice-candidate", handleIceCandidate);
      socket.off("peer:disconnected", handlePeerDisconnected);
      socket.off("user-left", handlePeerDisconnected);
      socket.off("session:ended", handleSessionEnded);
    };
  }, [
    cleanup,
    closePeerConnection,
    createPeerConnection,
    enabled,
    flushPendingIceCandidates,
    initiateOffer,
    sessionId,
    socket,
    userRole,
  ]);

  // Announce webrtc:ready AFTER listeners are registered
  useEffect(() => {
    if (!enabled || !socket || !roomJoined || !mediaReady) {
      return;
    }
    socket.emit("webrtc:ready", { sessionId });
  }, [enabled, mediaReady, roomJoined, sessionId, socket]);

  const retryConnection = useCallback(() => {
    if (!socket || !roomJoined) return;
    socket.emit("webrtc:ready", { sessionId });
  }, [roomJoined, sessionId, socket]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    let nextMuted = !isMuted;
    for (const audioTrack of stream.getAudioTracks()) {
      audioTrack.enabled = !audioTrack.enabled;
      nextMuted = !audioTrack.enabled;
    }
    setIsMuted(nextMuted);
  }, [isMuted]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;

    // If camera wasn't acquired earlier (0 video tracks), retry getUserMedia on toggle
    if (!stream || stream.getVideoTracks().length === 0) {
      void (async () => {
        try {
          if (!navigator.mediaDevices?.getUserMedia) return;
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: true,
          });
          const videoTrack = camStream.getVideoTracks()[0];
          if (!videoTrack) {
            stopMediaStream(camStream);
            return;
          }

          if (!localStreamRef.current) {
            localStreamRef.current = camStream;
          } else {
            localStreamRef.current.addTrack(videoTrack);
          }

          const pc = peerConnectionRef.current;
          if (pc) {
            const videoSender = pc
              .getSenders()
              .find(
                (sender) =>
                  sender.track?.kind === "video" ||
                  pc
                    .getTransceivers()
                    .some(
                      (t) =>
                        t.sender === sender && t.receiver.track.kind === "video"
                    )
              );

            if (videoSender) {
              await videoSender.replaceTrack(videoTrack);
              const videoTransceiver = pc
                .getTransceivers()
                .find((t) => t.sender === videoSender);
              if (videoTransceiver && videoTransceiver.direction === "recvonly") {
                videoTransceiver.direction = "sendrecv";
              }
            } else if (localStreamRef.current) {
              pc.addTrack(videoTrack, localStreamRef.current);
            }
          }

          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
          setIsCameraOff(false);
          setMediaError(null);
        } catch (err) {
          setMediaError(formatCameraFallbackReason(err));
        }
      })();
      return;
    }

    let nextCameraOff = !isCameraOff;
    for (const videoTrack of stream.getVideoTracks()) {
      videoTrack.enabled = !videoTrack.enabled;
      nextCameraOff = !videoTrack.enabled;
    }
    setIsCameraOff(nextCameraOff);
  }, [isCameraOff]);

  return {
    localStream,
    remoteStream,
    connectionState,
    handshakeStage,
    peerConnected,
    peerDisconnected,
    isMuted,
    isCameraOff,
    mediaError,
    toggleMute,
    toggleCamera,
    retryConnection,
    cleanup,
  };
}
