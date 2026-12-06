import 'server-only';

import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './env';
import { isVentoPagarmeProject } from './pagarme-project';
import type { PagarmeMode } from './pagarme-checkout';

/* eslint-disable no-restricted-syntax -- server-only secrets, never client-bundled */
export function pagarmeSettings() {
  const mode = process.env.VENTO_PAGARME_MODE;
  const apiKey = process.env.PAGARME_SECRET_KEY;
  const webhookToken = process.env.PAGARME_WEBHOOK_TOKEN;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const max = process.env.VENTO_PAGARME_MAX_INSTALLMENTS ?? '3';
  if ((mode !== 'sandbox' && mode !== 'live') || !apiKey || !webhookToken
      || !/^[A-Za-z0-9_-]{32,128}$/.test(webhookToken) || !serviceKey || !supabaseConfig
      || !isVentoPagarmeProject(mode, supabaseConfig.url, process.env.VENTO_PAGARME_SUPABASE_PROJECT_REF)
      || !/^(?:[1-9]|1[0-2])$/.test(max)
      || (mode === 'sandbox' ? !/^sk_test_[A-Za-z0-9]+$/.test(apiKey) : !/^sk_[A-Za-z0-9]+$/.test(apiKey))) return null;
  return { mode: mode as PagarmeMode, apiKey, webhookToken, serviceKey, url: supabaseConfig.url, maxInstallments: Number(max),
    createEnabled: mode === 'sandbox' || process.env.VENTO_PAGARME_LIVE_ENABLED === 'true' };
}
/* eslint-enable no-restricted-syntax */

export type PagarmeSettings = NonNullable<ReturnType<typeof pagarmeSettings>>;

export function paymentDb(settings: PagarmeSettings) {
  return createClient(settings.url, settings.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function tokenMatches(provided: string, expected: string) {
  const actual = Buffer.from(provided), secret = Buffer.from(expected);
  return actual.length === secret.length && timingSafeEqual(actual, secret);
}

export async function pagarmeCall(
  settings: { mode: PagarmeMode; apiKey: string },
  path: `/orders/${string}` | '/paymentlinks',
  body?: object,
  reference?: string,
) {
  // Payment Links document the dedicated sandbox host; Core Orders use the V5
  // endpoint and test key. Read-back from the sandbox link account must be
  // confirmed with gateway credentials before promoting.
  const origin = settings.mode === 'sandbox' && path === '/paymentlinks'
    ? 'https://sdx-api.pagar.me' : 'https://api.pagar.me';
  const response = await fetch(origin + '/core/v5' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + Buffer.from(settings.apiKey + ':').toString('base64'),
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(reference ? { 'Idempotency-key': reference } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error('Pagar.me request rejected');
  return await response.json() as unknown;
}
