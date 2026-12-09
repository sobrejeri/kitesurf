# VentoKite V1 — Mercado Pago exclusivo

Substitui o checkout de aulas do rascunho anterior. Pix e crédito à vista, sem parcelamento e sem fallback. Fora da homologação o checkout permanece desligado. O botão de confirmar aula sem cobrança continua sendo apenas validação. Nenhuma configuração do gateway ou projeto remoto foi alterada.

## Homologação

1. Isolar o Supabase e a origem HTTPS da V1; configurar aplicação, conta vendedora e comprador de teste do Mercado Pago. Incluir `VENTO_MP_MODE=sandbox` e as demais variáveis de `.env.example` no servidor; não usar segredos de produção.
2. No Dashboard do Mercado Pago, habilitar notificações de **Pagamentos** e assinatura no callback `/api/mercadopago/webhook`. A confirmação exige consulta de pagamento e pedido autenticados, vínculo com a preferência, valor em BRL, conta recebedora esperada e pagamento de teste. A preferência é criada uma vez por reserva fictícia; falhas inconclusivas não geram outra tentativa.
3. Verificar o retorno e o host efetivos de teste, a lista de meios mostrada na conta, Pix e cartão 1x, atraso, recusa e repetição. O Checkout Pro exclui categorias e o backend só aceita Pix/crédito 1x; a oferta real disponível no provedor ainda precisa ser comprovada. Um pagamento no sandbox não confirma aula nem gera repasse.
4. Antes de liberar dinheiro real, alinhar duração do Pix com a agenda, fechar conciliação e exceções (incluindo estornos), homologar a operação e obter aprovação de ativação. O código deste rascunho não aceita modo live e não habilita split ou transferência automática.

Referências: [meios de pagamento](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/additional-settings/payment-methods) e [webhooks](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications).
