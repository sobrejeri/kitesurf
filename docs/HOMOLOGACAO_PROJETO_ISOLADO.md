# Projeto Supabase ISOLADO para a homologação autenticada (E2E)

**Por quê:** o único projeto conhecido (`qadkqjfmmnxvovyyhqxw`, "kitesurf") recebe o app publicado e tem dados reais; o retorno de 19/11 (PR #300) confirmou que o
histórico oficial só tem as migrations 39 a 42 e que as migrations 01 a 38 foram aplicadas à mão. Para rodar Aluno → Instrutor → Admin com sessões
autenticadas sem arriscar esse projeto, use um projeto **novo e descartável**. Nenhuma migration é aplicada no projeto existente por este roteiro.

## VentoKite V1: duas etapas, sem usar a produção

1. **Homologação de agenda e operação (sem gateway):** banco vazio e exclusivo, dados fictícios, `VENTO_MP_MODE=off` e OAuth desligado. Aqui se validam perfis, reserva, fila, aulas e saldo sem movimentar dinheiro.
2. **Homologação do Mercado Pago:** é uma fase separada no mesmo ambiente isolado. Use o [roteiro V1 do Mercado Pago](MERCADO_PAGO_CHECKOUT_V1.md#como-o-titular-vai-autorizar-a-conta), que prevalece sobre instruções antigas de pagamento simulado. Primeiro o titular vincula uma conta **de teste** no Admin com MFA e com checkout desligado. Depois, no sandbox, registre separadamente cartão 1x, entrega do webhook, conciliação e emissão do Pix. Pix pendente não comprova liquidação. Não use conta, banco, chaves nem QR para pagamento real.

**Se não houver ambiente isolado confirmado:** não entregue o link de autorização, não ligue o gateway e não aplique migrações no banco de produção. Use PostgreSQL descartável e dados sintéticos para continuar os ensaios técnicos que não dependem do provedor; CI verde não equivale à homologação autenticada. A V1 não autoriza usar a variante histórica de cópia de produção abaixo: para este escopo use somente o banco vazio com dados fictícios.

## Avisos
- **NUNCA rode `supabase db push` (nem `migration up`) no projeto existente.** O histórico dele não tem 01 a 38; a CLI tentaria reaplicá-las.
  No projeto **novo** (vazio) é o caminho certo: todas as migrations entram em ordem e o histórico fica completo.
- Não copie dados reais de usuários para o projeto novo. Contas e dados são fictícios.
- Cobranças reais permanecem desativadas (o pagamento é o simulado). Para esta etapa sem gateway, não configure provedor de pagamento. A fase de teste do Mercado Pago está documentada acima.
- Nada aqui toca em Protege 3B nem nas migrations 39 a 42 do projeto existente.

## Passo a passo
1. **Criar** um projeto Supabase novo (ex.: `kitesurf-homolog`). Anote a URL e a chave `anon` (públicas). Não use a chave `service_role` em lugar nenhum do app.
2. **Use a revisão combinada da V1**, não os PRs históricos #300/#303. A execução [49531788222](https://github.com/sobrejeri/kitesurf/actions/runs/49531788222) testou o commit `be55659d8994b38c2bf42c771270a75524d88c59` em PostgreSQL descartável, incluindo a reversão da agenda. Na revisão a homologar, confirme que o CI passou no SHA exato e que a cadeia coloca `20261205104329_instructor_schedule_v2.sql` antes de `20261205104419_vento_mercadopago_checkout.sql`, seguida de `20261209023600_vento_mp_sandbox_oauth.sql`. Isso comprova a ordem técnica, não a homologação do gateway.
   **Aplique a cadeia completa somente ao projeto novo e vazio**. Não reutilize uma URL de conexão já vinculada:
   ```bash
   supabase link --project-ref <REF_DO_PROJETO_NOVO>     # confira duas vezes que é o NOVO
   supabase db push
   ```
   Alternativa sem CLI: SQL Editor, um arquivo de `supabase/migrations/` por vez, em ordem de nome. Cada arquivo é uma transação; se algum falhar, **copie a mensagem exata, pare e registre na issue #88**.
3. **Conferir** com o pacote `docs/CONSULTAS_HOMOLOGACAO_SOMENTE_LEITURA.sql`. Resultado esperado no projeto novo: Q3 com `tem_trava_283 = true` e `tem_revalidacao_283 = true` na de 6 args e
   `delega_a_de_6_args = true` na de 5 args; `pronargdefaults = 0` na de 6 args (consulta de assinaturas do roteiro #88); Q4 com as 2 guardas; Q10 com as 14 funções presentes; Q5 e Q6 com 0 linhas; Q9 com buckets privados.
4. **Contas fictícias** (painel Authentication, e-mail confirmado): 1 aluno, 3 instrutores, 1 admin, 1 afiliado. O perfil `admin` é definido por SQL pelo responsável (admin nunca é autoatribuído no cadastro):
   `update public.profiles set role = 'admin' where id = '<id da conta admin>';` e o Admin usa o código do app autenticador (2FA). Aprove os instrutores com documentos fictícios, na mesma praia (ex.: Preá), idioma Português, agenda aberta.
5. **Rodar o app apontando para o projeto novo**, sem publicar nada: crie um `.env.local` **local e não versionado** com `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `NEXT_PUBLIC_SITE_URL=http://localhost:3000`, e rode `pnpm install && pnpm dev`
   (ou um serviço Render separado, só de homologação, com essas três variáveis). Nunca altere as variáveis do serviço de produção.
6. **Agendador** (só no projeto novo): `docs/HOMOLOGACAO_FILA_92.md`, Passo 1.
7. **Executar os roteiros:** `docs/HOMOLOGACAO_FILA_92.md` (A→B→C com navegadores fechados) e `docs/ROTEIRO_HOMOLOGACAO_FRENTES_89_93_103.md` (quatro perfis, VNT/reserva nova, dispositivos), registrando o bloco de evidência em cada issue.
8. **Ao terminar:** `cron.unschedule(...)`, e pause ou apague o projeto.

## Variante B: roteiro histórico (não autorizado para a V1)
O fluxo abaixo descreve um ensaio anterior. **Não copie produção para a V1.** O teste atual usa somente banco vazio e dados fictícios.
Reproduz o caminho real de atualização (ledger só com 39 a 42, migrations 01 a 38 aplicadas à mão, assinatura legada de 5 args):
1. Faça o dump do projeto existente (comando no fim de `docs/HOMOLOGACAO_MIGRACOES_88.md`, seção Backup).
2. Crie um projeto **novo e vazio**, restaure o dump nele (`pg_restore --no-owner -d "<URL do novo>" arquivo.dump`) e confira com `docs/CONSULTA_DERIVA_ANTES_DE_APLICAR.sql` que o estado é o mesmo do original.
3. **Nesta variante NÃO use `supabase db push`** (o ledger copiado só tem 39 a 42 e a CLI tentaria reaplicar 01 a 38). Aplique **só** as migrations da ordem do roteiro #88, uma por vez, pelo SQL Editor, e confira a verificação de cada uma.
4. Os dados copiados são os do projeto atual (contas fictícias de teste, segundo os registros das issues): confirme que não há dados pessoais reais antes de copiar.
Na variante A (projeto vazio) o `supabase db push` é o caminho; na variante B nunca.

## Aplicar a cadeia com o script de ensaio (em vez de colar arquivo por arquivo)
Com o banco isolado pronto (variante A: projeto vazio com as migrations 01 a 42 já aplicadas; variante B: cópia restaurada), rode, da raiz do repositório na branch da #303:
```bash
DATABASE_URL='postgresql://postgres:<senha>@db.<REF_DO_PROJETO_ISOLADO>.supabase.co:5432/postgres' CONFIRM_ISOLATED=sim bash scripts/rehearse-chain.sh
```
O script **recusa** a URL do projeto atual (`qadkqjfmmnxvovyyhqxw`) e exige `CONFIRM_ISOLATED=sim`; **recusa** se o D7 achar função `DESCONHECIDA`; aplica as migrations **na ordem segura**, uma por vez (cada uma é uma transação), confere a verificação de cada passo e **para no primeiro erro mostrando a mensagem exata** (copie-a para a issue #88). Ao final confere que `anon` não executa nenhuma RPC de reserva e que **nada foi agendado** no `pg_cron`. Ele não usa `supabase db push`.
Testado em banco descartável com o estado real do projeto (`scripts/test-rehearse-chain.sh`): passa no caminho feliz, recusa função com ajuste manual antes de aplicar qualquer coisa e para no primeiro erro sem deixar migration pela metade.

## Quem executa o E2E
Sessões de Aluno, Instrutor e Admin são feitas por pessoas (ou por um navegador automatizado) com as contas do passo 4, em navegadores separados.
O ambiente de automação do Claude **não** alcança `*.supabase.co` (`curl: (56) CONNECT tunnel failed, response 403`); se o responsável quiser que ele rode o app e um navegador automatizado
contra o projeto isolado, é preciso liberar o host do projeto novo na rede do ambiente (ação do responsável, com aprovação) e fornecer as credenciais **das contas fictícias** de forma segura.
