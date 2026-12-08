import dotenv from "dotenv";

dotenv.config();

interface DrizzleKitConfig {
  readonly schema: string;
  readonly out: string;
  readonly dialect: "postgresql";
  readonly dbCredentials: {
    readonly url: string;
  };
}

const config: DrizzleKitConfig = {
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
};

export default config;
