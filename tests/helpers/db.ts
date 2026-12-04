import { prisma } from "../../src/config/prisma";
import { cache } from "../../src/config/cache";
import { assertTestDatabase } from "./testEnv";

export async function resetDb(): Promise<void> {
  assertTestDatabase(process.env.DATABASE_URL ?? "");
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length > 0) {
    const list = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
  cache.flushAll();
}
