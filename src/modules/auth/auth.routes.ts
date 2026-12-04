import { Router } from "express";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AuthController } from "./auth.controller";
import {
  loginSchema, registerSchema, refreshSchema,
  updateMeSchema, forgotPasswordSchema, resetPasswordSchema,
} from "./auth.validation";

const controller = new AuthController();

export const authRoutes = Router();

authRoutes.post("/register",        validate(registerSchema),       (req, res, next) => controller.register(req, res, next));
authRoutes.post("/login",           validate(loginSchema),          (req, res, next) => controller.login(req, res, next));

// Refresh: lê token do cookie ou do body (compatibilidade com Insomnia/Postman)
authRoutes.post("/refresh",         validate(refreshSchema),         (req, res, next) => controller.refresh(req, res, next));

// Logout: revoga a sessão do refresh (cookie ou body) e limpa os cookies de autenticação (A6)
authRoutes.post("/logout",                                           (req, res, next) => controller.logout(req, res, next));

authRoutes.get ("/me",              authMiddleware,                  (req, res, next) => controller.me(req, res, next));
authRoutes.patch("/me",             authMiddleware, validate(updateMeSchema), (req, res, next) => controller.updateMe(req, res, next));
authRoutes.post("/forgot-password", validate(forgotPasswordSchema), (req, res, next) => controller.forgotPassword(req, res, next));
authRoutes.post("/reset-password",  validate(resetPasswordSchema),  (req, res, next) => controller.resetPassword(req, res, next));
