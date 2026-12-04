import "dotenv/config";
import cors from "cors";
import express from "express";
import compression from "compression";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { errorHandler } from "./middlewares/error.middleware";
import { routes } from "./routes";

const app = express();

// ── Trust Proxy ───────────────────────────────────────────────────────────────
// Necessário para que o rate-limit considere o IP real do usuário em vez do IP
// do proxy (Vercel ou Load Balancers do Render), lendo do X-Forwarded-For.
// Valor 1 = confia apenas no primeiro proxy à frente (o do Render/Vercel),
// prevenindo IP spoofing via X-Forwarded-For forjado pelo cliente.
app.set("trust proxy", 1);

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
app.use(compression());

// ── Rate limiting global ──────────────────────────────────────────────────────
app.use(
  rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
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
