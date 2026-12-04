import { z } from "zod";
import { MediaType } from "@prisma/client";

// schema for individual media items attached to a post
const mediaItemSchema = z.object({
  url: z.string().url("Informe um link válido para a mídia (começando com https://)."),
  type: z.nativeEnum(MediaType),
  title: z.string().optional(),
  caption: z.string().optional(),
});

export const createPostSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().trim().min(5, "O título do tópico deve ter pelo menos 5 caracteres.").max(100, "O título do tópico deve ter no máximo 100 caracteres."),
    content: z.string().trim().min(20, "O conteúdo do tópico deve ter pelo menos 20 caracteres."),
    media: z.array(mediaItemSchema).optional(),
  }),
});

export const updatePostSchema = z.object({
  params: z.object({ postId: z.string().uuid() }),
  body: z.object({
    title: z.string().trim().min(5, "O título do tópico deve ter pelo menos 5 caracteres.").max(100, "O título do tópico deve ter no máximo 100 caracteres.").optional(),
    content: z.string().trim().min(20, "O conteúdo do tópico deve ter pelo menos 20 caracteres.").optional(),
    media: z.array(mediaItemSchema).optional(),
  }),
});
