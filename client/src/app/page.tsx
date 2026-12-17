import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#dfe5ee] text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-[#c6d0df] bg-[#eef2f8]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            EduConnect
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              href="/login"
              prefetch={false}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-[#dfe6f0] hover:text-slate-950"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              prefetch={false}
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-slate-50 transition hover:bg-slate-800"
            >
              Sign up
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-6 py-16 sm:py-24">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.12]">
            One-on-one coding mentorship in a single browser tab.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-700 sm:text-lg">
            EduConnect puts a shared Monaco code editor, direct 1-on-1 video and
            audio, and session chat in one private room. No extra meeting links
            or screen-share lag.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              prefetch={false}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-slate-50 transition hover:bg-blue-800"
            >
              Create an account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              prefetch={false}
              className="rounded-lg border border-[#b8c4d6] bg-[#f1f4f9] px-5 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-[#e5ebf4]"
            >
              Log in to dashboard
            </Link>
          </div>
        </div>

        {/* Mentor & Student Breakdown */}
        <div className="mt-16 grid gap-6 sm:grid-cols-2">
          <section className="rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              For Mentors
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Run structured pair-programming sessions from your dashboard.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-slate-800">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <span>Generate a private 8-character invite code or link</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <span>
                  Edit code together across JavaScript, TypeScript, Python,
                  Java, C++, HTML, and CSS
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <span>
                  Track active and completed sessions and close rooms anytime
                </span>
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-[#c6d0df] bg-[#f1f4f9] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              For Students
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Join your mentor&apos;s workspace without installing software.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-slate-800">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>Paste an invite code or link to enter immediately</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Talk over direct peer-to-peer audio and video while coding
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Keep full chat history and code snapshots even if you refresh
                </span>
              </li>
            </ul>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#c6d0df] bg-[#eef2f8]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 text-xs text-slate-600">
          <span>EduConnect</span>
          <div className="flex items-center gap-4">
            <Link href="/login" prefetch={false} className="hover:text-slate-900">
              Log in
            </Link>
            <Link href="/signup" prefetch={false} className="hover:text-slate-900">
              Sign up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
