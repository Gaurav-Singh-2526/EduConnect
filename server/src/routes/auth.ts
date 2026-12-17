import { Router, type Request, type Response } from "express";
import { supabase } from "../config/supabase.js";
import {
  verifyAuth,
  type AuthenticatedRequest,
} from "../middleware/verifyAuth.js";
import type { UserRole } from "../types/models.js";
import { getOrCreateProfileForAuthUser } from "../utils/profileSync.js";

function isValidRole(value: unknown): value is UserRole {
  return value === "mentor" || value === "student";
}

export function createAuthRouter(): Router {
  const router = Router();

  // POST /api/auth/signup — Creates user with email_confirm: true (no email verification needed)
  router.post("/signup", async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body as {
        email?: unknown;
        password?: unknown;
        fullName?: unknown;
        role?: unknown;
      } | null;

      if (
        !body ||
        typeof body.email !== "string" ||
        typeof body.password !== "string" ||
        typeof body.fullName !== "string" ||
        !isValidRole(body.role)
      ) {
        res.status(400).json({
          message: "Valid fullName, email, password, and role are required.",
        });
        return;
      }

      const email = body.email.trim();
      const fullName = body.fullName.trim();
      const password = body.password;
      const role = body.role;

      if (!email || !fullName || password.length < 6) {
        res.status(400).json({
          message:
            "Full name, valid email, and a password of at least 6 characters are required.",
        });
        return;
      }

      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          role,
          full_name: fullName,
        },
      });

      if (error || !data.user) {
        const msg = error?.message ?? "Failed to create account.";
        const status = msg.toLowerCase().includes("already") ? 409 : 400;
        res.status(status).json({ message: msg });
        return;
      }

      const profile = await getOrCreateProfileForAuthUser(data.user);
      res.status(201).json({
        user: {
          id: data.user.id,
          email: data.user.email ?? email,
          role: profile?.role ?? role,
          full_name: profile?.full_name ?? fullName,
        },
      });
    } catch (error) {
      res.status(500).json({
        message:
          error instanceof Error ? error.message : "Failed to create account.",
      });
    }
  });

  router.use(verifyAuth);

  // GET /api/auth/profile — Returns (or auto-provisions) the authenticated user's profile
  router.get("/profile", (req: AuthenticatedRequest, res: Response): void => {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized." });
      return;
    }
    res.status(200).json({ profile: req.user });
  });

  return router;
}
