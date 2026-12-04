import { prisma } from "../../src/config/prisma";
import { resetDb } from "../helpers/db";

// Nenhum teste pode chamar o Resend real.
jest.mock("../../src/lib/mailer", () => ({
  resend: { emails: { send: jest.fn().mockResolvedValue({ data: { id: "mock" }, error: null }) } },
}));

beforeEach(async () => {
  await resetDb();
});

// Desfaz spies de console.error de um teste para não silenciar erros dos seguintes.
afterEach(() => {
  (console.error as unknown as Partial<jest.SpyInstance>).mockRestore?.();
});

afterAll(async () => {
  await prisma.$disconnect();
});
