import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

function isValidRole(value: unknown): value is UserRole {
  return value === "mentor" || value === "student";
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      password?: unknown;
      fullName?: unknown;
      role?: unknown;
    } | null;

    if (
      !body ||
      typeof body.email !== "string" ||
      typeof body.password !== "string" ||
      typeof body.fullName !== "string" ||
      !isValidRole(body.role)
    ) {
      return NextResponse.json(
        { message: "Valid fullName, email, password, and role are required." },
        { status: 400 }
      );
    }

    const email = body.email.trim();
    const password = body.password;
    const fullName = body.fullName.trim();
    const role = body.role;

    const apiUrl = (
      process.env.API_URL?.trim() ||
      process.env.SOCKET_URL?.trim() ||
      "http://localhost:4000"
    ).replace(/\/+$/, "");

    // Create & auto-confirm user via backend admin API so no email verification step is required
    const createRes = await fetch(`${apiUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, fullName, role }),
    });

    if (!createRes.ok) {
      const errBody = (await createRes.json().catch(() => null)) as {
        message?: string;
      } | null;
      return NextResponse.json(
        { message: errBody?.message ?? "Failed to create account." },
        { status: createRes.status >= 400 && createRes.status < 500 ? createRes.status : 400 }
      );
    }

    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session) {
      return NextResponse.json(
        { message: error?.message ?? "Account created, please log in." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      sessionActive: true,
    });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to create account.",
      },
      { status: 500 }
    );
  }
}
