import http from "node:http";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { Server as SocketIOServer } from "socket.io";
import { env } from "./config/env.js";
import { createAuthRouter } from "./routes/auth.js";
import { createSessionsRouter } from "./routes/sessions.js";
import { socketAuthMiddleware } from "./socket/authMiddleware.js";
import { registerSessionHandlers } from "./socket/sessionHandler.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "./types/models.js";

const app = express();
const httpServer = http.createServer(app);

app.use(
  cors({
    origin: env.allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    service: "educonnect-server",
    timestamp: new Date().toISOString(),
  });
});

export const io = new SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(httpServer, {
  cors: {
    origin: env.allowedOrigins,
    methods: ["GET", "POST", "PATCH"],
    credentials: true,
  },
});

io.use(socketAuthMiddleware);
registerSessionHandlers(io);

app.use("/api/auth", createAuthRouter());
app.use("/api/sessions", createSessionsRouter(io));

httpServer.listen(env.port, () => {
  console.log(`EduConnect server listening on http://localhost:${env.port}`);
});
