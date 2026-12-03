export const DEFAULT_TEST_DATABASE_URL =
  "postgresql://postgres:postgres@localhost:55432/labex_test?schema=public";

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}

/** Trava de segurança: nunca opera em banco cujo nome não termine em _test. */
export function assertTestDatabase(url: string): void {
  let name = "";
  try {
    name = databaseName(url);
  } catch {
    throw new Error("URL de banco de teste inválida.");
  }
  if (!/^[A-Za-z0-9_]+_test$/.test(name)) {
    throw new Error(
      `Abortado: o banco "${name}" não termina em "_test". Os testes só rodam em bancos de teste.`,
    );
  }
}

export function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
  assertTestDatabase(url);
  return url;
}
