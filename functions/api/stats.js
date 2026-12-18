// Cloudflare Pages Function: GET /api/stats
// Busca os números do Instagram na hora, com cache de 15 minutos.
// O token fica só nos segredos do Cloudflare (IG_ACCESS_TOKEN, IG_USER_ID), nunca na página.
const API = "https://graph.facebook.com/v21.0";
const CACHE_SEG = 900;

async function ig(path, params, env) {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries({ ...params, access_token: env.IG_ACCESS_TOKEN })) url.searchParams.set(k, v);
  const j = await (await fetch(url)).json();
  if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code });
  return j;
}

// Seguidores do TikTok: lidos da página pública do perfil (sem login). Se falhar, usa o stats.json.
async function tiktok() {
  try {
    const r = await fetch("https://www.tiktok.com/@chiarapaskulin", {
      headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36", "accept-language": "pt-BR,pt;q=0.9" },
    });
    const m = (await r.text()).match(/"followerCount":(\d+)/);
    return m && +m[1] > 0 ? +m[1] : null;
  } catch { return null; }
}

function resposta(obj, extra = {}) {
  return new Response(JSON.stringify(obj), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${CACHE_SEG}`, ...extra },
  });
}

export async function onRequestGet({ request, env, waitUntil }) {
  const cache = caches.default;
  const chave = new Request(new URL("/api/stats", request.url).toString());
  const guardado = await cache.match(chave);
  if (guardado) return guardado;

  // Números do painel profissional (views, alcance, stories) vêm do stats.json estático
  let base = {};
  try { base = await (await env.ASSETS.fetch(new URL("/stats.json", request.url))).json(); } catch {}

  try {
    const user = env.IG_USER_ID;
    const perfil = await ig(user, { fields: "followers_count,media_count" }, env);
    const limite = Date.now() - 30 * 864e5;
    let posts = [], next = null, n = 0;
    do {
      const j = next ? await (await fetch(next)).json() : await ig(`${user}/media`, { fields: "like_count,comments_count,timestamp", limit: 50 }, env);
      posts.push(...(j.data || []));
      next = j.paging?.next; n++;
    } while (next && n < 6 && posts.length && new Date(posts.at(-1).timestamp).getTime() > limite);
    const recentes = posts.filter(p => new Date(p.timestamp).getTime() >= limite);
    const stats = {
      atualizado_em: new Date().toISOString(),
      seguidores: perfil.followers_count,
      publicacoes: perfil.media_count,
      interacoes_30d: recentes.reduce((s, p) => s + (p.like_count || 0) + (p.comments_count || 0), 0),
      posts_30d: recentes.length,
      painel: base.painel || {},
      tiktok_seguidores: (await tiktok()) || base.tiktok_seguidores || null,
      ao_vivo: true,
    };
    // Insights: só funcionam quando o token tiver instagram_manage_insights
    try {
      const ate = Math.floor(Date.now() / 1000);
      const j = await ig(`${user}/insights`, { metric: "reach,views", period: "day", metric_type: "total_value", since: ate - 30 * 86400, until: ate }, env);
      for (const m of j.data || []) {
        const v = m.total_value?.value;
        if (v == null) continue;
        const curto = v >= 1e6 ? (v / 1e6).toFixed(1).replace(".0", "").replace(".", ",") + "M" : v.toLocaleString("pt-BR");
        if (m.name === "views") stats.painel.visualizacoes_30d = curto;
        if (m.name === "reach") stats.painel.contas_alcancadas_30d = curto;
      }
    } catch {}
    const r = resposta(stats);
    waitUntil(cache.put(chave, r.clone()));
    return r;
  } catch (e) {
    // Se o Instagram falhar (ex.: token vencido), mostra os últimos números guardados
    return resposta({ ...base, ao_vivo: false }, { "cache-control": "public, max-age=60" });
  }
}
