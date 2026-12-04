import { PublicationType } from "@prisma/client";
import { z } from "zod";

// Helper: aceita URL válida, string vazia ou null/undefined
const optionalUrl = z.union([
  z.string().url("Informe um link válido (começando com https://)."),
  z.literal(""),
  z.null(),
]).optional();

export const createPublicationSchema = z.object({
  body: z.object({
    title:      z.string().trim().min(3, "O título deve ter pelo menos 3 caracteres."),
    abstract:   z.string().trim().min(10, "O resumo deve ter pelo menos 10 caracteres."),
    content:    z.string().optional(),
    type:       z.nativeEnum(PublicationType),
    year:       z.coerce.number().int("Informe um ano válido.").min(1900, "O ano deve estar entre 1900 e 2100.").max(2100, "O ano deve estar entre 1900 e 2100."),
    journal:    z.string().optional(),
    doi:        z.string().optional(),
    zenodoLink: optionalUrl,
    tags:       z.array(z.string()).optional(),
    images:     z.array(z.union([z.string().url("URL de imagem inválida"), z.literal("")])).optional(),
    references: z.array(z.string().max(2000)).optional(),
    projectId:  z.string().uuid("ID do projeto inválido"),
    authorIds:  z.array(z.string().uuid()).optional(),
  }),
});

export const publicationIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const updatePublicationSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title:      z.string().trim().min(3, "O título deve ter pelo menos 3 caracteres.").optional(),
    abstract:   z.string().trim().min(10, "O resumo deve ter pelo menos 10 caracteres.").optional(),
    content:    z.string().nullable().optional(),
    type:       z.nativeEnum(PublicationType).optional(),
    year:       z.coerce.number().int("Informe um ano válido.").min(1900, "O ano deve estar entre 1900 e 2100.").max(2100, "O ano deve estar entre 1900 e 2100.").optional(),
    journal:    z.string().nullable().optional(),
    doi:        z.string().nullable().optional(),
    zenodoLink: optionalUrl,
    tags:       z.array(z.string()).optional(),
    images:     z.array(z.union([z.string().url("URL de imagem inválida"), z.literal("")])).optional(),
    references: z.array(z.string().max(2000)).optional(),
    projectId:  z.string().uuid("ID do projeto inválido").optional(),
    authorIds:  z.array(z.string().uuid()).optional(),
  }),
});
// NEW-1: POST /publications/:id/suggest
export const suggestPublicationSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    suggestion: z.string().trim().min(1, "Sugestão obrigatória").max(5000, "Sugestão muito longa"),
  }).strict(),
});
