import type { User } from "@supabase/supabase-js";
import { supabase } from "../config/supabase.js";
import type { AuthenticatedUser, UserRole } from "../types/models.js";

function parseUserRole(rawRole: unknown): UserRole {
  return rawRole === "mentor" ? "mentor" : "student";
}

function parseFullName(rawName: unknown): string | null {
  if (typeof rawName !== "string") {
    return null;
  }
  const trimmed = rawName.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function getOrCreateProfileForAuthUser(
  authUser: User
): Promise<AuthenticatedUser | null> {
  const { data: existingProfile, error: selectError } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", authUser.id)
    .maybeSingle();

  if (selectError) {
    console.error("Failed to query profiles table:", selectError.message);
    return null;
  }

  if (existingProfile) {
    return {
      id: existingProfile.id,
      email: existingProfile.email,
      full_name: existingProfile.full_name,
      role: existingProfile.role,
    };
  }

  // Fallback if signup happened before on_auth_user_created trigger was installed
  const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const role = parseUserRole(metadata.role);
  const fullName = parseFullName(metadata.full_name);
  const email = authUser.email ?? "";

  if (!email) {
    return null;
  }

  const { data: insertedProfile, error: insertError } = await supabase
    .from("profiles")
    .upsert(
      {
        id: authUser.id,
        email,
        full_name: fullName,
        role,
      },
      { onConflict: "id" }
    )
    .select("id, email, full_name, role")
    .single();

  if (insertError || !insertedProfile) {
    console.error(
      "Failed to auto-create profile:",
      insertError?.message ?? "Unknown error"
    );
    return null;
  }

  return {
    id: insertedProfile.id,
    email: insertedProfile.email,
    full_name: insertedProfile.full_name,
    role: insertedProfile.role,
  };
}
