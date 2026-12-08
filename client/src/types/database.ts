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
