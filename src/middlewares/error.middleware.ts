import { NextFunction, Request, Response } from "express";
import { HttpError } from "../utils/http-error";

// Erros do body-parser (JSON malformado, corpo grande demais) trazem status 4xx e `type`.
const BODY_ERRORS: Record<string, string> = {
  "entity.parse.failed":  "Requisição inválida: o conteúdo enviado não é um JSON válido.",
  "entity.too.large":     "O conteúdo enviado é grande demais.",
};

export function errorHandler(error: Error, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ message: error.message });
    return;
  }

  const bodyError = error as Error & { status?: number; type?: string };
  if (bodyError.type && bodyError.status && bodyError.status >= 400 && bodyError.status < 500) {
    res.status(bodyError.status).json({ message: BODY_ERRORS[bodyError.type] ?? "Requisição inválida." });
    return;
  }

  // Log no servidor para debug, mas nunca exponha detalhes ao client
  console.error(`[ERROR] ${new Date().toISOString()}`, error.message, error.stack);
  res.status(500).json({ message: "Ocorreu um erro inesperado. Tente novamente em instantes." });
}
