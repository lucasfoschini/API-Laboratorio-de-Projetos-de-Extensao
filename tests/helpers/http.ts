import request from "supertest";
import { app } from "../../src/app";

export const api = () => request(app);

export const ZERO_UUID = "00000000-0000-4000-8000-000000000000";

type WithHeaders = { headers: Record<string, unknown> };

export function setCookies(res: WithHeaders): string[] {
  return (res.headers["set-cookie"] as string[] | undefined) ?? [];
}

/** Monta o header Cookie a partir dos Set-Cookie da resposta. */
export function cookieHeader(res: WithHeaders): string {
  return setCookies(res)
    .map((c) => c.split(";")[0])
    .join("; ");
}

export function cookieValue(res: WithHeaders, name: string): string | undefined {
  const c = setCookies(res).find((x) => x.startsWith(`${name}=`));
  return c?.split(";")[0]?.slice(name.length + 1);
}
