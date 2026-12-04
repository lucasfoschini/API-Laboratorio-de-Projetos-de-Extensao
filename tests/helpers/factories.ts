import bcrypt from "bcrypt";
import { ProjectStatus, Role, User } from "@prisma/client";
import { prisma } from "../../src/config/prisma";
import { signAccessToken } from "../../src/utils/jwt";

export const DEFAULT_PASSWORD = "Senha1234";
const DEFAULT_HASH = bcrypt.hashSync(DEFAULT_PASSWORD, 4);
let seq = 0;
const next = () => ++seq;

export interface TestUser {
  user: User;
  token: string;
  bearer: string;
}

export async function createUser(
  o: { role?: Role; email?: string; name?: string; password?: string } = {},
): Promise<TestUser> {
  const i = next();
  const user = await prisma.user.create({
    data: {
      name: o.name ?? `Usuario ${i}`,
      email: o.email ?? `user${i}@example.test`,
      password: o.password ? bcrypt.hashSync(o.password, 4) : DEFAULT_HASH,
      role: o.role ?? "ALUNO",
    },
  });
  const token = signAccessToken({ sub: user.id, role: user.role, email: user.email, name: user.name });
  return { user, token, bearer: `Bearer ${token}` };
}

export async function createProject(o: {
  owner: User;
  members?: User[];
  vacancies?: number;
  status?: ProjectStatus;
  applicationDeadline?: Date;
}) {
  const i = next();
  const connect = [o.owner, ...(o.members ?? [])].map((u) => ({ id: u.id }));
  return prisma.project.create({
    data: {
      title: `Projeto ${i} de teste`,
      description: "Descricao longa o bastante para validar",
      area: "CONTROLE_SISTEMAS",
      category: "OUTRO",
      vacancies: o.vacancies ?? 5,
      status: o.status ?? "ABERTO",
      tempo: "6 meses",
      escopo: "Escopo do projeto",
      applicationDeadline: o.applicationDeadline ?? null,
      ownerId: o.owner.id,
      members: { connect },
    },
  });
}

export async function createPublication(o: {
  projectId: string;
  author: User;
  approved?: boolean;
  revisionRequested?: boolean;
}) {
  const i = next();
  return prisma.publication.create({
    data: {
      title: `Publicacao ${i}`,
      abstract: "Resumo suficientemente longo da publicacao",
      type: "ARTICLE",
      year: 2024,
      approved: o.approved ?? false,
      revisionRequested: o.revisionRequested ?? false,
      projectId: o.projectId,
      userId: o.author.id,
      authors: { connect: [{ id: o.author.id }] },
    },
  });
}

export const publicationBody = (projectId: string) => ({
  title: "Titulo valido",
  abstract: "Resumo suficientemente longo",
  type: "ARTICLE",
  year: 2024,
  projectId,
});

export const projectBody = () => ({
  title: "Projeto novo valido",
  description: "Descricao com mais de vinte caracteres",
  area: "CONTROLE_SISTEMAS",
  vacancies: 3,
  tempo: "6 meses",
  escopo: "Escopo valido",
});
