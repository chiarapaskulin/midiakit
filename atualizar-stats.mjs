// Atualiza stats.json com os números do Instagram da Chiara.
// Roda num servidor/agendador (GitHub Actions, Netlify etc.), nunca no navegador:
// o token fica só nas variáveis de ambiente IG_ACCESS_TOKEN e IG_USER_ID.
// Uso: IG_ACCESS_TOKEN=... IG_USER_ID=... node atualizar-stats.mjs
import { readFile, writeFile } from "node:fs/promises";

const TOKEN = process.env.IG_ACCESS_TOKEN;
const USER = process.env.IG_USER_ID;
const API = "https://graph.facebook.com/v21.0";
const ARQ = new URL("./stats.json", import.meta.url);
if (!TOKEN || !USER) throw new Error("Faltam IG_ACCESS_TOKEN e IG_USER_ID");

async function get(path, params = {}) {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries({ ...params, access_token: TOKEN })) url.searchParams.set(k, v);
  const r = await fetch(url);
  const j = await r.json();
  if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code });
  return j;
}

let anterior = {};
try { anterior = JSON.parse(await readFile(ARQ, "utf8")); } catch {}

const perfil = await get(USER, { fields: "followers_count,media_count" });

// posts dos últimos 30 dias (pagina até passar da data)
const limite = Date.now() - 30 * 864e5;
let posts = [], next = null, pagina = 0;
do {
  const j = next
    ? await (await fetch(next)).json()
    : await get(`${USER}/media`, { fields: "like_count,comments_count,timestamp", limit: 50 });
  posts.push(...(j.data || []));
  next = j.paging?.next;
  pagina++;
} while (next && pagina < 10 && new Date(posts.at(-1).timestamp).getTime() > limite);
const recentes = posts.filter(p => new Date(p.timestamp).getTime() >= limite);
const interacoes = recentes.reduce((s, p) => s + (p.like_count || 0) + (p.comments_count || 0), 0);

const stats = {
  atualizado_em: new Date().toISOString(),
  seguidores: perfil.followers_count,
  publicacoes: perfil.media_count,
  interacoes_30d: interacoes,
  posts_30d: recentes.length,
  // Números do painel profissional: ficam como estão até o token ter a permissão
  // instagram_manage_insights; aí dá para buscá-los aqui também.
  painel: anterior.painel || {},
  tiktok_seguidores: anterior.tiktok_seguidores,
};

// Seguidores do TikTok (lidos da página pública do perfil; se falhar, fica o último número)
try {
  const h = await (await fetch("https://www.tiktok.com/@chiarapaskulin", { headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36", "accept-language": "pt-BR,pt;q=0.9" } })).text();
  const m = h.match(/"followerCount":(\d+)/);
  if (m && +m[1] > 0) stats.tiktok_seguidores = +m[1];
} catch {}

// Tenta os insights (só funciona com instagram_manage_insights)
try {
  const ate = Math.floor(Date.now() / 1000), desde = ate - 30 * 86400;
  const j = await get(`${USER}/insights`, { metric: "reach,views", period: "day", metric_type: "total_value", since: desde, until: ate });
  for (const m of j.data || []) {
    const v = m.total_value?.value;
    if (v == null) continue;
    const curto = v >= 1e6 ? (v / 1e6).toFixed(1).replace(".0", "").replace(".", ",") + "M" : v.toLocaleString("pt-BR");
    if (m.name === "views") stats.painel.visualizacoes_30d = curto;
    if (m.name === "reach") stats.painel.contas_alcancadas_30d = curto;
  }
  stats.painel.fonte = "Instagram (automático)";
} catch (e) {
  if (e.code !== 10) console.warn("Insights:", e.message);
}

await writeFile(ARQ, JSON.stringify(stats, null, 2) + "\n");
console.log(`stats.json: ${stats.seguidores} seguidores, ${stats.interacoes_30d} interações em ${stats.posts_30d} posts (30 dias)`);
