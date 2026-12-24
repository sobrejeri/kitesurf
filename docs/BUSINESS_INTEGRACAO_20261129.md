# Integração Business — 29/11/2026

## Código consolidado

Base principal: `2014c6b` (`claude/cool-ride-x47z5c`). Integra as sete fases Business da #297, a consulta financeira #405, os comprovantes #412, as correções de pedido #401/#406, o aviso térmico #393 e o Excel #411. Preserva os testes, flags e correções da principal, incluindo push, veículos, datas e navegação móvel. As telas `/admin/business` ainda usam dados de demonstração; os workspaces de empresas e a consulta de pagamentos têm DAL autenticado.

A vitrine passa a exigir CORE e PUBLIC_STORE explicitamente ativos, tanto nas leituras quanto nas ações do servidor. Layout desativado informa indisponibilidade; chamadas diretas de ações também são bloqueadas antes de cookies/Auth/RPC. CORE, PAYMENTS, RECEIPTS e PUBLIC_STORE permanecem desligados por padrão. Nenhum checkout ou repasse automático ativado.

## Validação local

- TypeScript, lint e build aprovados.
- 99 scripts de regressão do workflow executados: 97 passaram inicialmente; dois falharam pela data fixa do teste de remarcação, cuja janela de 72h expirou. Relógio do teste estabilizado em 20/11/2026; os dois scripts foram reexecutados e passaram. Código de remarcação não alterado.
- As sete suítes SQL Business passaram ao aplicar a cadeia de migrations em PostgreSQL 17 descartável, junto aos testes SQL da plataforma.
- Corridas Business passaram: estoque 30 vendas/10 itens; caixa 10 aberturas/1 sessão e seis rodadas concorrentes de fechamento; cupom 20 pedidos/5 usos; pagamentos externos 20 tentativas/10 registros devidos; pedidos públicos 20 tentativas/3 aceites pelo limite horário.
- Este executor recusa sockets Unix. Os testes locais usaram PostgreSQL em loopback TCP, com bancos descartáveis e sem conexão remota. As corridas Business tiveram apenas o transporte local adaptado em cópias temporárias dos scripts. O roteiro completo original `test-db.sh` não concluiu: parou ao iniciar um cluster secundário por socket Unix. O CI deve executar o roteiro original, incluindo ensaios de upgrade/recuperação e preflight negativo. Não confundir esta evidência parcial com execução completa do roteiro.
- Teste visual e teste autenticado de Storage real ainda pendentes.

## Banco real — consulta somente leitura

Projeto `kitesurf` (`qadkqjfmmnxvovyyhqxw`) confirmado ativo. `companies`, `company_units`, `company_instructor_payments` e `public_store_list()` não existem no destino. Ledger consultado: 12 migrations, com nomes/timestamps diferentes do histórico inicial do repositório; nenhuma fase Business registrada.

Nenhum DDL/DML, alteração de flags ou aplicação remota nesta integração. Antes de ativar Business: validar recuperação, conciliar o baseline real (incluindo CPF/CNPJ, MFA e funções de agenda), ensaiar as sete fases e Storage em destino isolado compatível, aplicar apenas migrations conciliadas e homologar sessões e permissões. Não executar `db push` em lote.

## Entrega

A PR consolida o código para a branch principal. A liberação funcional continua dependente da preparação do banco e dos testes autenticados. PRs antigas permanecem como referência até confirmar a integração, sem fechamento automático.
