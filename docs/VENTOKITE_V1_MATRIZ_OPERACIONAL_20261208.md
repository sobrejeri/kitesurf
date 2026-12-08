# VentoKite V1 · operação preparada e pendências de homologação

Revisão documental da branch de ensaio em 08/12/2026. Deadline 20/12, fuso Fortaleza. Este documento não altera produto, dados, permissões ou configurações e não encerra as issues. Business/vitrine e 3D ficam fora da V1.

| Frente | O que está documentado nesta entrega | O que deve ficar para homologação |
| --- | --- | --- |
| [#92 Fila](https://github.com/sobrejeri/kitesurf/issues/92) | Dois executores distintos. O HTTP só cobre ofertas, tem corte explícito e está previsto OFF. O job interno do banco também cobre remarcação e saldo; a própria migration não agenda nada. Não confundir ou ligar os dois em paralelo. | Confirmar ambiente e executor aprovado, preservar passivo de busca, comprovar A→B→C sem dispositivo conectado, sem duplicidade. |
| [#96 Avisos](https://github.com/sobrejeri/kitesurf/issues/96) | Caixa de avisos, receptor PWA, opt-in e dispatcher são camadas separadas. Registro/desligamento por titular e remetente têm travas independentes. | Confirmar ambiente, assinatura/entrega com app fechado e revogação/logout no iPhone e Android; validar as expirações offline separadamente. Não presumir e-mail/WhatsApp operacional. |
| [#97 Admin](https://github.com/sobrejeri/kitesurf/issues/97) | Consultar Distribuição para fila, Reservas para estado, Ocorrências para exceções e Auditoria para a trilha. A tela Distribuição encontrada é de consulta; não equivale a console completo para trocar oferta ou instrutor. | Aprovação e revisões por perfil, registro de alterações e regras por versão. Comprovar que intervenção autorizada deixa trilha e que os outros papéis não têm acesso. |
| [#98 Afiliado/Pousada](https://github.com/sobrejeri/kitesurf/issues/98) | A tela Divulgar usa o link e QR individuais após aprovação. Regra contábil esperada: somente a primeira contratação efetivamente paga por aluno indicado, sem incluir transporte, sem repetir em recontratação. | Validar atribuição, comissão única, exclusão do transporte e reconciliação em pagamento recusado, cancelado ou reembolsado. Um QR exibido não comprova comissão. |
| [#99 Transporte](https://github.com/sobrejeri/kitesurf/issues/99) | Escopo V1: adicional por hora ligado ao instrutor/reserva e tarifa global do Admin. Cadastro descritivo do veículo não cria agenda própria, frota ou controle de assentos. | Conferir presença do adicional no pedido, preço, base de comissão, instruções de embarque e efeito de reservas concorrentes na agenda. Não assumir validação automática de capacidade. |

## Procedimento para exceções

- **Fila ou prazo parado:** localizar o pedido em Distribuição/Reservas, conferir status e horário, e separar casos anteriores a qualquer corte. Não acionar um worker ou RPC em produção como atalho.
- **Aviso não recebido:** conferir se existe na caixa interna. Distinguir aviso inexistente, falta de consentimento e falha na entrega externa antes de reprocessar. Não enviar por outro canal sem autorização.
- **Aprovação ou reserva divergente:** guardar o identificador e a evidência no canal autorizado, consultar a trilha e encaminhar ao Admin caso não haja ação suportada. Não editar status direto no banco.
- **Comissão ou transporte divergente:** conferir a contratação, pagamento e valores de aula/transporte separadamente. Não registrar como repassado nem alterar a tarifa de um pedido existente para ajustar a divergência.

Referências no repositório: [fila HTTP](WORKER_FILA_DESATIVADO.md), [ensaio do job do banco](HOMOLOGACAO_FILA_92.md), [assinaturas push](PUSH_SUBSCRIPTIONS_96.md), [dispatcher](PUSH_OUTBOX_DISPATCHER_96.md), [veículo de apoio](SUPPORT_VEHICLE_PROFILE_99.md), [inventário das telas](VENTOKITE_V1_INVENTARIO_TELAS_20261208.md).
