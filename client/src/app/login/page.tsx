"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function getSafeRedirectPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/dashboard";
  }
  return rawNext;
}

function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = getSafeRedirectPath(searchParams.get("next"));

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Warm up backend API (e.g. Render cold start) while user fills credentials
  useEffect(() => {
    void fetch("/api/sessions/active").catch(() => undefined);
  }, []);

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        setErrorMessage(body?.message ?? "Failed to sign in.");
        setSubmitting(false);
        return;
      }

      // Replace history entry so Back button doesn't revisit /login with stale state
      window.location.replace(nextPath);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to sign in."
      );
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#dfe5ee] px-4 text-slate-900">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="mb-6 inline-block text-base font-semibold tracking-tight text-slate-900"
        >
          EduConnect
        </Link>

        <div className="rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-7 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Log in</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in to open your mentorship dashboard.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-medium text-slate-800"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-medium text-slate-800"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
            </div>

            {errorMessage && (
              <p className="rounded-lg border border-red-300 bg-red-100/80 px-3 py-2 text-xs text-red-900">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-slate-50 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Log in"}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-slate-700">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            prefetch={false}
            className="font-semibold text-blue-700 hover:underline"
          >
            Sign up
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f8f9fb] text-sm text-gray-500">
          Loading...
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
