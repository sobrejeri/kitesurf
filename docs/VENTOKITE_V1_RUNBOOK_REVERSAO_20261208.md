# VentoKite V1 · operação e reversão de publicação (#87)

Registro administrativo em 08/12/2026. **Nenhum deploy, alteração de configuração ou rollback executado.** O procedimento não é evidência de restauração testada.

| Ponto | Linha de base |
| --- | --- |
| Render ativo | [Deploy live](https://dashboard.render.com/web/srv-dbifnnks728c73f50arg/deploys/dep-dc6dkhm0tbcc73f67k5g), SHA [`2c7377dbd7a052377e738a9121a5ab91035e9795`](https://github.com/sobrejeri/kitesurf/commit/2c7377dbd7a052377e738a9121a5ab91035e9795) |
| Ramo e atualização | `claude/cool-ride-x47z5c`; publicação automática consta como ativa. |
| Revisão anterior | `df380e6f8f65ae32cf425709d138cefe135e62c3`, apontador de histórico, **não seleção automática** de rollback. |
| Healthcheck ativo | `/api/version`. O arquivo `render.yaml` ainda declara `/aluno/inicio`; não sincronizar a configuração sem revisão. |
| Escopo da estreia | Business e laboratório 3D separados da V1; pagamentos reais não serão ativados antes da homologação específica. |

### Quando precisar reverter

1. Registrar impacto, serviço, SHA que falhou, deploy anterior e responsável. Suspender nova publicação na janela com autorização. Não executar a reversão da API por tentativa ou durante uma migração não conciliada.
2. Escolher no histórico do Render o último deploy comprovadamente estável **e compatível com o banco atual**. Conferir mudanças de esquema, configuração, valores protegidos e ausência de reativação involuntária de Business ou pagamentos. Se houver dúvida sobre compatibilidade, não reverter o banco automaticamente.
3. Com autorização, usar **Deploys → Rollback** no deploy escolhido conforme a [documentação oficial do Render](https://render.com/docs/rollbacks). O painel desliga a publicação automática ao fazer rollback. Só religar após corrigir e revisar a branch de produção.
4. Na janela de homologação, conferir versão publicada, resposta do healthcheck e login/rota inicial por perfil; checar cache do PWA no iPhone separadamente. Guardar evidência do SHA e da janela. Não executar cobrança para comprovar recuperação.

Reverter o aplicativo não restaura Supabase, arquivos ou configurações de terceiros. A revisão do inventário do banco e um ensaio de recuperação continuam pendentes.
