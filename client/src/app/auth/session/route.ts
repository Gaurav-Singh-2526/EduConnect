import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(): Promise<NextResponse> {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error || !session) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const socketUrl = (
      process.env.SOCKET_URL?.trim() || "http://localhost:4000"
    ).replace(/\/+$/, "");

    return NextResponse.json({
      accessToken: session.access_token,
      userId: session.user.id,
      socketUrl,
    });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to read session.",
      },
      { status: 500 }
    );
  }
}
