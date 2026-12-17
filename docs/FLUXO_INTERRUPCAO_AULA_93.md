# Continuidade de aula e saldo de reposição

A PR #426 mantém a regra da #425. Minutos não realizados em aulas comuns continuam disponíveis para reposição. Na interrupção, os minutos destinados à continuidade permanecem vinculados ao mesmo encontro, sem crédito duplicado. O instrutor combina a data pelo chat e agenda com validação de conflitos. O aluno retoma com o PIN da reserva. A reserva só termina quando não houver encontro ativo nem saldo.

A opção NEXT_PUBLIC_VENTO_INTERRUPTION_FLOW_ENABLED inicia desligada. Antes da ativação, reconciliar a migração com a agenda e o início em 24 horas, verificar backup restaurável, testar em ambiente isolado e validar as telas dos dois perfis. Não aplicar o lote histórico em produção.
