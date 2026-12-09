# VentoKite V1 — Mercado Pago exclusivo

Substitui o checkout de aulas do rascunho anterior. Pix e crédito à vista, sem parcelamento e sem fallback. Fora da homologação o checkout permanece desligado. O botão de confirmar aula sem cobrança continua sendo apenas validação. Nenhuma configuração do gateway ou projeto remoto foi alterada.

## Homologação

1. Isolar o Supabase e a origem HTTPS da V1; configurar aplicação, conta vendedora e comprador de teste do Mercado Pago. Incluir `VENTO_MP_MODE=sandbox` e as demais variáveis de `.env.example` no servidor; não usar segredos de produção.
2. No Dashboard do Mercado Pago, habilitar notificações de **Pagamentos** e assinatura no callback `/api/mercadopago/webhook`. A confirmação exige consulta de pagamento e pedido autenticados, vínculo com a preferência, valor em BRL, conta recebedora esperada e pagamento de teste. A preferência é criada uma vez por reserva fictícia; falhas inconclusivas não geram outra tentativa.
3. Verificar o retorno e o host efetivos de teste, a lista de meios mostrada na conta, Pix e cartão 1x, atraso, recusa e repetição. O Checkout Pro exclui categorias e o backend só aceita Pix/crédito 1x; a oferta real disponível no provedor ainda precisa ser comprovada. Um pagamento no sandbox não confirma aula nem gera repasse.
4. Antes de liberar dinheiro real, alinhar duração do Pix com a agenda, fechar conciliação e exceções (incluindo estornos), homologar a operação e obter aprovação de ativação. O código deste rascunho não aceita modo live e não habilita split ou transferência automática.

Referências: [meios de pagamento](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/additional-settings/payment-methods) e [webhooks](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications).

## Como o titular vai autorizar a conta

- Só use a homologação privada, com um projeto de banco próprio e origem HTTPS diferente de produção. Configure os segredos no servidor: `VENTO_MP_CLIENT_ID`, `VENTO_MP_CLIENT_SECRET`, `VENTO_MP_OAUTH_ENCRYPTION_KEY` (32 bytes distintos em hexadecimal), `VENTO_MP_TEST_COLLECTOR_ID`, `VENTO_MP_TEST_SUPABASE_URL`, `VENTO_MP_TEST_ORIGIN` e a chave service role **deste projeto**. Configure PKCE S256 e a Redirect URL exata `<origem>/admin/mercado-pago/callback` na aplicação de homologação do Mercado Pago.
- Aplique as migrações de checkout e OAuth no banco isolado. Ligue só `VENTO_MP_OAUTH_ENABLED=true`, mantendo `VENTO_MP_MODE=off`. Em **Admin → /admin/mercado-pago**, após entrar com o autenticador, clique em **Autorizar no Mercado Pago** e faça o login no próprio provedor com a conta de teste. O retorno exige a sessão do Admin, o mesmo navegador e um código de uso único válido por cinco minutos. A aplicação aceita somente o recebedor de teste previsto. Não registre a query do callback nos logs do proxy.
- A tela exibe apenas se existe um vínculo de teste válido. O token é criptografado e não vai para a interface; não enviamos senhas, tokens ou códigos pelo chat. Não guardamos refresh token: ao vencer ou trocar de conta de teste, reconecte pelo Admin. Trocar a chave de criptografia também exige reconectar.
- Só em outra etapa, com webhook e cenário de teste aprovados, use `VENTO_MP_MODE=sandbox`. Produção, cartões reais, split e repasses continuam bloqueados. Ligar a autorização não habilita nem mesmo a emissão de teste por si só.

[Referência oficial de OAuth e PKCE](https://www.mercadopago.com.br/developers/pt/docs/security/oauth/creation).
