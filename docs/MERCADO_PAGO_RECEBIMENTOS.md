# Recebimentos pelo Mercado Pago (Pix e cartão de crédito)

Tudo está pronto no código e **desligado**. O único passo que falta é colocar as credenciais no servidor.
Nada disso foi aplicado no banco nem publicado; a migration `20261228100000_mercadopago_live_receipts.sql` é nova e ainda não foi aplicada.

## O que o sistema faz

1. O aluno confirma a reserva e abre **Pagar com Pix ou cartão** (só aparece com o recebimento ligado e só para reserva real).
2. O servidor cria **uma** preferência no Mercado Pago por reserva, com o valor congelado da reserva (centavos inteiros). O cliente nunca envia valor.
3. O link vale 9 minutos após a reserva (a vaga fica retida por 10).
4. O Mercado Pago avisa pelo webhook assinado. O servidor consulta o pagamento e o pedido na API e confere conta recebedora, moeda, valor, forma (Pix ou crédito), parcelas, estorno zero e `live_mode` verdadeiro.
5. Se tudo confere, **na mesma transação** o checkout vira `paid`, a reserva vira `confirmed`, o instrutor vai ao fim da fila e a ação é auditada.
6. Dinheiro recebido nunca gera erro: pago fora do prazo, reserva cancelada, instrutor trocado ou regra da primeira compra com afiliado deixam o checkout em `review`, com o motivo, para tratamento manual (estorno pelo painel do Mercado Pago ou confirmação manual).

Não há split, repasse automático, boleto, débito nem saldo em conta. O pagamento aos instrutores continua fora desta etapa.

## Credenciais (só no servidor; nunca no código, no chat ou em `NEXT_PUBLIC_*`)

| Variável | O que é |
| --- | --- |
| `VENTO_MP_ACCESS_TOKEN` | Access Token de **produção** da conta que recebe (`APP_USR-…`) |
| `VENTO_MP_COLLECTOR_ID` | Número da mesma conta. O servidor confere com `/users/me`; se não bater, o recebimento não liga |
| `VENTO_MP_WEBHOOK_SECRET` | Assinatura secreta do webhook (painel do Mercado Pago, Notificações) |
| `SUPABASE_SERVICE_ROLE_KEY` | Já usada pelo checkout de teste; só no servidor |
| `VENTO_MP_LIVE_MAX_INSTALLMENTS` | Opcional, de 1 a 12. Padrão **1** (crédito à vista). Parcelado e juros dependem da conta e de decisão comercial |
| `VENTO_MP_MODE=live` e `VENTO_MP_LIVE_ENABLED=true` | As **duas** chaves de ativação. Sem as duas, nada é cobrado |

Qualquer item ausente ou malformado desliga o recebimento (falha fechada) e a aplicação segue como hoje. O painel **Admin → Configurações → Checkout e formas de pagamento** (`/admin/recebimentos`) mostra, só como sim ou não, o que falta.

## Passo a passo

1. No Mercado Pago, crie uma aplicação de Checkout Pro na conta que vai receber e ative as credenciais de produção.
2. Em Notificações, marque **Pagamentos** e cadastre `https://<site>/api/mercadopago/webhook`. Copie a assinatura secreta.
3. No Render, preencha as variáveis acima. Aplique a migration `20261228100000` no banco **depois** da conciliação do ledger (ver abaixo).
4. **Teste antes no sandbox** (guia em `MERCADO_PAGO_CHECKOUT_V1.md`) e só então defina `VENTO_MP_MODE=live` e `VENTO_MP_LIVE_ENABLED=true`.
5. Faça um primeiro pagamento real de valor baixo, confira a reserva confirmada e o registro de auditoria.

## O que ainda precisa de decisão ou prova

- **Não foi testado contra o Mercado Pago real** (não há credenciais aqui). Os testes cobrem o banco, a validação do recibo e a configuração com fixtures.
- Ordem da migration: a versão `20261228100000` vem depois das atuais; conferir o ledger do Supabase em modo somente leitura antes de aplicar.
- Limite de parcelas e juros (decisão comercial). Hoje o padrão é à vista.
- Estorno e conciliação: manuais, pelo painel do Mercado Pago, até haver fila de `review` no Admin.
- Duração do Pix: o link vale 9 minutos para caber na retenção da vaga de 10 minutos.
