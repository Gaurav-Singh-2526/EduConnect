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
