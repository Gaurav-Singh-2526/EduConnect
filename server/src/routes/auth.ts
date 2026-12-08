import { Router, type Response } from "express";
import {
  verifyAuth,
  type AuthenticatedRequest,
} from "../middleware/verifyAuth.js";

export function createAuthRouter(): Router {
  const router = Router();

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
