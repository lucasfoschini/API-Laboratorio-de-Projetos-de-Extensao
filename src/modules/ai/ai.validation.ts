import { z } from "zod";

// BUG-03/05: entrada da IA validada e limitada (prompt menor, sem campos extras).
export const aiSuggestSchema = z.object({
  body: z.object({
    title:       z.string().trim().min(1, "Preencha o título antes de pedir uma sugestão.").max(300, "O título deve ter no máximo 300 caracteres."),
    description: z.string().max(5000, "A descrição deve ter no máximo 5000 caracteres.").optional(),
    area:        z.string().max(100).optional(),
    pubType:     z.enum(["ARTICLE", "REPORT", "PRESENTATION", "THESIS"]).optional(),
  }).strict(),
});
