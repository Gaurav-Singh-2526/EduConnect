import type { NextFunction, Request, Response } from "express";
import { supabase } from "../config/supabase.js";
import type { AuthenticatedUser } from "../types/models.js";
import { getOrCreateProfileForAuthUser } from "../utils/profileSync.js";

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

export async function verifyAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ message: "Missing or invalid Bearer token." });
      return;
    }

    const { data: authData, error: authError } = await supabase.auth.getUser(
      token
    );

    if (authError || !authData.user) {
      console.warn("verifyAuth token rejected:", authError?.message ?? "no user");
      res
        .status(401)
        .json({ message: "Invalid or expired authentication token." });
      return;
    }

    const profile = await getOrCreateProfileForAuthUser(authData.user);
    if (!profile) {
      res.status(500).json({
        message:
          "Unable to load user profile. Ensure the Supabase profiles table exists.",
      });
      return;
    }

    req.user = profile;
    next();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Authentication verification failed.";
    res.status(500).json({ message });
  }
}
