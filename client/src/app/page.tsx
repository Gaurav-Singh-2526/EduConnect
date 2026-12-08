import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f8f9fb] text-gray-900">
      {/* Top Bar */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-gray-900"
          >
            EduConnect
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-gray-800"
            >
              Sign up
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-6 py-16 sm:py-24">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 sm:text-5xl sm:leading-[1.12]">
            One-on-one coding mentorship in a single browser tab.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-gray-600 sm:text-lg">
            EduConnect puts a shared Monaco code editor, direct 1-on-1 video and
            audio, and session chat in one private room. No extra meeting links
            or screen-share lag.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              Create an account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
            >
              Log in to dashboard
            </Link>
          </div>
        </div>

        {/* Mentor & Student Breakdown */}
        <div className="mt-16 grid gap-6 sm:grid-cols-2">
          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-base font-semibold text-gray-900">
              For Mentors
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Run structured pair-programming sessions from your dashboard.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-gray-700">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>Generate a private 8-character invite code or link</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  Edit code together across JavaScript, TypeScript, Python,
                  Java, C++, HTML, and CSS
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  Track active and completed sessions and close rooms anytime
                </span>
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-base font-semibold text-gray-900">
              For Students
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Join your mentor&apos;s workspace without installing software.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-gray-700">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>Paste an invite code or link to enter immediately</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Talk over direct peer-to-peer audio and video while coding
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Keep full chat history and code snapshots even if you refresh
                </span>
              </li>
            </ul>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 text-xs text-gray-500">
          <span>EduConnect</span>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-gray-800">
              Log in
            </Link>
            <Link href="/signup" className="hover:text-gray-800">
              Sign up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
