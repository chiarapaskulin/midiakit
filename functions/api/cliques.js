// GET /api/cliques  ->  totais de visitas da home e cliques nos parceiros (30 dias e desde o início)
export async function onRequestGet({ env }) {
  const json = (o, seg = 300) => new Response(JSON.stringify(o), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${seg}` },
  });
  if (!env.DB) return json({ ativo: false }, 60);
  const hoje = new Date();
  const d30 = new Date(hoje.getTime() - 29 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const { results: tudo } = await env.DB.prepare(
    "SELECT chave, SUM(n) AS n, SUM(CASE WHEN dia >= ?1 THEN n ELSE 0 END) AS n30 FROM cliques GROUP BY chave"
  ).bind(d30).all();
  const { results: [ini] } = await env.DB.prepare("SELECT MIN(dia) AS desde FROM cliques").all();
  const { results: serie } = await env.DB.prepare(
    "SELECT dia, SUM(CASE WHEN chave = 'home' THEN n ELSE 0 END) AS home, SUM(CASE WHEN chave LIKE 'p:%' THEN n ELSE 0 END) AS parceiros FROM cliques WHERE dia >= ?1 GROUP BY dia ORDER BY dia"
  ).bind(d30).all();
  const soma = (pref, campo) => tudo.filter(r => r.chave.startsWith(pref)).reduce((s, r) => s + r[campo], 0);
  const um = (k, campo) => (tudo.find(r => r.chave === k) || {})[campo] || 0;
  const res = {
    ativo: true,
    desde: ini?.desde || null,
    total: { home: um("home", "n"), parceiros: soma("p:", "n"), cupons: soma("c:", "n"), kit: um("kit", "n") },
    d30: { home: um("home", "n30"), parceiros: soma("p:", "n30"), cupons: soma("c:", "n30"), kit: um("kit", "n30") },
    serie,
    parceiros: tudo.filter(r => r.chave.startsWith("p:") || r.chave.startsWith("c:"))
      .reduce((m, r) => { const s = r.chave.slice(2); m[s] = m[s] || { cliques: 0, cupons: 0 }; m[s][r.chave[0] === "p" ? "cliques" : "cupons"] += r.n; return m; }, {}),
  };
  return json(res);
}
