#!/bin/bash
# Define a senha do painel de cliques (chiarapaskulin.pages.dev/painel).
# Pergunta a senha sem mostrar na tela, salva no Cloudflare e no .env do editor_reels.
set -e
umask 077
cd "$(dirname "$0")/.."
read -r -s -p "Senha nova do painel: " S1; echo
read -r -s -p "Repete a senha: " S2; echo
[ -n "$S1" ] && [ "$S1" = "$S2" ] || { echo "As senhas não batem. Nada foi mudado."; exit 1; }
printf '%s' "$S1" | npx wrangler pages secret put PAINEL_SENHA --project-name chiarapaskulin >/dev/null
ENV=../.env
touch "$ENV"
grep -v '^PAINEL_SENHA=' "$ENV" > "$ENV.tmp" || true
printf 'PAINEL_SENHA=%s\n' "$S1" >> "$ENV.tmp" && mv "$ENV.tmp" "$ENV"
echo "Pronto! Senha salva no Cloudflare e no .env. O painel usa ela a partir do próximo deploy."
