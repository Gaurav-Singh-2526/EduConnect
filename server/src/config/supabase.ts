import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/models.js";
import { env } from "./env.js";

export type TypedSupabaseClient = SupabaseClient<Database>;

export const supabase: TypedSupabaseClient = createClient<Database>(
  env.supabaseUrl,
  env.supabaseServiceRoleKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);
