# Auditoria de layout de todas as telas (celular e PC)

Abre cada rota estática dos quatro apps (aluno, instrutor, admin e afiliado) como o perfil certo, em 390 px e 1280 px,
contra um backend **fictício local** (`mock.mjs`; nenhum Supabase real, nenhum dado real), e mede: falha ao abrir, tela de
erro, estouro lateral, alvos de toque abaixo de 44 px no celular (32 px no PC) e erros de JavaScript. Salva uma captura por rota.

```bash
# 1. backend fictício
node scripts/ui-audit/mock.mjs &                      # porta 54396
# 2. build apontando para ele (as variáveis NEXT_PUBLIC_* entram no build) e servidor
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54396 NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key \
NEXT_PUBLIC_SITE_URL=http://localhost:3097 NEXT_PUBLIC_VENTO_BUSINESS_CORE_ENABLED=true pnpm build
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54396 NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key \
NEXT_PUBLIC_SITE_URL=http://localhost:3097 pnpm exec next start -p 3097 &
# 3. auditoria (Playwright) e resumo
mkdir -p /tmp/audit && node scripts/ui-audit/audit.cjs http://localhost:3097 54396 /tmp/audit
node scripts/ui-audit/summarize.mjs /tmp/audit/results.json detail
```

Regras: link dentro de frase e checkbox dentro de rótulo de 44 px não contam como alvo pequeno. O mock devolve listas vazias
para tabelas que não conhece, então telas de detalhe (com `[id]`) não entram; a trava estática
`scripts/test-touch-targets.mjs` roda no CI e impede a regressão mais comum.

Resultado de 28/12/2026 (328 aberturas = 164 rotas x 2 larguras): antes 149 com alvo pequeno, depois **0**; 0 telas de erro, 0 estouros.
