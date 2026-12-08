import type { Socket } from "socket.io-client";
import type { MessageType, SupportedLanguage, UserRole } from "./database";

export interface RoomPeerPayload {
  readonly userId: string;
  readonly role: UserRole;
  readonly fullName: string | null;
}

export interface SessionDescriptionPayload {
  readonly type: RTCSdpType;
  readonly sdp?: string;
}

export interface IceCandidatePayload {
  readonly candidate?: string;
  readonly sdpMid?: string | null;
  readonly sdpMLineIndex?: number | null;
  readonly usernameFragment?: string | null;
}

export interface ChatMessageBroadcast {
  readonly id: string;
  readonly sessionId: string;
  readonly senderId: string | null;
  readonly senderName: string;
  readonly senderRole: UserRole | null;
  readonly type: MessageType;
  readonly content: string;
  readonly createdAt: string;
}

export interface EditorInitPayload {
  readonly code: string;
  readonly language: SupportedLanguage;
}

export interface EditorCodeUpdatePayload {
  readonly code: string;
  readonly senderId: string;
  readonly timestamp: number;
}

export interface EditorLanguageUpdatePayload {
  readonly language: SupportedLanguage;
  readonly senderId: string;
}

export interface EditorCursorUpdatePayload {
  readonly lineNumber: number;
  readonly column: number;
  readonly senderId: string;
}

export interface ClientToServerEvents {
  "join-session": (payload: { sessionId: string }) => void;
  "webrtc:ready": (payload: { sessionId: string }) => void;
  "webrtc:offer": (payload: {
    sessionId: string;
    sdp: SessionDescriptionPayload;
  }) => void;
  "webrtc:answer": (payload: {
    sessionId: string;
    sdp: SessionDescriptionPayload;
  }) => void;
  "webrtc:ice-candidate": (payload: {
    sessionId: string;
    candidate: IceCandidatePayload;
  }) => void;
  "editor:join": (payload: { sessionId: string }) => void;
  "editor:code-change": (payload: {
    sessionId: string;
    code: string;
    timestamp: number;
  }) => void;
  "editor:language-change": (payload: {
    sessionId: string;
    language: SupportedLanguage;
  }) => void;
  "editor:cursor-change": (payload: {
    sessionId: string;
    lineNumber: number;
    column: number;
  }) => void;
  "chat:send": (payload: { sessionId: string; content: string }) => void;
}

export interface ServerToClientEvents {
  "session:joined": (payload: {
    sessionId: string;
    peers: readonly RoomPeerPayload[];
  }) => void;
  "session:error": (payload: { message: string }) => void;
  "session:ended": (payload: { sessionId: string; reason?: string }) => void;
  "user-joined": (payload: RoomPeerPayload) => void;
  "user-left": (payload: { userId: string; role: UserRole }) => void;
  "peer:disconnected": (payload: { userId: string; role: UserRole }) => void;
  "webrtc:ready": (payload: { userId: string; role: UserRole }) => void;
  "webrtc:offer": (payload: {
    sdp: SessionDescriptionPayload;
    senderId: string;
  }) => void;
  "webrtc:answer": (payload: {
    sdp: SessionDescriptionPayload;
    senderId: string;
  }) => void;
  "webrtc:ice-candidate": (payload: {
    candidate: IceCandidatePayload;
    senderId: string;
  }) => void;
  "editor:init": (payload: EditorInitPayload) => void;
  "editor:code-update": (payload: EditorCodeUpdatePayload) => void;
  "editor:language-update": (payload: EditorLanguageUpdatePayload) => void;
  "editor:cursor-update": (payload: EditorCursorUpdatePayload) => void;
  "chat:message": (payload: ChatMessageBroadcast) => void;
}

export type TypedClientSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;
