import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config();

async function run(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error(
      "Missing DATABASE_URL in server/.env. Paste your Supabase Connection String (Postgres URI) into server/.env as DATABASE_URL=..."
    );
  }

  const sqlClient = postgres(databaseUrl, {
    prepare: false,
    ssl: "require",
  });

  try {
    const docsDir = path.resolve(__dirname, "../../../docs");
    const migrationFiles = [
      "0001_initial_schema.sql",
      "0002_session_workspace_schema.sql",
      "0003_chat_system_messages.sql",
    ];

    for (const fileName of migrationFiles) {
      const filePath = path.join(docsDir, fileName);
      const sqlText = await fs.readFile(filePath, "utf8");
      console.log(`Applying ${fileName}...`);
      await sqlClient.unsafe(sqlText);
      console.log(`Applied ${fileName}.`);
    }

    await sqlClient.unsafe("NOTIFY pgrst, 'reload schema';");
    console.log("Reloaded PostgREST schema cache. Database setup complete!");
  } finally {
    await sqlClient.end();
  }
}

run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Database setup failed:", message);
  process.exit(1);
});
