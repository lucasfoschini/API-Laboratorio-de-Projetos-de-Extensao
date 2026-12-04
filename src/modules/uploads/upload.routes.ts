import crypto from "crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import { authMiddleware } from "../../middlewares/auth.middleware";

// A7: a API assina cada upload direto ao Cloudinary. O secret nunca sai do servidor, e o cliente
// não escolhe pasta nem formatos: só o que está assinado aqui é aceito pelo Cloudinary.
const FOLDER          = "labex";
const ALLOWED_FORMATS = "jpg,png,webp,gif"; // sem svg (pode conter script)

const signatureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Muitos uploads. Tente novamente mais tarde." },
});

export const uploadRoutes = Router();

uploadRoutes.post("/signature", authMiddleware, signatureLimiter, (_req, res) => {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = env;
  if (!cloudName || !apiKey || !secret) {
    res.status(503).json({ message: "Upload de imagens indisponível." });
    return;
  }
  const timestamp = Math.floor(Date.now() / 1000); // o Cloudinary aceita a assinatura por 1 h
  // Assinatura do Cloudinary: SHA-1 de "chave=valor" ordenados por chave, unidos por "&", seguidos do secret.
  const toSign = `allowed_formats=${ALLOWED_FORMATS}&folder=${FOLDER}&timestamp=${timestamp}`;
  const signature = crypto.createHash("sha1").update(toSign + secret).digest("hex");
  res.json({ cloudName, apiKey, timestamp, signature, folder: FOLDER, allowedFormats: ALLOWED_FORMATS });
});
