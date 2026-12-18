// POST /api/clique  {"k":"home" | "kit" | "p:<parceiro>" | "c:<parceiro>"}
// Conta 1 clique por chave por dia (fuso de São Paulo). Não guarda nada de quem clicou.
const OK = /^(home|kit|p:[a-z0-9-]{1,40}|c:[a-z0-9-]{1,40})$/;
const ROBO = /bot|crawl|spider|preview|facebookexternalhit|slurp|headless/i;

export async function onRequestPost({ request, env }) {
  const vazio = new Response(null, { status: 204 });
  if (!env.DB) return vazio;
  if (ROBO.test(request.headers.get("user-agent") || "")) return vazio;
  let k = "";
  try { k = (JSON.parse(await request.text()) || {}).k || ""; } catch {}
  if (!OK.test(k)) return new Response("chave inválida", { status: 400 });
  const dia = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  await env.DB.prepare(
    "INSERT INTO cliques (dia, chave, n) VALUES (?1, ?2, 1) ON CONFLICT(dia, chave) DO UPDATE SET n = n + 1"
  ).bind(dia, k).run();
  return vazio;
}
