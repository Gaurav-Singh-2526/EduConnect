import dotenv from "dotenv";

dotenv.config();

interface EnvConfig {
  readonly port: number;
  readonly clientOrigin: string;
  readonly allowedOrigins: string[];
  readonly supabaseUrl: string;
  readonly supabaseServiceRoleKey: string;
}

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function parsePort(rawPort: string | undefined): number {
  const parsed = Number(rawPort ?? "4000");
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT value: ${rawPort ?? ""}`);
  }
  return parsed;
}

function parseAllowedOrigins(raw: string | undefined): string[] {
  const source = raw?.trim() || "http://localhost:3000";
  const origins = source
    .split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter((item) => item.length > 0);
  return origins.length > 0 ? origins : ["http://localhost:3000"];
}

const allowedOrigins = parseAllowedOrigins(process.env.CLIENT_ORIGIN);

export const env: EnvConfig = {
  port: parsePort(process.env.PORT),
  clientOrigin: allowedOrigins[0] ?? "http://localhost:3000",
  allowedOrigins,
  supabaseUrl: getRequiredEnv("SUPABASE_URL"),
  supabaseServiceRoleKey: getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
};
