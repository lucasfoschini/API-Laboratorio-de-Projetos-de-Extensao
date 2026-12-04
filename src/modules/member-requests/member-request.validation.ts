import { z } from "zod";

// NEW-2: POST /projects/:id/join-request (o front exige 30 a 500 caracteres)
export const joinRequestSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    message: z.string().trim().min(1, "Mensagem obrigatória").max(500, "Mensagem muito longa"),
  }).strict(),
});

// NEW-3: PATCH /member-requests/:requestId; só decisões finais, nunca PENDING
export const reviewRequestSchema = z.object({
  params: z.object({ requestId: z.string().uuid() }),
  body: z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
  }).strict(),
});
