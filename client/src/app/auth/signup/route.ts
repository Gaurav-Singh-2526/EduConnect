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

    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: body.email.trim(),
      password: body.password,
      options: {
        data: {
          role: body.role,
          full_name: body.fullName.trim(),
        },
      },
    });

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    return NextResponse.json({
      sessionActive: Boolean(data.session),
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
