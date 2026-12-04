// Roda antes de qualquer import de src/. dotenv não sobrescreve variáveis já definidas.
import { getTestDatabaseUrl } from "../helpers/testEnv";

process.env.DATABASE_URL = getTestDatabaseUrl();
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-fake-0123456789-abcdefghij";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-fake-0123456789-abcdef";
process.env.JWT_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_IN = "7d";
process.env.CORS_ORIGIN = "http://localhost:3000";
process.env.FRONTEND_URL = "http://localhost:3000";
process.env.RESEND_API_KEY = "re_test_fake_key";
process.env.GEMINI_API_KEY = "";
process.env.BCRYPT_SALT_ROUNDS = "10";
process.env.RATE_LIMIT_WINDOW_MS = "900000";
process.env.RATE_LIMIT_MAX = "1000000";
process.env.AUTH_RATE_LIMIT_MAX = "1000000";
process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
process.env.CLOUDINARY_API_KEY = "123456789012345";
process.env.CLOUDINARY_API_SECRET = "test-cloudinary-secret-fake";
