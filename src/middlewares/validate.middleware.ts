import { NextFunction, Request, Response } from "express";
import { z, ZodTypeAny } from "zod";

// Mensagens padrão do Zod em português (as mensagens próprias dos schemas continuam valendo).
z.config(z.locales.pt());

/** BUG-06/BUG-07: agrupa os erros pelo nome do campo ("abstract", "escopo"...), e não pelo bloco
 *  da requisição ("body"), para o front mostrar o erro no campo certo. Mensagem geral = primeiro erro. */
export function formatValidationError(error: z.ZodError) {
  const fieldErrors: Record<string, string[]> = {};
  const formErrors: string[] = [];
  for (const issue of error.issues) {
    const field = issue.path[1]; // path[0] é body | params | query
    if (field === undefined) formErrors.push(issue.message);
    else (fieldErrors[String(field)] ??= []).push(issue.message);
  }
  const first = Object.values(fieldErrors)[0]?.[0] ?? formErrors[0] ?? "Dados inválidos.";
  return { message: first, errors: { formErrors, fieldErrors } };
}

export function validate(schema: ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query
    });

    if (!result.success) {
      res.status(400).json(formatValidationError(result.error));
      return;
    }

    // Aplica valores transformados (ex: email lowercase) de volta ao request
    const parsed = result.data as Record<string, unknown>;
    if (parsed.body)   req.body   = parsed.body;
    if (parsed.params) req.params = parsed.params as typeof req.params;
    if (parsed.query)  req.query  = parsed.query as typeof req.query;

    next();
  };
}
