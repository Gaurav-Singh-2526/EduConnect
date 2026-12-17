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
  ChevronDown,
  ChevronRight,
  Copy,
  LogOut,
  Plus,
  StopCircle,
  Trash2,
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
  const [slowLoad, setSlowLoad] = useState<boolean>(false);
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
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(
    null
  );
  const [clearingEnded, setClearingEnded] = useState<boolean>(false);
  const [showPastSessions, setShowPastSessions] = useState<boolean>(false);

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
        window.location.assign("/login");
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
    []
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
          window.location.assign("/login");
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
        window.location.assign("/login");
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
        window.location.assign("/login");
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
        window.location.assign("/login");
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

  const handleDeleteEndedSession = async (sessionId: string): Promise<void> => {
    if (!accessToken || deletingSessionId) return;
    setErrorMessage(null);
    setDeletingSessionId(sessionId);

    try {
      const response = await fetch(`/api/sessions/${sessionId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (response.status === 401) {
        await fetch("/auth/logout", { method: "POST" });
        window.location.assign("/login");
        return;
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to delete session.");
      }

      setPastSessions((prev) => prev.filter((item) => item.id !== sessionId));
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to delete session."
      );
    } finally {
      setDeletingSessionId(null);
    }
  };

  const handleClearEndedSessions = async (): Promise<void> => {
    if (!accessToken || clearingEnded || pastSessions.length === 0) return;
    setErrorMessage(null);
    setClearingEnded(true);

    try {
      const response = await fetch("/api/sessions/ended", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (response.status === 401) {
        await fetch("/auth/logout", { method: "POST" });
        window.location.assign("/login");
        return;
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "Failed to clear ended sessions.");
      }

      setPastSessions([]);
      setShowPastSessions(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to clear ended sessions."
      );
    } finally {
      setClearingEnded(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    await fetch("/auth/logout", { method: "POST" });
    window.location.replace("/");
  };

  useEffect(() => {
    if (!loading) {
      setSlowLoad(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowLoad(true), 4000);
    return () => window.clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[#dfe5ee] px-6 text-center text-sm text-slate-700">
        <span>Loading dashboard...</span>
        {slowLoad && (
          <span className="text-xs text-slate-600">
            Waiting for backend server response (cold starts can take up to 40s)...
          </span>
        )}
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#dfe5ee] px-6 text-slate-900">
        <p className="text-sm font-medium text-red-700">
          {errorMessage ?? "Unable to load dashboard."}
        </p>
        <button
          type="button"
          onClick={() => window.location.assign("/login")}
          className="rounded-lg border border-[#b8c4d6] bg-[#f1f4f9] px-4 py-2 text-sm font-medium text-slate-800 hover:bg-[#e5ebf4]"
        >
          Go to Login
        </button>
      </main>
    );
  }

  const currentLiveSession = activeSessions.find((s) => s.status === "active");

  return (
    <div className="min-h-screen bg-[#dfe5ee] text-slate-900">
      {/* Header */}
      <header className="border-b border-[#c6d0df] bg-[#eef2f8]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="text-base font-semibold tracking-tight text-slate-900"
            >
              EduConnect
            </Link>
            <span className="rounded-md border border-[#b8c4d6] bg-[#e2e8f2] px-2 py-0.5 text-xs font-medium capitalize text-slate-800">
              {profile.role}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden text-sm font-medium text-slate-700 sm:inline">
              {profile.full_name ?? profile.email}
            </span>
            <button
              type="button"
              onClick={() => {
                void handleLogout();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-[#e5ebf4]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 py-8">
        {errorMessage && (
          <div className="rounded-lg border border-red-300 bg-red-100/80 px-4 py-3 text-sm font-medium text-red-900">
            {errorMessage}
          </div>
        )}

        {/* Role-Specific Primary Action */}
        {profile.role === "mentor" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-6 shadow-sm">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Mentor Dashboard
                </h2>
                <p className="mt-1 text-sm text-slate-600">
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
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-slate-50 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {creatingSession ? "Creating..." : "Create new session"}
              </button>
            </div>

            {/* Newly Created Invite Card */}
            {newInviteInfo && (
              <div className="rounded-xl border border-blue-300 bg-[#e6eefc] p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-blue-950">
                      Session Invite Ready
                    </h3>
                    <p className="mt-1 text-xs text-blue-900">
                      Share this invite code or link with your student so they
                      can join the session.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewInviteInfo(null)}
                    aria-label="Dismiss invite card"
                    className="text-blue-700 hover:text-blue-950"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-[#f6f8fc] px-3 py-2">
                    <div>
                      <span className="block text-[10px] font-medium uppercase text-slate-600">
                        Invite Code
                      </span>
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {newInviteInfo.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyText("new-code", newInviteInfo.code);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#c6d0df] bg-[#eef2f8] px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-[#e1e8f2]"
                    >
                      {copiedKey === "new-code" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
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

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-[#f6f8fc] px-3 py-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium uppercase text-slate-600">
                        Invite Link
                      </span>
                      <span className="block truncate text-xs text-slate-800">
                        {newInviteInfo.link}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyText("new-link", newInviteInfo.link);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#c6d0df] bg-[#eef2f8] px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-[#e1e8f2]"
                    >
                      {copiedKey === "new-link" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-slate-50 transition hover:bg-blue-800"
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
            <div className="rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Join a Session
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Paste the invite code or link provided by your mentor.
                  </p>
                </div>

                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                    currentLiveSession
                      ? "border-emerald-300 bg-emerald-100/80 text-emerald-900"
                      : "border-[#b8c4d6] bg-[#e5ebf4] text-slate-700"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      currentLiveSession ? "bg-emerald-600" : "bg-slate-500"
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
                  className="flex-1 rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
                />
                <button
                  type="submit"
                  disabled={joiningSession || inviteInput.trim().length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-slate-50 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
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
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Active &amp; Scheduled Sessions ({activeSessions.length})
          </h3>

          {activeSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#b8c4d6] bg-[#eef2f8] p-6 text-center text-sm text-slate-600">
              {profile.role === "mentor"
                ? "No active or scheduled sessions yet. Click Create new session to begin."
                : "You have no active sessions. Join using a mentor invite code above."}
            </div>
          ) : (
            <div className="space-y-3">
              {activeSessions.map((sessionItem) => (
                <div
                  key={sessionItem.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-4 shadow-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {sessionItem.invite_code}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize",
                          sessionItem.status === "active"
                            ? "border-emerald-300 bg-emerald-100/80 text-emerald-900"
                            : "border-amber-300 bg-amber-100/80 text-amber-900"
                        )}
                      >
                        {sessionItem.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-[#e5ebf4]"
                      >
                        {copiedKey === `code-${sessionItem.id}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-slate-50 transition hover:bg-blue-800"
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
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-100/80 px-3 py-1.5 text-xs font-medium text-red-800 transition hover:bg-red-200/80 disabled:opacity-50"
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

        {/* Past / Ended Sessions (collapsed by default with Delete + Clear All) */}
        {pastSessions.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowPastSessions((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 hover:text-slate-950"
              >
                {showPastSessions ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                Ended Sessions ({pastSessions.length})
              </button>

              <button
                type="button"
                disabled={clearingEnded}
                onClick={() => {
                  void handleClearEndedSessions();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#b8c4d6] bg-[#eef2f8] px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-100/80 hover:text-red-800 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearingEnded ? "Clearing..." : "Clear ended"}
              </button>
            </div>

            {showPastSessions && (
              <div className="space-y-2">
                {pastSessions.map((sessionItem) => (
                  <div
                    key={sessionItem.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#c6d0df] bg-[#eef2f8] px-4 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-medium text-slate-800">
                        {sessionItem.invite_code}
                      </span>
                      <span className="rounded-full border border-[#b8c4d6] bg-[#dfe5ee] px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        Ended
                      </span>
                      <span className="text-xs text-slate-600">
                        {formatDate(sessionItem.ended_at)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={deletingSessionId === sessionItem.id}
                      onClick={() => {
                        void handleDeleteEndedSession(sessionItem.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#b8c4d6] bg-[#f6f8fc] px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-100/80 hover:text-red-800 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingSessionId === sessionItem.id
                        ? "Deleting..."
                        : "Delete"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#dfe5ee] text-sm text-slate-700">
          Loading dashboard...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
