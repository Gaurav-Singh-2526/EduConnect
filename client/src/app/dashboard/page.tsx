"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  Copy,
  LogOut,
  Plus,
  StopCircle,
  X,
} from "lucide-react";
import type { MentorshipSession, Profile, UserRole } from "@/types/database";
import { cn } from "@/lib/utils";

interface ActiveSessionsResponse {
  readonly profile?: {
    readonly id: string;
    readonly email: string;
    readonly full_name: string | null;
    readonly role: UserRole;
  };
  readonly sessions: MentorshipSession[];
  readonly pastSessions: MentorshipSession[];
}

interface CreateSessionResponse {
  readonly session: MentorshipSession;
  readonly inviteLink: string;
}

interface JoinSessionResponse {
  readonly session: MentorshipSession;
}

function formatDate(isoDate: string | null): string {
  if (!isoDate) return "—";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialInviteCode = searchParams.get("code") ?? "";

  const [profile, setProfile] = useState<Profile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [activeSessions, setActiveSessions] = useState<MentorshipSession[]>([]);
  const [pastSessions, setPastSessions] = useState<MentorshipSession[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Mentor states
  const [creatingSession, setCreatingSession] = useState<boolean>(false);
  const [newInviteInfo, setNewInviteInfo] = useState<{
    code: string;
    link: string;
    sessionId: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [endingSessionId, setEndingSessionId] = useState<string | null>(null);

  // Student states
  const [inviteInput, setInviteInput] = useState<string>(initialInviteCode);
  const [joiningSession, setJoiningSession] = useState<boolean>(false);

  const fetchSessions = useCallback(
    async (token: string): Promise<ActiveSessionsResponse> => {
      const response = await fetch("/api/sessions/active", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        await fetch("/auth/logout", { method: "POST" });
        router.replace("/login");
        throw new Error("Session expired. Redirecting to login...");
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to load sessions.");
      }

      const data = (await response.json()) as ActiveSessionsResponse;
      setActiveSessions(data.sessions);
      setPastSessions(data.pastSessions);
      return data;
    },
    [router]
  );

  useEffect(() => {
    let cancelled = false;

    const loadDashboard = async (): Promise<void> => {
      setLoading(true);
      setErrorMessage(null);

      try {
        const sessionRes = await fetch("/auth/session");
        if (cancelled) return;

        if (!sessionRes.ok) {
          router.replace("/login");
          return;
        }

        const authData = (await sessionRes.json()) as {
          accessToken: string;
        };

        setAccessToken(authData.accessToken);

        const data = await fetchSessions(authData.accessToken);
        if (cancelled) return;

        if (data.profile) {
          setProfile({
            ...data.profile,
            created_at: new Date().toISOString(),
          });
        } else {
          setErrorMessage("Unable to load user profile.");
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Failed to load dashboard."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [fetchSessions, router]);

  const handleCopyText = async (key: string, value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCreateSession = async (): Promise<void> => {
    if (!accessToken || creatingSession) return;
    setErrorMessage(null);
    setCreatingSession(true);

    try {
      const response = await fetch("/api/sessions/create", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });

      if (response.status === 401) {
        await fetch("/auth/logout", { method: "POST" });
        router.replace("/login");
        throw new Error("Session expired. Redirecting to login...");
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to create session.");
      }

      const data = (await response.json()) as CreateSessionResponse;
      setNewInviteInfo({
        code: data.session.invite_code,
        link: data.inviteLink,
        sessionId: data.session.id,
      });
      await fetchSessions(accessToken);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to create session."
      );
    } finally {
      setCreatingSession(false);
    }
  };

  const handleEndSession = async (sessionId: string): Promise<void> => {
    if (!accessToken || endingSessionId) return;
    setErrorMessage(null);
    setEndingSessionId(sessionId);

    try {
      const response = await fetch(`/api/sessions/${sessionId}/end`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });

      if (response.status === 401) {
        await fetch("/auth/logout", { method: "POST" });
        router.replace("/login");
        throw new Error("Session expired. Redirecting to login...");
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to end session.");
      }

      if (newInviteInfo?.sessionId === sessionId) {
        setNewInviteInfo(null);
      }
      await fetchSessions(accessToken);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to end session."
      );
    } finally {
      setEndingSessionId(null);
    }
  };

  const handleJoinSession = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    if (!accessToken || joiningSession) return;

    const trimmed = inviteInput.trim();
    if (!trimmed) return;

    setErrorMessage(null);
    setJoiningSession(true);

    try {
      const response = await fetch("/api/sessions/join", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ invite_code: trimmed }),
      });

      if (response.status === 401) {
        await fetch("/auth/logout", { method: "POST" });
        router.replace("/login");
        throw new Error("Session expired. Redirecting to login...");
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to join session.");
      }

      const data = (await response.json()) as JoinSessionResponse;
      router.push(`/session/${data.session.id}`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to join session."
      );
      setJoiningSession(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    await fetch("/auth/logout", { method: "POST" });
    router.replace("/");
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8f9fb] text-sm text-gray-500">
        Loading dashboard...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f8f9fb] px-6 text-gray-900">
        <p className="text-sm text-red-600">
          {errorMessage ?? "Unable to load dashboard."}
        </p>
        <button
          type="button"
          onClick={() => router.replace("/login")}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Go to Login
        </button>
      </main>
    );
  }

  const currentLiveSession = activeSessions.find((s) => s.status === "active");

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-gray-900">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-base font-semibold tracking-tight text-gray-900"
            >
              EduConnect
            </Link>
            <span className="rounded-md border border-gray-200 bg-gray-100 px-2 py-0.5 text-xs font-medium capitalize text-gray-700">
              {profile.role}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-gray-600 sm:inline">
              {profile.full_name ?? profile.email}
            </span>
            <button
              type="button"
              onClick={() => {
                void handleLogout();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 py-8">
        {errorMessage && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </div>
        )}

        {/* Role-Specific Primary Action */}
        {profile.role === "mentor" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Mentor Dashboard
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Create a 1-on-1 mentorship session and share the invite link
                  with your student.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingSession}
                onClick={() => {
                  void handleCreateSession();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {creatingSession ? "Creating..." : "Create new session"}
              </button>
            </div>

            {/* Newly Created Invite Card */}
            {newInviteInfo && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-blue-900">
                      Session Invite Ready
                    </h3>
                    <p className="mt-1 text-xs text-blue-700">
                      Share this invite code or link with your student so they
                      can join the session.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewInviteInfo(null)}
                    aria-label="Dismiss invite card"
                    className="text-blue-600 hover:text-blue-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-white px-3 py-2">
                    <div>
                      <span className="block text-[10px] uppercase text-gray-500">
                        Invite Code
                      </span>
                      <span className="font-mono text-sm font-semibold text-gray-900">
                        {newInviteInfo.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyText("new-code", newInviteInfo.code);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                    >
                      {copiedKey === "new-code" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase text-gray-500">
                        Invite Link
                      </span>
                      <span className="block truncate text-xs text-gray-700">
                        {newInviteInfo.link}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyText("new-link", newInviteInfo.link);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                    >
                      {copiedKey === "new-link" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <Link
                    href={`/session/${newInviteInfo.sessionId}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
                  >
                    Enter workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Join a Session
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Paste the invite code or link provided by your mentor.
                  </p>
                </div>

                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                    currentLiveSession
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-gray-200 bg-gray-100 text-gray-600"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      currentLiveSession ? "bg-emerald-500" : "bg-gray-400"
                    )}
                  />
                  {currentLiveSession
                    ? "Active Session Available"
                    : "No Active Session"}
                </span>
              </div>

              <form
                onSubmit={handleJoinSession}
                className="mt-5 flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type="text"
                  required
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="Enter invite code (e.g. A7K9P2QX) or paste invite link"
                  className="flex-1 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={joiningSession || inviteInput.trim().length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {joiningSession ? "Joining..." : "Join session"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Active & Scheduled Sessions */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Active &amp; Scheduled Sessions ({activeSessions.length})
          </h3>

          {activeSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">
              {profile.role === "mentor"
                ? "No active or scheduled sessions yet. Click Create new session to begin."
                : "You have no active sessions. Join using a mentor invite code above."}
            </div>
          ) : (
            <div className="space-y-3">
              {activeSessions.map((sessionItem) => (
                <div
                  key={sessionItem.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-gray-900">
                        {sessionItem.invite_code}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize",
                          sessionItem.status === "active"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                        )}
                      >
                        {sessionItem.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500">
                      Created {formatDate(sessionItem.created_at)}
                      {sessionItem.started_at
                        ? ` • Started ${formatDate(sessionItem.started_at)}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {profile.role === "mentor" && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyText(
                            `code-${sessionItem.id}`,
                            sessionItem.invite_code
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        {copiedKey === `code-${sessionItem.id}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Code
                          </>
                        )}
                      </button>
                    )}

                    <Link
                      href={`/session/${sessionItem.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700"
                    >
                      Enter Workspace
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    {profile.role === "mentor" && (
                      <button
                        type="button"
                        disabled={endingSessionId === sessionItem.id}
                        onClick={() => {
                          void handleEndSession(sessionItem.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        <StopCircle className="h-3.5 w-3.5" />
                        {endingSessionId === sessionItem.id
                          ? "Ending..."
                          : "End Session"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Past Sessions */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Past Sessions ({pastSessions.length})
          </h3>

          {pastSessions.length === 0 ? (
            <p className="text-sm text-gray-500">No completed sessions yet.</p>
          ) : (
            <div className="space-y-2">
              {pastSessions.map((sessionItem) => (
                <div
                  key={sessionItem.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-gray-700">
                      {sessionItem.invite_code}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">
                      Ended
                    </span>
                  </div>
                  <span className="text-xs text-gray-500">
                    Ended {formatDate(sessionItem.ended_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f8f9fb] text-sm text-gray-500">
          Loading dashboard...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
