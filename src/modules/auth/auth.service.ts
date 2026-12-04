import bcrypt from "bcrypt";
import crypto from "crypto";
import { Role } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../utils/http-error";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../utils/jwt";
import { sendPasswordResetEmail } from "../../utils/email";
import { env } from "../../config/env";
import { USER_SELECT } from "../../constants/selects";

interface RegisterInput {
  name:        string;
  email:       string;
  password:    string;
  role:        Role;
  department?: string;
  institution?: string;
}

interface LoginInput {
  email:    string;
  password: string;
}

// A6: igual ao cookie de refresh (REFRESH_TOKEN_MAX_AGE em auth.controller.ts)
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Cria a sessão e os tokens; o refresh carrega o id da sessão (sid).
async function issueTokens(user: { id: string; role: string; email: string; name: string }) {
  // Retenção mínima: apaga sessões vencidas ou revogadas do usuário a cada login.
  await prisma.session.deleteMany({
    where: { userId: user.id, OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { not: null } }] },
  });
  const session = await prisma.session.create({
    data: { userId: user.id, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
  });
  const payload = { sub: user.id, role: user.role, email: user.email, name: user.name };
  return {
    accessToken:  signAccessToken(payload),
    refreshToken: signRefreshToken({ ...payload, sid: session.id }),
  };
}

export class AuthService {
  async updateMe(userId: string, input: {
    name?: string; department?: string; institution?: string;
    avatar?: string; bio?: string; linkedin?: string; github?: string; phone?: string;
  }) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name        !== undefined && { name:        input.name }),
        ...(input.department  !== undefined && { department:  input.department  || null }),
        ...(input.institution !== undefined && { institution: input.institution || null }),
        ...(input.avatar      !== undefined && { avatar:      input.avatar      || null }),
        ...(input.bio         !== undefined && { bio:         input.bio         || null }),
        ...(input.linkedin    !== undefined && { linkedin:    input.linkedin    || null }),
        ...(input.github      !== undefined && { github:      input.github      || null }),
        ...(input.phone       !== undefined && { phone:       input.phone       || null }),
      },
      select: USER_SELECT,
    });
    return user;
  }

  async register(input: RegisterInput) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new HttpError(409, "E-mail já cadastrado");

    const hashedPassword = await bcrypt.hash(input.password, env.BCRYPT_SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        name:        input.name,
        email:       input.email,
        password:    hashedPassword,
        role:        input.role,
        department:  input.department  ?? null,
        institution: input.institution ?? null,
      },
      select: USER_SELECT,
    });

    return { ...(await issueTokens(user)), user };
  }

  async login(input: LoginInput) {
    const user = await prisma.user.findUnique({
      where:  { email: input.email },
      select: { ...USER_SELECT, password: true },
    });

    if (!user) throw new HttpError(401, "Credenciais inválidas");

    const valid = await bcrypt.compare(input.password, user.password);
    if (!valid) throw new HttpError(401, "Credenciais inválidas");

    const { password: _, ...userWithoutPwd } = user;
    return { ...(await issueTokens(user)), user: userWithoutPwd };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = verifyRefreshToken(refreshToken);
      // A6: a sessão precisa existir, ser deste usuário, não revogada e não vencida.
      // Verifica e estende (expiração deslizante, como o cookie) num único UPDATE atômico.
      // Sem rotação: várias abas podem renovar com o mesmo refresh ao mesmo tempo.
      const sid = payload.sid; // token do formato antigo (sem sid) não vale mais
      const { count } = sid
        ? await prisma.session.updateMany({
            where: { id: sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
            data:  { expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
          })
        : { count: 0 };
      if (count !== 1 || !sid) throw new HttpError(401, "Sessão encerrada ou expirada");

      const user = await prisma.user.findUnique({
        where:  { id: payload.sub },
        select: USER_SELECT,
      });
      if (!user) throw new HttpError(401, "Usuário não encontrado");

      const newPayload = { sub: user.id, role: user.role, email: user.email, name: user.name };
      return {
        accessToken:  signAccessToken(newPayload),
        refreshToken: signRefreshToken({ ...newPayload, sid }),
        user,
      };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(401, "Token de refresh inválido ou expirado");
    }
  }

  async me(userId: string) {
    const user = await prisma.user.findUnique({
      where:  { id: userId },
      select: USER_SELECT,
    });
    if (!user) throw new HttpError(404, "Usuário não encontrado");
    return user;
  }

  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return { message: "Se o e-mail existir, você receberá as instruções." };

    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, used: false },
      data:  { used: true },
    });

    const token     = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60);

    await prisma.passwordResetToken.create({
      data: { token, expiresAt, userId: user.id },
    });

    await sendPasswordResetEmail(user.email, user.name, token);

    return { message: "Se o e-mail existir, você receberá as instruções." };
  }

  async resetPassword(token: string, newPassword: string) {
    const record = await prisma.passwordResetToken.findUnique({ where: { token } });

    if (!record || record.used || record.expiresAt < new Date())
      throw new HttpError(400, "Este link de redefinição é inválido ou expirou. Peça um novo em \"Esqueceu a senha?\".");

    const hashedPassword = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data:  { password: hashedPassword },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data:  { used: true },
      }),
      // A6: a troca de senha derruba todas as sessões do usuário.
      prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data:  { revokedAt: new Date() },
      }),
    ]);

    return { message: "Senha redefinida com sucesso." };
  }

  // A6: revoga só a sessão do refresh informado. Token ausente ou inválido não é erro (logout idempotente).
  async logout(refreshToken: unknown) {
    if (typeof refreshToken !== "string") return;
    let payload;
    try { payload = verifyRefreshToken(refreshToken); } catch { return; }
    if (!payload.sid) return;
    await prisma.session.updateMany({
      where: { id: payload.sid, userId: payload.sub, revokedAt: null },
      data:  { revokedAt: new Date() },
    });
  }
}
