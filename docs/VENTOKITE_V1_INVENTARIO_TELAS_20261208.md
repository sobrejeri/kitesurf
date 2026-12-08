# VentoKite V1 · inventário de navegação (#100)

Inventário do código da [revisão publicada](https://github.com/sobrejeri/kitesurf/commit/2c7377dbd7a052377e738a9121a5ab91035e9795), em 08/12/2026. Foram lidos os arquivos `page.tsx` de `src/app`: **193 rotas de página**, incluindo públicas, acesso e Business. Colchetes indicam rota dinâmica, não uma quantidade de páginas abertas no navegador. Isso não valida menu, renderização, permissões, responsividade, Safari ou PWA.

| Papel | Rotas encontradas | Business/empresa excluídas do primeiro lançamento |
| --- | ---: | ---: |
| aluno | 22 | 2 |
| instrutor | 27 | 2 |
| admin | 124 | 93 |
| afiliado | 13 | 2 |

A classificação de Business separa os prefixos próprios da vitrine e as telas de empresa. V1 mantém Aluno, Instrutor, Admin e Afiliado/Pousada; Business e Laboratório 3D ficam fora da liberação atual. Transporte segue como adicional ligado ao instrutor/reserva, conforme o escopo registrado em [#99](https://github.com/sobrejeri/kitesurf/issues/99) e no [perfil de veículo](SUPPORT_VEHICLE_PROFILE_99.md). Não há decisão de lançar frota autônoma nessa versão. O inventário não ativa nem desativa rota.

## Rotas ordenadas

| Rota | Classificação de escopo |
| --- | --- |
| `/admin/afiliados/[id]` | Operação V1: conferir na homologação |
| `/admin/afiliados` | Operação V1: conferir na homologação |
| `/admin/agenda` | Operação V1: conferir na homologação |
| `/admin/atendimento` | Operação V1: conferir na homologação |
| `/admin/auditoria` | Operação V1: conferir na homologação |
| `/admin/aula-teste` | Operação V1: conferir na homologação |
| `/admin/avisos` | Operação V1: conferir na homologação |
| `/admin/central` | Operação V1: conferir na homologação |
| `/admin/configuracoes` | Operação V1: conferir na homologação |
| `/admin/distribuicao` | Operação V1: conferir na homologação |
| `/admin/documentos` | Operação V1: conferir na homologação |
| `/admin/empresas/[companyId]/pagamentos` | Business/vitrine: fora da V1 |
| `/admin/empresas` | Business/vitrine: fora da V1 |
| `/admin/equipe` | Operação V1: conferir na homologação |
| `/admin/estrutura` | Operação V1: conferir na homologação |
| `/admin/financeiro` | Operação V1: conferir na homologação |
| `/admin/indicadores` | Operação V1: conferir na homologação |
| `/admin/instrutores/[id]` | Operação V1: conferir na homologação |
| `/admin/instrutores` | Operação V1: conferir na homologação |
| `/admin/ocorrencias` | Operação V1: conferir na homologação |
| `/admin/politicas` | Operação V1: conferir na homologação |
| `/admin/pontos` | Operação V1: conferir na homologação |
| `/admin/praias` | Operação V1: conferir na homologação |
| `/admin/protege-homologacao` | Operação de homologação |
| `/admin/regras` | Operação V1: conferir na homologação |
| `/admin/reservas/[id]` | Operação V1: conferir na homologação |
| `/admin/reservas` | Operação V1: conferir na homologação |
| `/admin/transporte` | Operação V1: conferir na homologação |
| `/admin/visao` | Operação V1: conferir na homologação |
| `/admin/business/afiliados/campanhas` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados/comissoes` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados/historico` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados/relatorios` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados/selecao` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados/solicitacoes` | Business/vitrine: fora da V1 |
| `/admin/business/afiliados/vinculados` | Business/vitrine: fora da V1 |
| `/admin/business/agenda` | Business/vitrine: fora da V1 |
| `/admin/business/auditoria` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/abrir` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/comprovantes` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/configuracoes` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/fechamentos/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/fechamentos` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/fechar` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/movimentacoes/nova` | Business/vitrine: fora da V1 |
| `/admin/business/caixa/movimentacoes` | Business/vitrine: fora da V1 |
| `/admin/business/caixa` | Business/vitrine: fora da V1 |
| `/admin/business/cargos` | Business/vitrine: fora da V1 |
| `/admin/business/consolidado` | Business/vitrine: fora da V1 |
| `/admin/business/empresa/cadastro` | Business/vitrine: fora da V1 |
| `/admin/business/empresa` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/alugueis` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/devolucoes` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/equipamentos/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/equipamentos/novo` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/equipamentos` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/manutencao` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/movimentacoes/nova` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/movimentacoes` | Business/vitrine: fora da V1 |
| `/admin/business/estoque` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/produtos/novo` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/produtos` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/relatorios` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/transferencias` | Business/vitrine: fora da V1 |
| `/admin/business/estoque/unidades` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/comissoes` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/comprovantes/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/comprovantes` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/despesas` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/fechamento` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/pagamentos` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/pagar` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/receber` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/receitas` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/relatorios/consolidado` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/relatorios/funcionarios` | Business/vitrine: fora da V1 |
| `/admin/business/financeiro/relatorios/unidades` | Business/vitrine: fora da V1 |
| `/admin/business/funcionarios/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/funcionarios/convidar` | Business/vitrine: fora da V1 |
| `/admin/business/funcionarios` | Business/vitrine: fora da V1 |
| `/admin/business/funcionarios/vinculos` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/[id]/comissao` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/convidar` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/desempenho` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/disponibilidade` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/distribuicao` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/fila` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/historico` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores` | Business/vitrine: fora da V1 |
| `/admin/business/instrutores/vinculo` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/cupons` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/pedidos/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/pedidos` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/personalizar` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine/alugueis` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine/aulas/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine/carrinho` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine/catalogo` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine/produtos/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/lojinha/vitrine/resumo` | Business/vitrine: fora da V1 |
| `/admin/business/pacotes` | Business/vitrine: fora da V1 |
| `/admin/business` | Business/vitrine: fora da V1 |
| `/admin/business/permissoes` | Business/vitrine: fora da V1 |
| `/admin/business/precos` | Business/vitrine: fora da V1 |
| `/admin/business/relatorios` | Business/vitrine: fora da V1 |
| `/admin/business/reservas/[id]/comprovante` | Business/vitrine: fora da V1 |
| `/admin/business/reservas/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/reservas/nova` | Business/vitrine: fora da V1 |
| `/admin/business/reservas` | Business/vitrine: fora da V1 |
| `/admin/business/servicos/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/servicos/novo` | Business/vitrine: fora da V1 |
| `/admin/business/servicos` | Business/vitrine: fora da V1 |
| `/admin/business/unidades/[id]` | Business/vitrine: fora da V1 |
| `/admin/business/unidades/nova` | Business/vitrine: fora da V1 |
| `/admin/business/unidades` | Business/vitrine: fora da V1 |
| `/admin/entrar` | Acesso/recuperação |
| `/admin/recuperar` | Acesso/recuperação |
| `/admin/redefinir` | Acesso/recuperação |
| `/admin/verificacao` | Acesso/recuperação |
| `/afiliado/cadastro` | Operação V1: conferir na homologação |
| `/afiliado/central` | Operação V1: conferir na homologação |
| `/afiliado/divulgacao` | Operação V1: conferir na homologação |
| `/afiliado/empresa/[companyId]/pagamentos` | Business/vitrine: fora da V1 |
| `/afiliado/empresa` | Business/vitrine: fora da V1 |
| `/afiliado/indicacoes` | Operação V1: conferir na homologação |
| `/afiliado/inicio` | Operação V1: conferir na homologação |
| `/afiliado/perfil` | Operação V1: conferir na homologação |
| `/afiliado/criar-conta` | Acesso/recuperação |
| `/afiliado/entrar` | Acesso/recuperação |
| `/afiliado/recuperar` | Acesso/recuperação |
| `/afiliado/redefinir` | Acesso/recuperação |
| `/afiliado/verificacao` | Acesso/recuperação |
| `/aluno/acesso` | Operação V1: conferir na homologação |
| `/aluno/atendimento/[id]` | Operação V1: conferir na homologação |
| `/aluno/atendimento` | Operação V1: conferir na homologação |
| `/aluno/aulas` | Operação V1: conferir na homologação |
| `/aluno/avisos` | Operação V1: conferir na homologação |
| `/aluno/central` | Operação V1: conferir na homologação |
| `/aluno/conta` | Operação V1: conferir na homologação |
| `/aluno/empresa/[companyId]/pagamentos` | Business/vitrine: fora da V1 |
| `/aluno/empresa` | Business/vitrine: fora da V1 |
| `/aluno/evolucao` | Operação V1: conferir na homologação |
| `/aluno/inicio` | Operação V1: conferir na homologação |
| `/aluno/ocorrencias` | Operação V1: conferir na homologação |
| `/aluno/pedidos` | Operação V1: conferir na homologação |
| `/aluno/politicas` | Operação V1: conferir na homologação |
| `/aluno/reserva/[id]` | Operação V1: conferir na homologação |
| `/aluno/reservar` | Operação V1: conferir na homologação |
| `/aluno/solicitacao/[id]` | Operação V1: conferir na homologação |
| `/aluno/criar-conta` | Acesso/recuperação |
| `/aluno/entrar` | Acesso/recuperação |
| `/aluno/recuperar` | Acesso/recuperação |
| `/aluno/redefinir` | Acesso/recuperação |
| `/aluno/verificacao` | Acesso/recuperação |
| `/cadastro` | Operação V1: conferir na homologação |
| `/configuracao` | Operação V1: conferir na homologação |
| `/entrar` | Acesso/recuperação |
| `/escola/[slug]` | Business/vitrine: fora da V1 |
| `/escola` | Business/vitrine: fora da V1 |
| `/escola/pedido/[number]` | Business/vitrine: fora da V1 |
| `/instrutor/agenda` | Operação V1: conferir na homologação |
| `/instrutor/atendimento/[id]` | Operação V1: conferir na homologação |
| `/instrutor/atendimento` | Operação V1: conferir na homologação |
| `/instrutor/aula` | Operação V1: conferir na homologação |
| `/instrutor/avaliacoes` | Operação V1: conferir na homologação |
| `/instrutor/avisos` | Operação V1: conferir na homologação |
| `/instrutor/cadastro` | Operação V1: conferir na homologação |
| `/instrutor/central` | Operação V1: conferir na homologação |
| `/instrutor/checkin` | Operação V1: conferir na homologação |
| `/instrutor/disponibilidade` | Operação V1: conferir na homologação |
| `/instrutor/documentos` | Operação V1: conferir na homologação |
| `/instrutor/empresa/[companyId]/pagamentos` | Business/vitrine: fora da V1 |
| `/instrutor/empresa` | Business/vitrine: fora da V1 |
| `/instrutor/fila` | Operação V1: conferir na homologação |
| `/instrutor/financeiro` | Operação V1: conferir na homologação |
| `/instrutor/financeiro/recebimentos` | Operação V1: conferir na homologação |
| `/instrutor/hoje` | Operação V1: conferir na homologação |
| `/instrutor/ocorrencias` | Operação V1: conferir na homologação |
| `/instrutor/perfil` | Operação V1: conferir na homologação |
| `/instrutor/politicas` | Operação V1: conferir na homologação |
| `/instrutor/pontos` | Operação V1: conferir na homologação |
| `/instrutor/solicitacao` | Operação V1: conferir na homologação |
| `/instrutor/criar-conta` | Acesso/recuperação |
| `/instrutor/entrar` | Acesso/recuperação |
| `/instrutor/recuperar` | Acesso/recuperação |
| `/instrutor/redefinir` | Acesso/recuperação |
| `/instrutor/verificacao` | Acesso/recuperação |
| `/` | Operação V1: conferir na homologação |
