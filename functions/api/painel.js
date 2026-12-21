import { autorizado, pedeSenha } from "../_senha.js";
// GET /api/painel  ->  cliques por marca (7 dias, 7 dias anteriores, 30 dias, total) e série diária de 30 dias
export async function onRequestGet({ request, env }) {
  if (!autorizado(request, env)) return pedeSenha(env);
  const json = (o) => new Response(JSON.stringify(o), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
  if (!env.DB) return json({ ativo: false });
  const dia = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const d7 = dia(6), d14 = dia(13), d30 = dia(29);
  const { results: porChave } = await env.DB.prepare(
    `SELECT chave,
       SUM(n) AS total,
       SUM(CASE WHEN dia >= ?1 THEN n ELSE 0 END) AS s7,
       SUM(CASE WHEN dia >= ?2 AND dia < ?1 THEN n ELSE 0 END) AS a7,
       SUM(CASE WHEN dia >= ?3 THEN n ELSE 0 END) AS s30
     FROM cliques GROUP BY chave`
  ).bind(d7, d14, d30).all();
  const { results: serie } = await env.DB.prepare(
    `SELECT dia,
       SUM(CASE WHEN chave = 'home' THEN n ELSE 0 END) AS visitas,
       SUM(CASE WHEN chave LIKE 'p:%' THEN n ELSE 0 END) AS cliques,
       SUM(CASE WHEN chave LIKE 'c:%' THEN n ELSE 0 END) AS cupons
     FROM cliques WHERE dia >= ?1 GROUP BY dia ORDER BY dia`
  ).bind(d30).all();
  const { results: [ini] } = await env.DB.prepare("SELECT MIN(dia) AS desde FROM cliques").all();
  const vazio = () => ({ total: 0, s7: 0, a7: 0, s30: 0 });
  const soma = (a, b) => { for (const k in a) a[k] += b[k] || 0; return a; };
  const geral = { visitas: vazio(), kit: vazio(), cliques: vazio(), cupons: vazio() };
  const marcas = {};
  for (const r of porChave) {
    if (r.chave === "home") soma(geral.visitas, r);
    else if (r.chave === "kit") soma(geral.kit, r);
    else {
      const tipo = r.chave[0] === "p" ? "cliques" : "cupons", id = r.chave.slice(2);
      soma(geral[tipo], r);
      marcas[id] = marcas[id] || { cliques: vazio(), cupons: vazio() };
      soma(marcas[id][tipo], r);
    }
  }
  return json({ ativo: true, desde: ini?.desde || null, hoje: dia(0), geral, marcas, serie });
}
