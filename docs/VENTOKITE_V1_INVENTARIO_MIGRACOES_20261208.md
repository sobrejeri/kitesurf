# VentoKite V1 · conciliação preliminar do histórico Supabase (#88)

Leitura de metadados em 08/12/2026, sem ler dados de clientes, sem aplicar SQL de mudança e sem testar restaurabilidade. Código comparado: [2c7377d](https://github.com/sobrejeri/kitesurf/commit/2c7377dbd7a052377e738a9121a5ab91035e9795).

- **79** arquivos no repositório; **22** linhas em `supabase_migrations.schema_migrations`.
- **1** versão coincidente, **12** candidatos por nome exato com versão diferente, **9** registros do banco sem correspondência automática. **66** arquivos não casaram por versão nem nome nessa comparação.
- **Não** interpretar os 66 como migrações que precisam ser aplicadas: o histórico pode ter sido iniciado depois ou ter nomes reatribuídos. A tabela não prova nem ausência nem igualdade do SQL efetivamente instalado.
- Próxima etapa, em homologação: comparar definições dos objetos e conteúdo registrado quando disponível, confirmar pré-requisitos e ensaiar backup/restauração fora da produção. Nunca reaplicar ou usar reparo do histórico por diferença de contagem.

## Versão coincidente

| Versão no banco | Nome |
| --- | --- |
| `20261130010002` | `business_public_packages` |

## Candidatos por nome, sem equivalência verificada

| Versão no banco | Arquivo de mesmo nome no repositório |
| --- | --- |
| `20261121111421` | `20261121000043_meeting_skill_progress_admin_read.sql` |
| `20261127014108` | `20261127010004_instructor_support_vehicle_profile.sql` |
| `20261127023531` | `20261127021747_reject_test_payment_without_instructor.sql` |
| `20261130001521` | `20261115120000_business_company_core.sql` |
| `20261130001531` | `20261115130000_business_services_bookings.sql` |
| `20261130001532` | `20261115140000_business_stock_rentals.sql` |
| `20261130001533` | `20261115150000_business_cash.sql` |
| `20261130001540` | `20261115160000_business_shop_affiliates.sql` |
| `20261130001541` | `20261115170000_business_finance.sql` |
| `20261130001542` | `20261116100000_business_public_store.sql` |
| `20261130002018` | `20261130001423_business_private_function_grants.sql` |
| `20261130002028` | `20261130001722_business_store_catalog_only_and_approval.sql` |

## Registros sem pareamento automático

| Versão | Nome no banco |
| --- | --- |
| `20261110001348` | `vento_protege_39_statements_evidence` |
| `20261110001427` | `vento_protege_40_incident_instructor_snapshot` |
| `20261110003527` | `vento_protege_41_backend_release_gate` |
| `20261110012944` | `security_42_booking_balance_minutes_authorization` |
| `20261123114519` | `security_p0_revoke_legacy_start_meeting_direct_access` |
| `20261123114813` | `security_restrict_notification_trigger_rpc_execute` |
| `20261123114943` | `security_fix_four_trigger_search_paths` |
| `20261124114433` | `vento_90_reconcile_booking_overloads_and_civil_days` |
| `20261127012854` | `vento_90_validate_request_and_booking_input` |

## Arquivos sem pareamento pelo método acima

- `20261030000001_core_schema.sql`
- `20261030000002_booking_functions.sql`
- `20261031000003_managed_beaches.sql`
- `20261031000004_support_vehicle.sql`
- `20261101000005_instructor_profile.sql`
- `20261101000006_student_avatar.sql`
- `20261101000007_instructor_schedules.sql`
- `20261101000008_booking_messages.sql`
- `20261101000009_test_checkout.sql`
- `20261101000010_first_paid_referral.sql`
- `20261101000011_instructor_offers.sql`
- `20261101000012_instructor_ratings.sql`
- `20261101000013_preferred_instructor.sql`
- `20261101000014_date_suggestions.sql`
- `20261101000015_lesson_incidents.sql`
- `20261101000016_in_app_notifications.sql`
- `20261101000017_instructor_documents.sql`
- `20261101000018_approval_document_gate.sql`
- `20261101000019_meeting_points.sql`
- `20261101000020_admin_test_lesson.sql`
- `20261101000021_instructor_profile_progress.sql`
- `20261101000022_partner_profile.sql`
- `20261101000023_admin_profile_avatars.sql`
- `20261101000024_admin_commissions.sql`
- `20261102000025_student_booking_instructor_avatar.sql`
- `20261102000026_meeting_kite_progress.sql`
- `20261102000027_student_kite_levels.sql`
- `20261102000028_booking_level_assessments.sql`
- `20261102000029_admin_test_multi_meetings.sql`
- `20261102000030_meeting_change_approval.sql`
- `20261102000031_preserve_bookings_on_change.sql`
- `20261103000032_student_request_schedule_guard.sql`
- `20261104000033_instructor_request_visibility.sql`
- `20261104000034_validation_workflows.sql`
- `20261104000035_student_schedule_expiry.sql`
- `20261104000036_level_hourly_prices.sql`
- `20261104000037_chat_presence_receipts_files.sql`
- `20261105000038_booking_balance_reuse.sql`
- `20261109000039_vento_protege_statements.sql`
- `20261109000040_protection_incident_participant_snapshot.sql`
- `20261110000041_vento_protege_block_mutation_rpcs.sql`
- `20261110000042_booking_balance_minutes_authorization.sql`
- `20261110000043_notification_trigger_execute_hardening.sql`
- `20261110000044_fix_trigger_search_path.sql`
- `20261111020000_security_45_partner_payout_owner_insert.sql`
- `20261111080000_security_46_partner_payout_grants.sql`
- `20261111140000_registration_47_account_tax_ids.sql`
- `20261111150000_security_48_admin_second_factor.sql`
- `20261113000043_preferred_instructor_availability.sql`
- `20261114002000_fix_preferred_instructor_availability.sql`
- `20261115100000_fix_create_booking_instructor_race.sql`
- `20261116160000_create_booking_legacy_safe_delegate.sql`
- `20261116170000_create_booking_six_args_no_defaults.sql`
- `20261117190000_guard_student_meeting_overlap.sql`
- `20261119120000_offer_accept_student_conflict.sql`
- `20261119130000_meeting_change_student_conflict.sql`
- `20261119140000_queue_expiry_job.sql`
- `20261120100000_confirm_payment_lock_order.sql`
- `20261120110000_simulate_test_payment_canonical_lock_order.sql`
- `20261120120000_meeting_start_24h_window.sql`
- `20261121143000_revoke_direct_start_meeting.sql`
- `20261124080301_guard_request_distinct_civil_days.sql`
- `20261127004852_validate_request_and_booking_input.sql`
- `20261127005947_push_subscriptions_opt_in.sql`
- `20261127011627_push_outbox_dispatcher_opt_in.sql`
- `20261127113255_business_external_payment_receipts.sql`
