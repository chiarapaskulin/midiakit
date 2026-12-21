// Senha do painel: Basic Auth contra o segredo PAINEL_SENHA do Cloudflare (qualquer usuário serve).
export function autorizado(request, env) {
  const senha = env.PAINEL_SENHA;
  if (!senha) return false;
  const h = request.headers.get("authorization") || "";
  if (!h.startsWith("Basic ")) return false;
  let dec = "";
  try { dec = new TextDecoder().decode(Uint8Array.from(atob(h.slice(6)), (c) => c.charCodeAt(0))); } catch { return false; }
  const dada = dec.slice(dec.indexOf(":") + 1);
  if (dada.length !== senha.length) return false;
  let dif = 0;
  for (let i = 0; i < senha.length; i++) dif |= dada.charCodeAt(i) ^ senha.charCodeAt(i);
  return dif === 0;
}
export function pedeSenha(env) {
  if (!env.PAINEL_SENHA) return new Response("Painel sem senha configurada.", { status: 503 });
  return new Response("Senha necessária.", {
    status: 401,
    headers: { "www-authenticate": 'Basic realm="Painel da Chiara", charset="UTF-8"', "cache-control": "no-store" },
  });
}
