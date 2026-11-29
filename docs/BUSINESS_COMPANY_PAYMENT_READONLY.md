# Consulta financeira real da empresa

Integração de homologação sobre o workspace real da PR #297 e os comprovantes da PR #398. Não altera a área demonstrativa `/admin/business`. Cada área tem uma rota própria de consulta: `empresa/[companyId]/pagamentos` em Aluno, Instrutor e Afiliado, e `empresas/[companyId]/pagamentos` no Admin.

CORE e PAYMENTS continuam desligados por padrão. A consulta verifica a sessão atual, o acesso à empresa retornado pelo workspace e `finance.reports` pela função de autorização existente. Membro de equipe sem permissão financeira não recebe dados. Admin exige sessão AAL2 e usa a política de supervisão já existente no banco. A consulta filtra pela empresa antes de limitar e verifica a empresa novamente no resultado; nunca usa demonstração como fallback.

A lista retorna referência, valor, forma, data e situação. Não consulta perfil ou dados pessoais do instrutor sem autorização adicional. Downloads dependem também da flag de comprovantes e usam a sessão da área atual; a rota privada confere a permissão novamente. O link pode não ter arquivo enquanto a escola não enviá-lo.

A supervisão Admin AAL2 permite consultar os registros, mas não concede acesso global a arquivos privados. O link de download só aparece se a conta também tiver permissão financeira na empresa, conforme a política atual do Storage.

O workspace permite anexar comprovantes a pagamentos existentes, em seção expansível por registro, quando a flag de comprovantes está ativa e a conta possui `finance.edit`. A leitura de relatórios e a supervisão Admin não concedem edição. Pagamentos anulados não exibem o formulário. A rota POST e a política do Storage repetem a autorização; arquivos existentes não são substituídos. Depois do sucesso, o formulário mostra confirmação e download. Cliques simultâneos são bloqueados antes da atualização visual.

Não há gravação de pagamentos, RPC nova, migração nova ou ativação. Antes de liberar, homologar as dependências e o Storage em ambiente apropriado, conferir permissões reais por perfil, concluir a identificação/autorização dos instrutores e o procedimento para corrigir comprovantes enviados por engano. Testes locais são simulados e não comprovam que o banco remoto está pronto.


Validação local desta integração: `node scripts/test-company-payment-readonly.mjs`, `node scripts/test-business-receipt-upload.mjs`, `node scripts/test-payment-receipt-form.mjs` e `node scripts/test-instructor-company-payments.mjs`. Os testes verificam as quatro áreas, permissão de relatório sem edição, falha de autorização, pagamento anulado, flags desligadas, envio simultâneo, resposta de sucesso e falha. São testes com dependências simuladas; não substituem teste visual ou sessão real do Supabase.
