# Checkout VentoKite V1 — Pagar.me

O botão no voucher abre o checkout hospedado Pagar.me. O VentoKite não coleta
número de cartão, CVV ou documento para a cobrança. Oferece Pix e crédito em
1x ou até 3x por padrão, com o mesmo total da reserva. O limite é configurável
(1 a 12, dependente da conta; piso interno de R$ 10 por parcela quando há mais
de uma parcela). Não há split ou repasse automático neste lote.

## Preparação e sandbox oficial

- Aplicar e validar a nova migration em banco **isolado**. Não executar
  migrations legadas nem alterar o banco de produção nesta etapa.
- No serviço de homologação, definir `VENTO_PAGARME_MODE=sandbox` e
  `VENTO_PAGARME_LIVE_ENABLED=false`. Configurar `PAGARME_SECRET_KEY` com
  a chave **de teste** e `SUPABASE_SERVICE_ROLE_KEY` do projeto isolado.
  Somente variáveis secretas do servidor, nunca no Git/chat ou com
  prefixo público.
- Gerar uma credencial aleatória exclusiva de webhook com pelo menos 32
  caracteres de alta entropia. Configurar `PAGARME_WEBHOOK_TOKEN` no servidor
  e o evento `order.paid` no painel da mesma conta, para
  `https://<host>/api/pagarme/webhook/<token>`. Tratar a URL como segredo,
  proteger/restringir logs de acesso que a contenham e rotacionar em caso de
  exposição.
- Testar Pix, crédito em 1x e parcelado usando apenas dados de teste. Comparar
  o `order_code` criado no Link com o `code` retornado por GET /orders na
  mesma conta e verificar o host do sandbox, quantidade de parcelas, valor,
  recebimento do webhook e replay. O sandbox registra os recibos sem confirmar
  aulas nem alterar a fila de instrutores.
- Os testes locais usam respostas simuladas, não substituem essa bateria.

## Liberação comercial (separada e não executada)

O modo padrão é `off`. Chave de produção sozinha não habilita a cobrança.
Depois de homologar, usar `VENTO_PAGARME_MODE=live`, a credencial live,
`VENTO_PAGARME_LIVE_ENABLED=true` e habilitar o controle
`vento_checkout_gate.live_enabled` no banco correto em mudança controlada.
O aplicativo não oferece endpoint para alterar essa proteção.
Em caso de incidente, desabilitar criação de links sem remover a configuração
de leitura dos webhooks até conciliar as tentativas em aberto.

Cada reserva tem no máximo uma tentativa por modo. Timeout na criação vai
para revisão sem gerar outro link. O link expira dois minutos antes da
retenção da reserva. Recebimento fora da janela, reserva alterada ou
incompatibilidade encaminha o caso para conciliação, não confirma a aula
nem estorna automaticamente. O webhook é apenas um aviso: o servidor
reconsulta o pedido usando a credencial privada e confere referência, BRL,
valor, cobrança paga e forma de pagamento antes de registrar. Reentrega da
mesma cobrança não duplica confirmação ou volta do instrutor para a fila.

Antes de disponibilizar para clientes, confirmar a política de estornos,
o procedimento de conciliação das linhas `review` no painel Pagar.me e o
escopo de repasses. O Checkout Link não oferece split Pix; se split Pix for
obrigatório, revisar a integração de Pedidos/Cobranças separadamente.
Não configurar cobrança/repasse real como parte de homologação.

Fontes: [Link v5](https://docs.pagar.me/reference/criar-link),
[Webhooks](https://docs.pagar.me/docs/webhooks),
[Autenticação](https://docs.pagar.me/reference/autentica%C3%A7%C3%A3o-2).

## Conciliação de recebíveis em leitura

Separação entre **pagamento capturado**, **recebível registrado** e **saldo
liberado no Pagar.me**, seguindo o piloto do Turiva sem reutilizar as contas.
O último estado não comprova depósito bancário.

- `VENTO_PAGARME_SUPABASE_PROJECT_REF` precisa coincidir com a URL Supabase
  do serviço. Sandbox recusa os projetos conhecidos de produção/Turiva;
  o modo live recusa qualquer projeto diferente do VentoKite oficial.
- Para a conferência financeira, guardar `VENTO_PAGARME_RECIPIENT_ID` da
  conta **do VentoKite** no servidor. Não copiar recebedor, chave ou webhook
  do Turiva, nem habilitar split.
- No ambiente autorizado, executar
  `node --experimental-strip-types scripts/reconcile-vento-pagarme-readonly.mjs <referência-do-checkout>`.
  A ferramenta só consulta o pedido já registrado e os recebíveis da mesma
  cobrança, sem filtrar pelo recebedor antecipadamente (para detectar
  destinatários indevidos). Imprime apenas o resultado resumido.
- `awaiting_receivable` não autoriza reemitir. `review` exige checar
  a divergência no painel oficial. Nenhum desses estados dispara cobrança,
  alteração da reserva, estorno, transferência ou repasse.

Fonte: [Consulta de recebíveis do Pagar.me](https://docs.pagar.me/reference/retornando-receb%C3%ADveis).

## Verificação antes de abrir o sandbox

No servidor isolado, rode
`node --experimental-strip-types scripts/preflight-vento-pagarme-sandbox.mjs`.
O comando nunca gera link ou pedido; confere a separação dos projetos, a flag
real desligada, a estrutura do banco e o recebedor de teste do VentoKite. O
relatório informa nomes de variáveis, nunca seus valores. Um resultado
`ready_for_official_sandbox_test` indica que já é possível testar Pix, cartão
à vista e parcelado com os meios oficiais de teste do Pagar.me. Não equivale
a aprovação dos três pagamentos nem autoriza deploy comercial.
