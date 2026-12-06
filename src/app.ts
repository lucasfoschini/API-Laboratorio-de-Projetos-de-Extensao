import "dotenv/config";
import cors from "cors";
import express from "express";
import compression from "compression";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { env } from "./config/env";
import { errorHandler } from "./middlewares/error.middleware";
import { routes } from "./routes";
import { verifyAccessToken } from "./utils/jwt";

const app = express();

// ── Trust Proxy ───────────────────────────────────────────────────────────────
// Necessário para que o rate-limit considere o IP real do usuário em vez do IP
// do proxy, lendo do X-Forwarded-For.
// Cadeia em produção: navegador -> Vercel (rewrite /api) -> Render. Chega "cliente, ipVercel".
// Com 1, todo usuário caía no balde do IP de saída da Vercel (medido em 2026-12-06:
// contadores alternando entre poucos IPs), e quem gastasse 100 req bloqueava os outros.
// 2 = confia no proxy do Render e na Vercel. Limite conhecido: quem chama o Render direto
// pode forjar o 1º hop e fugir do próprio limite (só esgota o de outro se souber o IP dele).
app.set("trust proxy", 2);

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── Leitura de cookies (necessário para auth via HttpOnly cookies) ────────────
app.use(cookieParser());

// ── CORS ──────────────────────────────────────────────────────────────────────
const allowedOrigins = env.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Not allowed by CORS"));
    },
    credentials: true
  })
);

// ── Body parsing com limite de tamanho ────────────────────────────────────────
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

// ── Gzip compression ─────────────────────────────────────────────────────────
app.use(compression()); // o SSE pula o gzip via Cache-Control: no-transform (notification.controller.ts)

// ── Rate limiting global ──────────────────────────────────────────────────────
// Logado: conta por usuário (id do JWT validado), não por IP. Atrás de Vercel + Cloudflare + Render
// o IP visto muda a cada requisição e não representa o usuário. Anônimo: por IP.
const userOrIpKey = (req: express.Request) => {
  const auth = req.headers.authorization;
  const token = req.cookies?.["labativo_access_token"] ?? (auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null);
  if (token) {
    try { return `u:${verifyAccessToken(token).sub}`; } catch { /* token inválido/expirado: cai no IP */ }
  }
  return ipKeyGenerator(req.ip ?? "");
};

app.use(
  rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    keyGenerator: userOrIpKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Muitas requisições. Tente novamente mais tarde." },
  })
);

// ── Rate limiting específico para auth (login/register) ───────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Muitas tentativas de autenticação. Tente novamente em 15 minutos." },
});
app.use("/auth/login", authLimiter);
app.use("/auth/register", authLimiter);
app.use("/auth/forgot-password", authLimiter);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use(routes);
// Rota inexistente: JSON em português, e não a página HTML padrão do Express.
app.use((_req, res) => { res.status(404).json({ message: "Endereço não encontrado." }); });
app.use(errorHandler);

export { app };
