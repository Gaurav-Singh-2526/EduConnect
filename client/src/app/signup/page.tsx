"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { UserRole } from "@/types/database";
import { cn } from "@/lib/utils";

export default function SignupPage() {
  const [fullName, setFullName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [role, setRole] = useState<UserRole>("student");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null
  );

  // Warm up backend API (e.g. Render cold start) while user fills signup form
  useEffect(() => {
    void fetch("/api/sessions/active").catch(() => undefined);
  }, []);

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    setErrorMessage(null);
    setConfirmationMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          role,
          fullName: fullName.trim(),
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        message?: string;
        sessionActive?: boolean;
      } | null;

      if (!response.ok) {
        setErrorMessage(body?.message ?? "Failed to create account.");
        setSubmitting(false);
        return;
      }

      if (body?.sessionActive) {
        window.location.replace("/dashboard");
        return;
      }

      setConfirmationMessage(
        "Account created! Check your email to confirm your address, then log in."
      );
      setSubmitting(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to create account."
      );
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#dfe5ee] px-4 py-8 text-slate-900">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="mb-6 inline-block text-base font-semibold tracking-tight text-slate-900"
        >
          EduConnect
        </Link>

        <div className="rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-7 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">
            Create an account
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Choose your role to get started.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Role Selector */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-800">
                I am signing up as
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole("student")}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm font-medium transition",
                    role === "student"
                      ? "border-blue-700 bg-blue-100/80 text-blue-900"
                      : "border-[#b8c4d6] bg-[#f7f9fc] text-slate-700 hover:bg-[#e8edf5]"
                  )}
                >
                  Student
                </button>

                <button
                  type="button"
                  onClick={() => setRole("mentor")}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm font-medium transition",
                    role === "mentor"
                      ? "border-blue-700 bg-blue-100/80 text-blue-900"
                      : "border-[#b8c4d6] bg-[#f7f9fc] text-slate-700 hover:bg-[#e8edf5]"
                  )}
                >
                  Mentor
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="fullName"
                className="mb-1.5 block text-xs font-medium text-slate-800"
              >
                Full name
              </label>
              <input
                id="fullName"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ada Lovelace"
                className="w-full rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
            </div>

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
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-[#b8c4d6] bg-[#f7f9fc] px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
            </div>

            {errorMessage && (
              <p className="rounded-lg border border-red-300 bg-red-100/80 px-3 py-2 text-xs text-red-900">
                {errorMessage}
              </p>
            )}

            {confirmationMessage && (
              <p className="rounded-lg border border-emerald-300 bg-emerald-100/80 px-3 py-2 text-xs text-emerald-900">
                {confirmationMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-slate-50 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Creating account..." : "Create account"}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-slate-700">
          Already have an account?{" "}
          <Link
            href="/login"
            prefetch={false}
            className="font-semibold text-blue-700 hover:underline"
          >
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
