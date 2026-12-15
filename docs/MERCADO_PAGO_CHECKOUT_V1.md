# VentoKite V1 — Mercado Pago exclusivo

Substitui o checkout de aulas do rascunho anterior. Pix e crédito à vista, sem parcelamento e sem fallback. Fora da homologação o checkout permanece desligado. O botão de confirmar aula sem cobrança continua sendo apenas validação. Nenhuma configuração do gateway ou projeto remoto foi alterada.

## Homologação

1. Isolar o Supabase e a origem HTTPS da V1; configurar aplicação, conta vendedora e comprador de teste do Mercado Pago. Manter `VENTO_MP_MODE=off` até validar a autorização; usar as variáveis de `.env.example` apenas no servidor e nunca usar segredos de produção.
2. No Dashboard do Mercado Pago, habilitar notificações de **Pagamentos** e assinatura no callback `/api/mercadopago/webhook`. A confirmação exige consulta de pagamento e pedido autenticados, vínculo com a preferência, valor em BRL, conta recebedora esperada e pagamento de teste. A preferência é criada uma vez por reserva fictícia; falhas inconclusivas não geram outra tentativa.
3. Verificar o retorno e o host efetivos de teste, a lista de meios mostrada na conta, Pix e cartão 1x, atraso, recusa e repetição. O Checkout Pro exclui categorias e o backend só aceita Pix/crédito 1x; a oferta real disponível no provedor ainda precisa ser comprovada. Um pagamento no sandbox não confirma aula nem gera repasse.
4. Antes de liberar dinheiro real, alinhar duração do Pix com a agenda, fechar conciliação e exceções (incluindo estornos), homologar a operação e obter aprovação de ativação. O código deste rascunho não aceita modo live e não habilita split ou transferência automática.

Referências: [meios de pagamento](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/additional-settings/payment-methods) e [webhooks](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications).

## Como o titular vai autorizar a conta

- Só use a homologação privada, com um projeto de banco próprio e origem HTTPS diferente de produção. Configure os segredos no servidor: `VENTO_MP_CLIENT_ID`, `VENTO_MP_CLIENT_SECRET`, `VENTO_MP_OAUTH_ENCRYPTION_KEY` (32 bytes distintos em hexadecimal), `VENTO_MP_TEST_COLLECTOR_ID`, `VENTO_MP_TEST_SUPABASE_URL`, `VENTO_MP_TEST_ORIGIN` e a chave service role **deste projeto**. Configure PKCE S256 e a Redirect URL exata `<origem>/admin/mercado-pago/callback` na aplicação de homologação do Mercado Pago.
- Aplique as migrações de checkout e OAuth no banco isolado. Ligue só `VENTO_MP_OAUTH_ENABLED=true`, mantendo `VENTO_MP_MODE=off`. Em **Admin → Configurações → Conectar Mercado Pago (teste)**, após entrar com o autenticador, clique em **Autorizar no Mercado Pago** e faça o login no próprio provedor com a conta de teste. O retorno exige a sessão do Admin, o mesmo navegador e um código de uso único válido por cinco minutos. A aplicação aceita somente o recebedor de teste previsto. Não registre a query do callback nos logs do proxy.
- A tela exibe apenas se existe um vínculo de teste válido. O token é criptografado e não vai para a interface; não enviamos senhas, tokens ou códigos pelo chat. Não guardamos refresh token: ao vencer ou trocar de conta de teste, reconecte pelo Admin. Trocar a chave de criptografia também exige reconectar.
- Só em outra etapa, com webhook e cenário de teste aprovados, use `VENTO_MP_MODE=sandbox` somente na homologação. O valor `VENTO_MP_TEST_SUPABASE_URL` deve ser a origem HTTPS exata do projeto isolado, sem barra final. Produção, cartões reais, split e repasses continuam bloqueados. Ligar a autorização não habilita nem mesmo a emissão de teste por si só.

[Referência oficial de OAuth e PKCE](https://www.mercadopago.com.br/developers/pt/docs/security/oauth/creation).

## Critérios de aceite antes de entregar o link

| Etapa | Resultado esperado |
| --- | --- |
| Ambiente isolado e sem cobrança | HTTPS, banco exclusivo, Admin fictício com autenticador e `VENTO_MP_MODE=off`. O atalho só aparece no ambiente de homologação configurado. |
| Autorização do titular | O titular conclui no Mercado Pago e volta ao mesmo navegador. O painel mostra **Conta de teste conectada**; checkout continua desligado. |
| Cartão 1x de teste | Checkout Pro mostra 1x; o provedor confirma a compra de teste. Conferir o pagamento e sua referência por consulta autenticada, independentemente do webhook. |
| Entrega da notificação | Usar o [simulador de notificações do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications). Uma compra com credenciais de teste não dispara webhook automaticamente. Registrar entrega e autenticação separadamente; o ID do simulador não comprova pagamento. |
| Conciliação controlada | Em ambiente isolado, vincular somente um pagamento de teste comprovado à preferência e à reserva por consulta autenticada. Repetições não criam segundo registro; eventos simulados sem pagamento correspondente não confirmam aula. |
| Pix de teste | No Checkout Pro por preferências, o [roteiro oficial do provedor](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/integration-test/test-purchases) prevê Pix pendente. Gerar a instrução testa emissão, não liquidação. Não pagar um QR de homologação com dinheiro real. |
| Exceções e encerramento | Nenhum evento pendente, duplicado ou incompatível confirma aula. Ao terminar, voltar ambos os controles para desligado. |

Se OAuth não retornar a credencial esperada ou o checkout mostrar métodos não previstos, não trocar para credenciais reais. Registrar o impedimento sem valores de credenciais nem códigos do callback.

### Infraestrutura de homologação

Use um serviço HTTPS e um projeto Supabase exclusivos, com dados artificiais, notificações externas desligadas e acesso Admin com MFA. Não reutilize um preview herdado de produção: confira separadamente URL, armazenamento, chaves, quotas e plano antes de criar recursos. Não execute merge na branch da produção para obter uma URL: o Render pode publicar automaticamente.

### Agenda e prazo na homologação

O checkout de teste só é criado se todos os encontros ativos estiverem no futuro e previstos na agenda, e a soma dos minutos corresponder à duração da reserva. A preferência expira no máximo oito minutos após a criação da reserva fictícia, ou no início do primeiro encontro, o que vier antes. Isso não certifica o vencimento bancário de um Pix nem habilita dinheiro real.

### Primeira publicação isolada (sem Mercado Pago conectado)

O arquivo separado `ops/render.vento-hml-bootstrap.yaml` é apenas um modelo inicial para um serviço novo, nunca para o serviço de produção. Antes de sincronizar, confirmar no Billing que o projeto Supabase separado e a cota Render não geram custo novo, verificar o nome do serviço, não importar grupos de produção e conferir as variáveis de origem e projeto. Desabilitar cadastro público e usar somente perfis autorizados, banco com dados fictícios e sem webhooks ou e-mails de produção. Não copiar dados de produção.

O verificador de configuração roda no build e na inicialização: exige as duas origens HTTPS explícitas, proíbe os alvos conhecidos de produção, exige checkout e OAuth desligados e recusa credenciais privilegiadas no arranque. Na inicialização, antes de oferecer login, o serviço verifica a URL do Auth isolado com a chave pública, sem usar credencial privilegiada e sem seguir redirecionamentos ([referência Supabase](https://supabase.com/docs/guides/getting-started/api-keys)). Isso não substitui o teste de login e MFA. Confirmar login Admin com MFA antes de preparar a etapa de autorização. A habilitação de OAuth é uma publicação separada nesse ambiente: configurar manualmente `VENTO_HML_PHASE=authorize`, `VENTO_MP_OAUTH_ENABLED=true` e as credenciais de homologação no servidor do serviço isolado. Manter `VENTO_MP_MODE=off` e não definir segredo de webhook. O arranque não permite autorização sem migrações e sem comprovar que a ligação ao banco de teste funciona e que a chave pública não lê a tabela protegida. A verificação consulta somente cabeçalhos da tabela, com limite zero, sem obter credenciais ou registros. Não sincronizar novamente o modelo de arranque enquanto a fase de autorização estiver em uso.

Referências: [Render Free](https://render.com/docs/free) e [limites e cobrança do Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase).
