import { execSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { databaseName, getTestDatabaseUrl } from "../helpers/testEnv";

export default async function globalSetup(): Promise<void> {
  const url = getTestDatabaseUrl(); // aborta se não terminar em _test
  const dbName = databaseName(url);

  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new PrismaClient({ datasourceUrl: admin.toString() });
  try {
    const rows = await client.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = ${dbName}) AS "exists"`;
    if (!rows[0]?.exists) {
      await client.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`); // dbName validado por regex em assertTestDatabase
    }
  } finally {
    await client.$disconnect();
  }

  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(__dirname, "../.."),
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
