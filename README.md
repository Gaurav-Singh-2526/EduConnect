# EduConnect — 1-on-1 Mentor–Student Mentorship Platform (MVP)

A focused 1-on-1 mentorship workspace featuring real-time WebRTC video, live messaging, and collaborative code editing.

## Tech Stack
- **Frontend (`/client`):** Next.js (App Router, TypeScript), Tailwind CSS, shadcn/ui, Monaco Editor (`next/dynamic` with `ssr: false`), Socket.io Client
- **Backend (`/server`):** Node.js, Express.js (TypeScript), Socket.io, Supabase JS client (`@supabase/supabase-js`)
- **Database & Auth:** PostgreSQL via Supabase (Supabase Auth + Postgres + Row Level Security)

## Folder Structure
```text
EduConnect/
├── client/                         # Next.js App Router frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── lib/
│   │   │   └── utils.ts
│   │   └── types/
│   │       └── database.ts         # Strict Supabase Database types
│   ├── .env.example
│   ├── components.json
│   ├── next.config.mjs
│   ├── package.json
│   ├── postcss.config.mjs
│   ├── tailwind.config.ts
│   └── tsconfig.json
├── server/                         # Express + Socket.io backend
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts
│   │   │   └── supabase.ts         # Typed Supabase client
│   │   ├── types/
│   │   │   └── models.ts           # Strict DB & Socket.io event types
│   │   └── index.ts                # Express + Socket.io entrypoint
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── docs/
│   ├── 0001_initial_schema.sql     # profiles, sessions, RLS & signup trigger
│   └── architecture.md             # Mermaid.js ER & System Architecture diagrams
├── .gitignore
└── README.md
```

## Setup Instructions

### 1. Supabase Database Setup
1. Create a new project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard and run [`docs/0001_initial_schema.sql`](./docs/0001_initial_schema.sql).
3. Collect your **Project URL**, **Anon Public Key**, and **Service Role Key** from **Project Settings -> API**.

### 2. Configure Environment Variables
Copy `.env.example` in each package:

- **Client (`/client/.env.local`):**
  ```env
  NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
  NEXT_PUBLIC_API_URL=http://localhost:4000
  NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
  ```
- **Server (`/server/.env`):**
  ```env
  PORT=4000
  CLIENT_ORIGIN=http://localhost:3000
  SUPABASE_URL=https://your-project-ref.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
  ```

### 3. Install Dependencies & Run Locally
In two separate terminals:

```bash
# Terminal 1: Backend
cd server
npm install
npm run dev
```

```bash
# Terminal 2: Frontend
cd client
npm install
npm run dev
```

- Frontend runs on `http://localhost:3000`
- Backend health check runs on `http://localhost:4000/health`

## Documentation
- See [`docs/architecture.md`](./docs/architecture.md) for the Mermaid.js ER Diagram and System Architecture Diagram.
