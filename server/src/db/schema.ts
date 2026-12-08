import {
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { SessionStatus, SupportedLanguage, UserRole } from "../types/models.js";

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name"),
  role: text("role").$type<UserRole>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  mentorId: uuid("mentor_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").references(() => profiles.id, {
    onDelete: "set null",
  }),
  inviteCode: varchar("invite_code", { length: 12 }).notNull().unique(),
  status: text("status").$type<SessionStatus>().default("scheduled").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type MessageType = "user" | "system";

export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id").references(() => profiles.id, {
    onDelete: "set null",
  }),
  type: text("type").$type<MessageType>().default("user").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const codeSnapshots = pgTable("code_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .unique()
    .references(() => sessions.id, { onDelete: "cascade" }),
  language: varchar("language", { length: 32 })
    .$type<SupportedLanguage>()
    .default("javascript")
    .notNull(),
  codeContent: text("code_content")
    .default("// Start coding together...\n")
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
