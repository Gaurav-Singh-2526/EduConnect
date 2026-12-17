import crypto from "node:crypto";
import { Router, type Response } from "express";
import { env } from "../config/env.js";
import { supabase } from "../config/supabase.js";
import {
  verifyAuth,
  type AuthenticatedRequest,
} from "../middleware/verifyAuth.js";
import { flushAndClearEditorState } from "../socket/editorHandler.js";
import type { TypedIOServer } from "../socket/sessionHandler.js";
import { clearSessionTimers } from "../socket/sessionTimeout.js";
import type {
  ChatMessageBroadcast,
  MentorshipSession,
  UserRole,
} from "../types/models.js";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_LENGTH = 8;
const MAX_CODE_GENERATION_ATTEMPTS = 5;

function generateInviteCode(): string {
  const bytes = crypto.randomBytes(INVITE_CODE_LENGTH);
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    const byte = bytes[i] ?? 0;
    const index = byte % INVITE_CODE_ALPHABET.length;
    code += INVITE_CODE_ALPHABET.charAt(index);
  }
  return code;
}

function normalizeInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (trimmed.includes("code=")) {
    try {
      const parsed = new URL(trimmed);
      const paramCode = parsed.searchParams.get("code");
      if (paramCode) {
        return paramCode.trim().toUpperCase();
      }
    } catch {
      // Fall back to string parsing if input is not a full URL
    }
  }
  return trimmed.toUpperCase();
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

export function createSessionsRouter(io: TypedIOServer): Router {
  const router = Router();

  router.use(verifyAuth);

  // POST /api/sessions/create — Mentor creates a new session + invite code
  router.post(
    "/create",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      if (user.role !== "mentor") {
        res.status(403).json({
          message: "Only mentors can create mentorship sessions.",
        });
        return;
      }

      let createdSession: MentorshipSession | null = null;
      let lastErrorMessage = "Failed to generate unique invite code.";

      for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
        const inviteCode = generateInviteCode();
        const { data, error } = await supabase
          .from("sessions")
          .insert({
            mentor_id: user.id,
            invite_code: inviteCode,
            status: "scheduled",
          })
          .select("*")
          .single();

        if (!error && data) {
          createdSession = data;
          break;
        }

        lastErrorMessage = error?.message ?? lastErrorMessage;
        // Retry only on unique constraint violation (23505)
        if (error?.code !== "23505") {
          break;
        }
      }

      if (!createdSession) {
        res.status(500).json({ message: lastErrorMessage });
        return;
      }

      const inviteLink = `${env.clientOrigin}/dashboard?code=${createdSession.invite_code}`;

      res.status(201).json({
        session: createdSession,
        inviteLink,
      });
    }
  );

  // POST /api/sessions/join — Student joins via invite_code
  router.post(
    "/join",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      if (user.role !== "student") {
        res.status(403).json({
          message: "Only students can join sessions using an invite code.",
        });
        return;
      }

      const body = req.body as { invite_code?: unknown } | undefined;
      if (!body || typeof body.invite_code !== "string") {
        res.status(400).json({ message: "invite_code is required." });
        return;
      }

      const inviteCode = normalizeInviteCode(body.invite_code);
      if (inviteCode.length === 0 || inviteCode.length > 12) {
        res.status(400).json({ message: "Invalid invite code format." });
        return;
      }

      const { data: session, error: findError } = await supabase
        .from("sessions")
        .select("*")
        .eq("invite_code", inviteCode)
        .maybeSingle();

      if (findError) {
        res.status(500).json({ message: findError.message });
        return;
      }

      if (!session) {
        res.status(404).json({ message: "Session not found for this invite code." });
        return;
      }

      if (session.status === "ended") {
        res.status(400).json({ message: "This session has already ended." });
        return;
      }

      if (session.student_id && session.student_id !== user.id) {
        res.status(409).json({
          message: "Another student has already joined this session.",
        });
        return;
      }

      if (session.student_id === user.id && session.status === "active") {
        res.status(200).json({ session });
        return;
      }

      const { data: updatedSession, error: updateError } = await supabase
        .from("sessions")
        .update({
          student_id: user.id,
          status: "active",
          started_at: session.started_at ?? new Date().toISOString(),
        })
        .eq("id", session.id)
        .select("*")
        .single();

      if (updateError || !updatedSession) {
        res.status(500).json({
          message: updateError?.message ?? "Failed to join session.",
        });
        return;
      }

      res.status(200).json({ session: updatedSession });
    }
  );

  // PATCH /api/sessions/:id/end — Mentor ends their session
  router.patch(
    "/:id/end",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      const sessionId = req.params.id;
      if (typeof sessionId !== "string" || !isValidUuid(sessionId)) {
        res.status(400).json({ message: "Invalid session ID." });
        return;
      }

      const { data: session, error: findError } = await supabase
        .from("sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

      if (findError) {
        res.status(500).json({ message: findError.message });
        return;
      }

      if (!session) {
        res.status(404).json({ message: "Session not found." });
        return;
      }

      if (user.role !== "mentor" || session.mentor_id !== user.id) {
        res.status(403).json({
          message: "Only the assigned mentor can end this session.",
        });
        return;
      }

      if (session.status === "ended") {
        res.status(200).json({ session });
        return;
      }

      const { data: updatedSession, error: updateError } = await supabase
        .from("sessions")
        .update({
          status: "ended",
          ended_at: new Date().toISOString(),
        })
        .eq("id", sessionId)
        .select("*")
        .single();

      if (updateError || !updatedSession) {
        res.status(500).json({
          message: updateError?.message ?? "Failed to end session.",
        });
        return;
      }

      clearSessionTimers(sessionId);
      await flushAndClearEditorState(sessionId);
      io.to(sessionId).emit("session:ended", {
        sessionId,
        reason: "Mentor ended the session",
      });

      res.status(200).json({ session: updatedSession });
    }
  );

  // GET /api/sessions/active — Fetch active/scheduled (and recent past) sessions for user
  router.get(
    "/active",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      const filterColumn = user.role === "mentor" ? "mentor_id" : "student_id";

      const { data: rows, error } = await supabase
        .from("sessions")
        .select("*")
        .eq(filterColumn, user.id)
        .order("created_at", { ascending: false });

      if (error) {
        res.status(500).json({ message: error.message });
        return;
      }

      const allSessions = rows ?? [];
      const activeSessions = allSessions.filter(
        (s) => s.status === "scheduled" || s.status === "active"
      );
      const pastSessions = allSessions.filter((s) => s.status === "ended");

      res.status(200).json({
        profile: user,
        sessions: activeSessions,
        pastSessions,
      });
    }
  );

  // DELETE /api/sessions/ended — Clear all ended sessions for the current user
  router.delete(
    "/ended",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      if (user.role === "mentor") {
        const { error } = await supabase
          .from("sessions")
          .delete()
          .eq("mentor_id", user.id)
          .eq("status", "ended");

        if (error) {
          res.status(500).json({ message: error.message });
          return;
        }
      } else {
        const { error } = await supabase
          .from("sessions")
          .update({ student_id: null })
          .eq("student_id", user.id)
          .eq("status", "ended");

        if (error) {
          res.status(500).json({ message: error.message });
          return;
        }
      }

      res.status(200).json({ ok: true });
    }
  );

  // DELETE /api/sessions/:id — Delete (mentor) or remove (student) a single ended session
  router.delete(
    "/:id",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      const sessionId = req.params.id;
      if (typeof sessionId !== "string" || !isValidUuid(sessionId)) {
        res.status(400).json({ message: "Invalid session ID." });
        return;
      }

      const { data: session, error: findError } = await supabase
        .from("sessions")
        .select("id, mentor_id, student_id, status")
        .eq("id", sessionId)
        .maybeSingle();

      if (findError) {
        res.status(500).json({ message: findError.message });
        return;
      }

      if (!session) {
        res.status(404).json({ message: "Session not found." });
        return;
      }

      const isMentorOwner =
        user.role === "mentor" && session.mentor_id === user.id;
      const isStudentParticipant =
        user.role === "student" && session.student_id === user.id;

      if (!isMentorOwner && !isStudentParticipant) {
        res.status(403).json({
          message: "You are not authorized to remove this session.",
        });
        return;
      }

      if (session.status !== "ended") {
        res.status(400).json({
          message: "Only ended sessions can be deleted.",
        });
        return;
      }

      if (isMentorOwner) {
        const { error: deleteError } = await supabase
          .from("sessions")
          .delete()
          .eq("id", sessionId);

        if (deleteError) {
          res.status(500).json({ message: deleteError.message });
          return;
        }
      } else {
        const { error: unlinkError } = await supabase
          .from("sessions")
          .update({ student_id: null })
          .eq("id", sessionId);

        if (unlinkError) {
          res.status(500).json({ message: unlinkError.message });
          return;
        }
      }

      res.status(200).json({ ok: true, id: sessionId });
    }
  );

  // GET /api/sessions/:id — Fetch single session details + participant check
  router.get(
    "/:id",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      const sessionId = req.params.id;
      if (typeof sessionId !== "string" || !isValidUuid(sessionId)) {
        res.status(400).json({ message: "Invalid session ID." });
        return;
      }

      const { data: session, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

      if (error) {
        res.status(500).json({ message: error.message });
        return;
      }

      if (!session) {
        res.status(404).json({ message: "Session not found." });
        return;
      }

      const isParticipant =
        session.mentor_id === user.id || session.student_id === user.id;

      if (!isParticipant) {
        res.status(403).json({
          message: "You are not assigned to this session.",
        });
        return;
      }

      res.status(200).json({
        profile: user,
        session,
      });
    }
  );

  // GET /api/sessions/:id/messages — Chronological chat history for authorized participants
  router.get(
    "/:id/messages",
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const user = req.user;
      if (!user) {
        res.status(401).json({ message: "Unauthorized." });
        return;
      }

      const sessionId = req.params.id;
      if (typeof sessionId !== "string" || !isValidUuid(sessionId)) {
        res.status(400).json({ message: "Invalid session ID." });
        return;
      }

      const { data: session, error: sessionError } = await supabase
        .from("sessions")
        .select("id, mentor_id, student_id")
        .eq("id", sessionId)
        .maybeSingle();

      if (sessionError) {
        res.status(500).json({ message: sessionError.message });
        return;
      }

      if (!session) {
        res.status(404).json({ message: "Session not found." });
        return;
      }

      const isParticipant =
        session.mentor_id === user.id || session.student_id === user.id;

      if (!isParticipant) {
        res.status(403).json({
          message: "You are not authorized to view messages for this session.",
        });
        return;
      }

      const { data: rows, error: messagesError } = await supabase
        .from("messages")
        .select(
          "id, session_id, sender_id, type, content, created_at, profiles(full_name, email, role)"
        )
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true });

      if (messagesError) {
        res.status(500).json({ message: messagesError.message });
        return;
      }

      type JoinedRow = {
        id: string;
        session_id: string;
        sender_id: string | null;
        type: "user" | "system";
        content: string;
        created_at: string;
        profiles:
          | {
              full_name: string | null;
              email: string;
              role: UserRole;
            }
          | {
              full_name: string | null;
              email: string;
              role: UserRole;
            }[]
          | null;
      };

      const typedRows = (rows ?? []) as unknown as JoinedRow[];
      const history: ChatMessageBroadcast[] = typedRows.map((row) => {
        const profileObj = Array.isArray(row.profiles)
          ? (row.profiles[0] ?? null)
          : row.profiles;

        if (row.type === "system" || !row.sender_id) {
          return {
            id: row.id,
            sessionId: row.session_id,
            senderId: null,
            senderName: "System",
            senderRole: null,
            type: "system",
            content: row.content,
            createdAt: row.created_at,
          };
        }

        return {
          id: row.id,
          sessionId: row.session_id,
          senderId: row.sender_id,
          senderName:
            profileObj?.full_name ?? profileObj?.email ?? "Participant",
          senderRole: profileObj?.role ?? "student",
          type: "user",
          content: row.content,
          createdAt: row.created_at,
        };
      });

      res.status(200).json({ messages: history });
    }
  );

  return router;
}
