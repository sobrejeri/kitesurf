// Abre cada rota estática como o perfil certo, em celular e PC, e mede o layout. Contra backend FICTÍCIO local.
const { chromium } = require('playwright');
const crypto = require('node:crypto');
const fs = require('node:fs');
const [,, base, mockPort, outDir, only] = process.argv;
const SUBS = { aluno: '00000000-0000-0000-0000-000000000001', instrutor: '00000000-0000-0000-0000-0000000000a1', admin: '00000000-0000-0000-0000-000000000ad1', afiliado: '00000000-0000-0000-0000-000000000af1' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (area) => {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: `http://localhost:${mockPort}/auth/v1`, sub: SUBS[area], aud: 'authenticated', role: 'authenticated', email: area + '@example.invalid', aal: area === 'admin' ? 'aal2' : 'aal1', exp: now + 86400, iat: now };
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.${crypto.createHmac('sha256', 'mock').update('x').digest('base64url')}`;
  return { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: payload.exp, user: { id: SUBS[area], aud: 'authenticated', role: 'authenticated', email: payload.email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
};
const cookieName = (area) => `vento-${area === 'afiliado' ? 'pousada' : area}-auth`;
const PUBLIC = /\/(entrar|criar-conta|recuperar|redefinir|verificacao)$/;
const VPS = { mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, desktop: { viewport: { width: 1280, height: 900 } } };
const ERR = /Não foi possível carregar|Unable to render|Application error|This page couldn.t load|Internal Server Error/i;
const measure = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('.sr-only'); };
  const small = [...document.querySelectorAll('main a, main button, main input:not([type=hidden]), main select, main textarea, header a, header button')].filter(vis)
    .filter((e) => {
      // Link dentro de uma frase (inline) não conta; checkbox/radio vale pelo rótulo que o envolve.
      if (e.tagName === 'A' && getComputedStyle(e).display === 'inline') return false;
      const box = (e.tagName === 'INPUT' && /^(checkbox|radio)$/.test(e.type) && e.closest('label')) ? e.closest('label') : e;
      return box.getBoundingClientRect().height < (window.innerWidth < 600 ? 43.5 : 31.5);
    }).map((e) => `${e.tagName.toLowerCase()}:${(e.textContent || e.getAttribute('aria-label') || e.getAttribute('placeholder') || '').trim().slice(0, 24)}:${Math.round(e.getBoundingClientRect().height)}`);
  const wide = [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > window.innerWidth + 1 && vis(e) && !e.closest('[class*="overflow-x"], [style*="overflow"]'); }).slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`);
  return { overflow: document.documentElement.scrollWidth - window.innerWidth, small, wide, h1: (document.querySelector('h1')?.textContent || '').trim().slice(0, 60), text: document.body.innerText.slice(0, 4000) };
};
(async () => {
  const { routes } = await import('./routes.mjs');
  const browser = await chromium.launch();
  const results = [];
  const areas = only ? only.split(',') : ['aluno', 'instrutor', 'admin', 'afiliado'];
  for (const area of areas) {
    for (const [vpName, vp] of Object.entries(VPS)) {
      const authed = await browser.newContext({ ...vp, deviceScaleFactor: 1 });
      await authed.addCookies([{ name: cookieName(area), value: 'base64-' + Buffer.from(JSON.stringify(session(area))).toString('base64url'), domain: 'localhost', path: '/' }]);
      const anon = await browser.newContext({ ...vp, deviceScaleFactor: 1 });
      // Rotas com parâmetro podem entrar por AUDIT_EXTRA=/aluno/reserva/b1,/aluno/atendimento/b1 (ids do mock).
      const list = [...routes(area), ...(process.env.AUDIT_EXTRA ?? '').split(',').filter((r) => r.startsWith('/' + area + '/'))];
      let next = 0;
      const worker = async () => {
        const page = await (async () => ({ a: await authed.newPage(), b: await anon.newPage() }))();
        while (next < list.length) {
          const route = list[next++]; const isPublic = PUBLIC.test(route); const pg = isPublic ? page.b : page.a;
          const rec = { area, vp: vpName, route };
          const errs = []; const onErr = (e) => errs.push(String(e).slice(0, 120)); pg.on('pageerror', onErr);
          try {
            const resp = await pg.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
            await pg.waitForTimeout(900);
            Object.assign(rec, { status: resp?.status(), final: pg.url().replace(base, '') }, await pg.evaluate(measure));
            rec.boundary = ERR.test(rec.text) || (resp?.status() ?? 200) >= 500; delete rec.text;
            rec.jsErrors = errs;
            const file = `${outDir}/${area}${route.replace(/\//g, '_')}-${vpName}.png`;
            await pg.screenshot({ path: file, fullPage: true }).catch(() => {});
          } catch (e) { rec.fail = String(e).slice(0, 100); }
          pg.off('pageerror', onErr); results.push(rec);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      await authed.close(); await anon.close();
      console.error(`${area}/${vpName}: ${list.length} rotas`);
    }
  }
  await browser.close();
  fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 1));
  const bad = (r) => r.fail || r.boundary || r.overflow > 0 || r.small.length > 0 || r.jsErrors?.length;
  console.log(`rotas×viewports: ${results.length}; com achados: ${results.filter(bad).length}`);
})().catch((e) => { console.error('ERRO', e); process.exit(2); });
