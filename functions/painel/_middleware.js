import { autorizado, pedeSenha } from "../_senha.js";
export async function onRequest({ request, env, next }) {
  if (!autorizado(request, env)) return pedeSenha(env);
  const r = await next();
  const res = new Response(r.body, r);
  res.headers.set("cache-control", "no-store");
  res.headers.set("x-robots-tag", "noindex");
  return res;
}
