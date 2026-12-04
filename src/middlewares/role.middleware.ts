import { Role } from "@prisma/client";
import { NextFunction, Request, Response } from "express";

export function authorize(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: "Sua sessão expirou ou você não está logado. Entre novamente." });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({ message: "Você não tem permissão para esta ação." });
      return;
    }

    next();
  };
}
