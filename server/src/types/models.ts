export type UserRole = "mentor" | "student";

export type SessionStatus = "scheduled" | "active" | "ended";

export type MessageType = "user" | "system";

export type SupportedLanguage =
  | "javascript"
  | "typescript"
  | "python"
  | "java"
  | "cpp"
  | "html"
  | "css";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  created_at: string;
};

export type ProfileInsert = {
  id: string;
  email: string;
  full_name?: string | null;
  role: UserRole;
  created_at?: string;
};

export type ProfileUpdate = {
  email?: string;
  full_name?: string | null;
};

export type MentorshipSession = {
  id: string;
  mentor_id: string;
  student_id: string | null;
  invite_code: string;
  status: SessionStatus;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
};

export type MentorshipSessionInsert = {
  id?: string;
  mentor_id: string;
  student_id?: string | null;
  invite_code: string;
  status?: SessionStatus;
  started_at?: string | null;
  ended_at?: string | null;
  created_at?: string;
};

export type MentorshipSessionUpdate = {
  student_id?: string | null;
  status?: SessionStatus;
  started_at?: string | null;
  ended_at?: string | null;
};

export type SessionMessage = {
  id: string;
  session_id: string;
  sender_id: string | null;
  type: MessageType;
  content: string;
  created_at: string;
};

export type SessionMessageInsert = {
  id?: string;
  session_id: string;
  sender_id?: string | null;
  type?: MessageType;
  content: string;
  created_at?: string;
};

export type SessionMessageUpdate = {
  content?: string;
};

export type CodeSnapshot = {
  id: string;
  session_id: string;
  language: SupportedLanguage;
  code_content: string;
  updated_at: string;
};

export type CodeSnapshotInsert = {
  id?: string;
  session_id: string;
  language?: SupportedLanguage;
  code_content?: string;
  updated_at?: string;
};

export type CodeSnapshotUpdate = {
  language?: SupportedLanguage;
  code_content?: string;
  updated_at?: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      sessions: {
        Row: MentorshipSession;
        Insert: MentorshipSessionInsert;
        Update: MentorshipSessionUpdate;
        Relationships: [
          {
            foreignKeyName: "sessions_mentor_id_fkey";
            columns: ["mentor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sessions_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: SessionMessage;
        Insert: SessionMessageInsert;
        Update: SessionMessageUpdate;
        Relationships: [
          {
            foreignKeyName: "messages_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      code_snapshots: {
        Row: CodeSnapshot;
        Insert: CodeSnapshotInsert;
        Update: CodeSnapshotUpdate;
        Relationships: [
          {
            foreignKeyName: "code_snapshots_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly full_name: string | null;
  readonly role: UserRole;
}

export interface RoomPeerPayload {
  readonly userId: string;
  readonly role: UserRole;
  readonly fullName: string | null;
}

export interface SessionDescriptionPayload {
  readonly type: "offer" | "answer" | "pranswer" | "rollback";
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

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  user?: AuthenticatedUser;
  activeSessionId?: string;
  mediaReady?: boolean;
}
