import type { PagarmeMode } from './pagarme-checkout';

const VENTOKITE_LIVE = 'qadkqjfmmnxvovyyhqxw';
const TURIVA_PROJECTS = new Set(['poqiioyadddbuxcohwjy', 'ytlolrudqxakkalsutad']);

export function isVentoPagarmeProject(mode: PagarmeMode, url: string | undefined, expected: string | undefined) {
  if (!url || !expected || !/^[a-z0-9]{20}$/.test(expected) || TURIVA_PROJECTS.has(expected)) return false;
  if (mode !== 'sandbox' && mode !== 'live') return false;
  if ((mode === 'live') !== (expected === VENTOKITE_LIVE)) return false;
  try {
    const parsed = new URL(url);
    return parsed.origin === `https://${expected}.supabase.co` && parsed.pathname === '/'
      && !parsed.username && !parsed.password && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}
