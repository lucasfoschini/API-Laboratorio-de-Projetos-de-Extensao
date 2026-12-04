import { Router } from "express";
import { z } from "zod";
import { authMiddleware, optionalAuthMiddleware } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { prisma } from "../../config/prisma";
import { USER_SELECT } from "../../constants/selects";

export const userRoutes = Router();

// Helper: string vazia → null, senão valida normalmente
const optStr = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().max(max).nullable()
  ).optional();

const optUrl = (max?: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v),
    max
      ? z.string().url("Informe um link válido (começando com https://).").max(max).nullable()
      : z.string().url("Informe um link válido (começando com https://).").nullable()
  ).optional();

const updateProfileSchema = z.object({
  body: z.object({
    name:        z.string().min(3, "Nome deve ter ao menos 3 caracteres").max(100).optional(),
    institution: optStr(150),
    department:  optStr(100),
    bio:         optStr(500),
    phone:       optStr(30),
    linkedin:    optUrl(255),
    github:      optUrl(255),
    website:     optUrl(255),
    avatar:      optUrl(),
  }),
});

// GET /users/me — retorna dados do usuário logado
userRoutes.get("/me", authMiddleware, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: USER_SELECT,
    });
    if (!user) { res.status(404).json({ message: "Usuário não encontrado" }); return; }
    res.json(user);
  } catch (e) { next(e); }
});

// PATCH /users/me — atualiza perfil do usuário logado
userRoutes.patch("/me", authMiddleware, validate(updateProfileSchema), async (req, res, next) => {
  try {
    const allowed = ["name", "institution", "department", "bio", "phone", "linkedin", "github", "website", "avatar"] as const;
    const data: Record<string, string | null> = {};

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        data[key] = req.body[key] === null ? null : req.body[key];
      }
    }

    if (Object.keys(data).length === 0) {
      res.status(400).json({ message: "Nenhum campo para atualizar" });
      return;
    }

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data,
      select: USER_SELECT,
    });

    res.json(user);
  } catch (e) { next(e); }
});

// GET /users/search?q=nome — busca usuários pelo nome ou e-mail
userRoutes.get("/search", authMiddleware, async (req, res, next) => {
  try {
    const q = (req.query.q as string)?.trim() ?? "";
    if (q.length < 2) { res.json([]); return; }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { name:  { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
        NOT: { id: req.user!.id },
      },
      select: { id: true, name: true, email: true, avatar: true, department: true, role: true },
      take: 8,
      orderBy: { name: "asc" },
    });

    res.json(users);
  } catch (e) { next(e); }
});

// GET /users/:id — perfil público de um usuário
userRoutes.get("/:id", optionalAuthMiddleware, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: String(req.params.id) },
      select: {
        ...USER_SELECT,
        phone: !!req.user, // A4: telefone só com login; e-mail público por decisão (D9)
        _count: {
          select: { ownedProjects: true, memberProjects: true, publications: { where: { approved: true } } }, // NEW-5
        },
        // ✅ Projetos criados pelo usuário
        ownedProjects: {
          select: {
            id: true, title: true, description: true, status: true,
            area: true, areas: true, vacancies: true, tags: true,
            coverImage: true, createdAt: true,
            owner: { select: { id: true, name: true, avatar: true } },
            _count: { select: { members: true, posts: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
        // ✅ Projetos que o usuário participa como membro
        memberProjects: {
          select: {
            id: true, title: true, description: true, status: true,
            area: true, areas: true, vacancies: true, tags: true,
            coverImage: true, createdAt: true,
            owner: { select: { id: true, name: true, avatar: true } },
            _count: { select: { members: true, posts: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
        // ✅ Publicações do usuário
        publications: {
          where: { approved: true }, // NEW-5: perfil público só com aprovadas
          select: {
            id: true, title: true, abstract: true, type: true,
            year: true, journal: true, doi: true, tags: true, createdAt: true,
            authors: { select: { id: true, name: true, avatar: true } },
            project: { select: { id: true, title: true } },
          },
          orderBy: { year: "desc" },
          take: 20,
        },
      },
    });

    if (!user) { res.status(404).json({ message: "Usuário não encontrado" }); return; }
    res.json(user);
  } catch (e) { next(e); }
});