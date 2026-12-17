# EduConnect

**1-on-1 Mentor–Student Coding Mentorship Platform (MVP)**

EduConnect is a browser-based 1-on-1 mentorship workspace that brings a synchronized **Monaco code editor**, peer-to-peer **WebRTC video and audio**, and **persistent session chat** into a single private room—with no desktop installs or third-party meeting links required.

---

## Key Capabilities

### Authentication & Access Control
- **Role-Based Accounts (`mentor` | `student`):** Instant account creation with automatic confirmation via `POST /api/auth/signup` (using Supabase Admin API) and automatic profile provisioning via the `on_auth_user_created` PostgreSQL trigger + server-side fallback (`profileSync.ts`).
- **Server-Side Auth & API Proxy:** Supabase credentials, service keys, and backend URLs stay strictly server-side inside Next.js route handlers (`/auth/*`) and rewrites (`/api/*`), with zero `NEXT_PUBLIC_*` secret exposure.
- **Route & Room Guards:** Next.js middleware protects `/dashboard` and `/session/[id]`, and keeps authenticated users out of `/`, `/login`, and `/signup` until they explicitly log out. Express REST endpoints and Socket.io room handlers verify Supabase JWTs and session participant ownership.

### Dashboard & Session Lifecycle
- **Mentor Controls:** Generate private 8-character invite codes and shareable join links, enter or leave active sessions without closing them, end active sessions (`PATCH /api/sessions/:id/end`), and remove or clear ended sessions (`DELETE /api/sessions/:id`, `DELETE /api/sessions/ended`).
- **Student Controls:** Join sessions via invite code or URL (`?code=...`), rejoin active sessions after refreshing, leave without ending the session, and clear ended session history from the dashboard.
- **Automatic Cleanup:** Inactive rooms auto-end after **2 hours**, and rooms where both participants remain disconnected auto-end after **15 minutes**.

### Live Split-Screen Workspace (`/session/[id]`)
- **Shared Code Editor (65% width):** Dynamic `@monaco-editor/react` editor supporting 7 languages (`javascript`, `typescript`, `python`, `java`, `cpp`, `html`, `css`), last-write-wins real-time sync with a 280 ms trailing client throttle, echo-loop prevention (`isRemoteUpdate`), remote cursor line indicators, copy-code button, in-memory server state for fast refresh recovery, and 30-second periodic backups to `code_snapshots`.
- **1-on-1 Video & Audio (Right Top):** Native `RTCPeerConnection` using Google STUN (and optional TURN via env vars), deterministic **Mentor-offerer** handshake to avoid offer glare, incoming ICE candidate buffering, mic/camera toggles, 15-second media acquisition timeout with audio-only fallback, and automatic peer reconnection on refresh.
- **Session Chat (Right Bottom):** Chronological history loaded via REST (`GET /api/sessions/:id/messages`) paired with real-time Socket.io delivery (`chat:send` / `chat:message`) and debounced system presence events (`joined` / `left`) using a 3-second refresh grace timer.

> **Intentionally Out of Scope (MVP):** Group calls, call recording, screen sharing, and in-browser code execution (sandboxing).

---

## Tech Stack

| Layer | Technologies | Responsibilities |
| :--- | :--- | :--- |
| **Frontend (`/client`)** | Next.js 14 (App Router), TypeScript, Tailwind CSS, `@monaco-editor/react`, `socket.io-client`, `@supabase/ssr` | Landing page, auth UI & SSR cookie routes, Mentor/Student dashboard, split-screen workspace, WebRTC hook |
| **Backend (`/server`)** | Node.js, Express 4, Socket.io 4, TypeScript, `@supabase/supabase-js`, Drizzle ORM (`postgres`) | Auth verification, session & message REST APIs, Socket.io room sync, WebRTC signaling relay, lifecycle timers |
| **Database & Auth** | Supabase (PostgreSQL + Auth + Row Level Security) | User JWT issuance/validation and RLS-protected `profiles`, `sessions`, `messages`, and `code_snapshots` tables |

---

## Project Structure

```text
EduConnect/
├── client/                              # Next.js 14 App Router frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── auth/                    # Server-side auth routes (login, signup, logout, session)
│   │   │   ├── dashboard/page.tsx       # Mentor & Student session dashboard
│   │   │   ├── login/page.tsx           # Login page
│   │   │   ├── signup/page.tsx          # Role-aware signup page
│   │   │   ├── session/[id]/page.tsx    # Live 65/35 split-screen mentorship workspace
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx                 # Landing page
│   │   ├── components/
│   │   │   ├── SessionChat.tsx          # Persistent chat + system event pills
│   │   │   ├── SharedCodeEditor.tsx     # Throttled Monaco editor + remote cursor indicator
│   │   │   └── VideoPanel.tsx           # 1-on-1 WebRTC video/audio UI & controls
│   │   ├── hooks/
│   │   │   └── useWebRTC.ts             # RTCPeerConnection, ICE buffering & reconnect logic
│   │   ├── lib/
│   │   │   ├── supabase/server.ts       # Cookie-backed SSR Supabase client
│   │   │   ├── throttle.ts
│   │   │   └── utils.ts
│   │   ├── types/
│   │   │   ├── database.ts              # Strict Supabase row & schema types
│   │   │   └── socket.ts                # Typed Socket.io client/server event contracts
│   │   └── middleware.ts                # Auth & route protection middleware
│   ├── next.config.mjs                  # Server-side /api/* proxy rewrite to Express backend
│   ├── package.json
│   └── tsconfig.json
├── server/                              # Express + Socket.io backend
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts                   # Port, CORS origins & Supabase config validation
│   │   │   └── supabase.ts              # Service-role Supabase client
│   │   ├── db/
│   │   │   ├── index.ts                 # Drizzle + postgres connection
│   │   │   └── schema.ts                # Drizzle schema definitions
│   │   ├── middleware/
│   │   │   └── verifyAuth.ts            # Bearer JWT validation + profile hydration
│   │   ├── routes/
│   │   │   ├── auth.ts                  # /api/auth/signup, /api/auth/profile
│   │   │   └── sessions.ts              # /api/sessions/* REST endpoints
│   │   ├── scripts/
│   │   │   └── setupDb.ts               # Automated SQL migration runner
│   │   ├── socket/
│   │   │   ├── authMiddleware.ts        # Socket.io JWT handshake guard
│   │   │   ├── chatHandler.ts           # chat:send & persisted system messages
│   │   │   ├── editorHandler.ts         # In-memory editor state + 30s DB backups
│   │   │   ├── sessionHandler.ts        # join-session, presence & 3s refresh grace timer
│   │   │   ├── sessionTimeout.ts        # 2h inactivity & 15m empty-room auto-end timers
│   │   │   └── webrtcHandler.ts         # WebRTC SDP & ICE signaling relay
│   │   ├── types/
│   │   │   └── models.ts                # Shared strict backend & Socket.io types
│   │   ├── utils/
│   │   │   └── profileSync.ts           # Fallback profile upsert from auth user metadata
│   │   └── index.ts                     # Express + Socket.io server entrypoint
│   ├── .env.example
│   ├── drizzle.config.ts
│   ├── package.json
│   └── tsconfig.json
|
└── README.md
```

---

## Local Setup

### 1. Prerequisites
- **Node.js** 18+ and **npm**
- A **Supabase** project ([supabase.com](https://supabase.com/))

From **Supabase Project Settings -> API**, collect:
- Project URL (`SUPABASE_URL`)
- Anon Public Key (`SUPABASE_ANON_KEY`)
- Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`)

### 2. Configure Environment Variables

#### Backend (`/server/.env`)
Copy [`server/.env.example`](./server/.env.example) to `server/.env`:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:3000
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
DATABASE_URL=postgresql://postgres.your-project-ref:your-db-password@aws-0-region.pooler.supabase.com:6543/postgres
```

#### Frontend (`/client/.env.local`)
Create `client/.env.local` (or `client/.env`):

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
API_URL=http://localhost:4000
SOCKET_URL=http://localhost:4000

# Optional: recommended for strict corporate firewalls or mobile NATs
# TURN_URL=turn:your-turn-host:3478
# TURN_USERNAME=your-turn-username
# TURN_CREDENTIAL=your-turn-credential
```

### 3. Initialize Database Schema
Choose either option:

**Option A — Run the automated setup script (requires `DATABASE_URL` in `server/.env`):**
```bash
cd server
npm install
```

### 4. Run Locally
Start the backend and frontend in two separate terminals:

```bash
# Terminal 1 — Backend (http://localhost:4000)
cd server
npm install
npm run dev
```

```bash
# Terminal 2 — Frontend (http://localhost:3000)
cd client
npm install
npm run dev
```

Verify the backend health endpoint at `http://localhost:4000/health` and open `http://localhost:3000` in your browser.

---

## API & Real-Time Reference

### Next.js Server Routes (`/client`)
| Method & Path | Description |
| :--- | :--- |
| `POST /auth/signup` | Creates & auto-confirms user via backend `/api/auth/signup`, then signs in and sets SSR cookies |
| `POST /auth/login` | Authenticates via Supabase Auth and writes SSR session cookies |
| `POST /auth/logout` | Signs out and clears auth cookies |
| `GET /auth/session` | Refreshes near-expiry JWTs and returns `accessToken`, `userId`, `socketUrl`, and `iceServers` |

### Express REST API (`/server`)
All `/api/sessions/*` endpoints and `GET /api/auth/profile` require `Authorization: Bearer <supabase-jwt>`.

| Method & Path | Role / Access | Description |
| :--- | :--- | :--- |
| `GET /health` | Public | Server health & uptime check |
| `POST /api/auth/signup` | Public | Creates user with `email_confirm: true` and ensures `profiles` row |
| `GET /api/auth/profile` | Authenticated | Returns current user profile |
| `POST /api/sessions/create` | Mentor | Creates a `scheduled` session with a unique 8-character `invite_code` |
| `POST /api/sessions/join` | Student | Joins a session via `invite_code` and sets status to `active` |
| `GET /api/sessions/active` | Participant | Returns active/scheduled sessions and past ended sessions |
| `GET /api/sessions/:id` | Participant | Fetches single session metadata + participant check |
| `PATCH /api/sessions/:id/end` | Assigned Mentor | Flushes code snapshot, marks session `ended`, and broadcasts `session:ended` |
| `DELETE /api/sessions/:id` | Participant (`ended` only) | Deletes ended session (mentor) or unlinks from list (student) |
| `DELETE /api/sessions/ended` | Authenticated | Clears all ended sessions for the current user |
| `GET /api/sessions/:id/messages` | Participant | Loads chronological chat & system message history |

### Socket.io Events (Room-Scoped to `sessionId`)
Socket connections authenticate on handshake via `socket.handshake.auth.token`.

- **Room Lifecycle:** `join-session`, `session:joined`, `user-joined`, `user-left`, `peer:disconnected`, `session:ended`, `session:error`
- **Code Editor:** `editor:join`, `editor:init`, `editor:code-change`, `editor:code-update`, `editor:language-change`, `editor:language-update`, `editor:cursor-change`, `editor:cursor-update`
- **WebRTC Signaling:** `webrtc:ready`, `webrtc:offer`, `webrtc:answer`, `webrtc:ice-candidate`
- **Live Chat:** `chat:send`, `chat:message`

---

## Scripts

### Backend (`/server`)
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Run Express + Socket.io in watch mode via `tsx` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production server (`node dist/index.js`) |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run db:setup` | Apply SQL schema migrations via `src/scripts/setupDb.ts` |
| `npm run db:push` | Push Drizzle schema via `drizzle-kit push` |

### Frontend (`/client`)
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Run Next.js development server |
| `npm run build` | Create production build (`next build`) |
| `npm start` | Serve production build (`next start`) |
| `npm run lint` | Run Next.js ESLint checks |
| `npm run typecheck` | Run `tsc --noEmit --incremental false` |

---


## Additional Documentation
# EduConnect — System Architecture & Data Model

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK
        text email
        jsonb raw_user_meta_data
        timestamptz created_at
    }

    PROFILES {
        uuid id PK, FK "references auth.users(id) on delete cascade"
        text email UK "not null"
        text full_name
        text role "check: 'mentor' | 'student', not null"
        timestamptz created_at "default now()"
    }

    SESSIONS {
        uuid id PK "default gen_random_uuid()"
        uuid mentor_id FK "references profiles(id), not null"
        uuid student_id FK "references profiles(id), nullable"
        varchar(12) invite_code UK "not null"
        text status "check: 'scheduled' | 'active' | 'ended', default 'scheduled'"
        timestamptz started_at "nullable"
        timestamptz ended_at "nullable"
        timestamptz created_at "default now()"
    }

    AUTH_USERS ||--|| PROFILES : "on_auth_user_created trigger"
    PROFILES ||--o{ SESSIONS : "mentors (mentor_id)"
    PROFILES ||--o{ SESSIONS : "joins (student_id)"
```

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
    subgraph Browser["Client Browser (Mentor / Student)"]
        NextUI["Next.js App Router UI\n(Tailwind + shadcn/ui)"]
        Monaco["Monaco Editor\n(dynamic import, ssr: false)"]
        WebRTC["WebRTC PeerConnection\n(1-on-1 Audio / Video)"]
        SocketClient["Socket.io Client"]
        NextUI --- Monaco
        NextUI --- WebRTC
        NextUI --- SocketClient
    end

    subgraph NextServer["/client — Next.js Server"]
        AppRouter["App Router Pages\n(/login, /signup, /dashboard, /session/[id])"]
        NextMiddleware["Next.js Edge Middleware\n(Route Protection)"]
        AppRouter --- NextMiddleware
    end

    subgraph ExpressServer["/server — Node.js + Express + Socket.io"]
        RestAPI["Express REST API\n(/api/sessions/*)"]
        AuthMiddleware["verifyAuth Middleware\n(Supabase JWT + Role Check)"]
        SocketServer["Socket.io Server\n(JWT Handshake + Room Sync + WebRTC Signaling)"]
        RestAPI --> AuthMiddleware
    end

    subgraph Supabase["Supabase Platform"]
        SupaAuth["Supabase Auth\n(JWT Issue & Verification)"]
        SupaDB["PostgreSQL + RLS\n(profiles, sessions)"]
        Trigger["on_auth_user_created\nTrigger Function"]
        SupaAuth -->|Trigger on signup| Trigger
        Trigger -->|Inserts profile| SupaDB
    end

    NextUI -->|SSR / Hydration| AppRouter
    NextUI -->|REST + Bearer JWT| RestAPI
    SocketClient <-->|WSS / JWT Handshake| SocketServer
    WebRTC <-.->|P2P Media Stream\nSignaled via Socket.io| WebRTC

    NextMiddleware -->|Verify Session| SupaAuth
    NextUI -->|Auth SDK| SupaAuth
    AuthMiddleware -->|getUser(token) + profile query| SupaAuth
    AuthMiddleware -->|Read/Write| SupaDB
    RestAPI -->|Session CRUD| SupaDB
    SocketServer -->|Verify Handshake JWT| SupaAuth
```

---

## 3. MVP Real-Time & Auth Flow Summary
1. **Signup & Profile Creation:** Client signs up via Supabase Auth passing `{ data: { role, full_name } }`. The PostgreSQL `on_auth_user_created` trigger inserts the matching row into `public.profiles`.
2. **Route & API Protection:** Next.js middleware guards `/dashboard` and `/session/[id]`. Express REST routes validate the `Authorization: Bearer <jwt>` header via `supabase.auth.getUser(token)` and attach the user's `role`.
3. **Socket.io & WebRTC Signaling:** Socket connections present the Supabase JWT in `socket.handshake.auth.token`. Once verified, peers join their `session.id` room for chat, Monaco code synchronization, and WebRTC SDP/ICE signaling.
