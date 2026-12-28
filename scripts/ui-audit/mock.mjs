// Backend FICTÍCIO genérico para auditar o layout de todas as telas. Nenhum Supabase real, nenhum dado real.
import http from 'node:http';
const PORT = Number(process.env.MOCK_PORT || 54396);
const SUBS = { student: '00000000-0000-0000-0000-000000000001', instructor: '00000000-0000-0000-0000-0000000000a1', admin: '00000000-0000-0000-0000-000000000ad1', partner: '00000000-0000-0000-0000-000000000af1' };
const NAMES = { student: 'Ana Souza', instructor: 'Denilson Souza', admin: 'Carla Admin', partner: 'Pousada Brisa' };
const roleOf = (sub) => Object.keys(SUBS).find((r) => SUBS[r] === sub) ?? 'student';
const MIN = 60e3, H = 3600e3, D = 86400e3; const at = (ms) => new Date(Date.now() + ms).toISOString();
const mt = (id, pos, off, minutes, status = 'scheduled', done = 0) => ({ id, position: pos, starts_at: at(off), minutes, status, done_minutes: done, note: null });
const booking = (id, code, status, student, meetings, extra = {}) => ({
  id, code, status, is_test: false, beach_id: 'be1', level: 'first_time', language: 'Português', total_hours: 4, hourly_rate_cents: 35000,
  with_transport: false, transport_hourly_cents: 0, transport_cents: 0, total_cents: 140000, partner_cents: 0, platform_cents: 21000, instructor_net_cents: 119000,
  presence_code: '0000', created_at: at(-D), confirmed_at: at(-D / 2), student_id: SUBS.student, instructor_id: SUBS.instructor, partner_id: null,
  booking_meetings: meetings, beach: { name: 'Preá' }, student: { full_name: student }, instructor: { profile: { full_name: 'Denilson Souza' } }, ...extra });
const bookings = [
  booking('00000000-0000-4000-8000-0000000000b1', 'VNT-9101', 'confirmed', 'Ana Souza', [mt('00000000-0000-4000-8000-0000000000c1', 1, -3 * H, 120), mt('00000000-0000-4000-8000-0000000000c2', 2, 2 * H, 120)]),
  booking('00000000-0000-4000-8000-0000000000b2', 'VNT-9102', 'confirmed', 'Bruno Lima', [mt('00000000-0000-4000-8000-0000000000c3', 1, -30 * MIN, 60, 'in_progress'), mt('00000000-0000-4000-8000-0000000000c4', 2, 2 * D, 120)]),
  booking('00000000-0000-4000-8000-0000000000b3', 'VNT-9103', 'confirmed', 'Carla Mendes', [mt('00000000-0000-4000-8000-0000000000c5', 1, 3 * D, 120), mt('00000000-0000-4000-8000-0000000000c6', 2, 9 * D, 60)]),
  booking('00000000-0000-4000-8000-0000000000b4', 'VNT-9104', 'awaiting_payment', 'Diego Rocha', [mt('00000000-0000-4000-8000-0000000000c7', 1, 1 * D, 60)]),
  booking('00000000-0000-4000-8000-0000000000b5', 'VNT-9105', 'completed', 'Elisa Prado', [mt('00000000-0000-4000-8000-0000000000c8', 1, -7 * D, 120, 'done', 120)]),
];
const offers = [{ id: 'o1', expires_at: at(2 * MIN), request: { beach_id: 'be1', level: 'first_time', total_hours: 2, meetings: [{ starts_at: at(D + 2 * H), hours: 2 }], with_transport: false } }];
const instructor = (id, n) => ({ id, status: 'approved', queue_position: n, has_support_vehicle: false, languages: ['Português'], bio: 'Instrutor IKO com 8 anos.', rating: 4.9, instructor_beaches: [{ beach: { id: 'be1', name: 'Preá' } }], profile: { full_name: n === 3 ? 'Denilson Souza' : 'Marina Costa' } });
const meetingsFlat = bookings.flatMap((b) => b.booking_meetings.map((m) => ({ ...m, booking_id: b.id })));
const knownProfiles = [
  { id: SUBS.instructor, role: 'instructor', full_name: 'Denilson Souza', language: 'Português' },
  { id: 'i2', role: 'instructor', full_name: 'Marina Costa', language: 'Português' },
  { id: SUBS.student, role: 'student', full_name: 'Ana Souza', language: 'Português' },
];
const tables = {
  booking_meetings: meetingsFlat, profiles_known: knownProfiles,
  beaches: [{ id: 'be1', name: 'Preá', region: 'CE', active: true }, { id: 'be2', name: 'Jericoacoara', region: 'CE', active: true }],
  bookings, instructor_offers: offers,
  instructors: [instructor(SUBS.instructor, 3), instructor('i2', 4)],
  partners: [{ id: 'p1', owner_id: SUBS.partner, name: 'Pousada Brisa', code: 'BRISA-77', beach_id: 'be1', status: 'approved' }],
};
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname; const single = (req.headers.accept || '').includes('vnd.pgrst.object');
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  let sub = SUBS.student; try { sub = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub ?? sub; } catch { /* anon */ }
  const role = roleOf(sub);
  const send = (code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  req.resume();
  req.on('end', () => {
    if (p.startsWith('/auth/v1/user')) return send(200, { id: sub, aud: 'authenticated', role: 'authenticated', email: role + '@example.invalid', app_metadata: {}, user_metadata: { full_name: NAMES[role] }, created_at: new Date().toISOString() });
    if (p.startsWith('/auth/v1/factors') || p.includes('mfa')) return send(200, []);
    if (p.startsWith('/auth/v1')) return send(200, {});
    if (p.startsWith('/storage/')) return send(404, { message: 'not found' });
    // Tabela de preços fictícia, para a busca e a montagem da aula mostrarem valores.
    if (p === '/rest/v1/rpc/quote_table_by_level') return send(200, ['first_time', 'returning', 'improving'].flatMap((level) => Array.from({ length: 8 }, (_, i) => {
      const hours = i + 1; return { level, hours, hourly_rate_cents: 35000, total_cents: 35000 * hours, transport_hourly_cents: 5000, transport_cents: 5000 * hours, total_with_transport_cents: 40000 * hours };
    })));
    if (p.startsWith('/rest/v1/rpc/')) return send(200, []);
    const m = /^\/rest\/v1\/([a-z_]+)$/.exec(p);
    if (m) {
      let rows = tables[m[1]] ?? [];
      if (m[1] === 'profiles') rows = [{ id: sub, role, full_name: NAMES[role], language: 'Português', phone: '88999990000' }];
      if (m[1] === 'profiles' && [...u.searchParams].some(([c, v]) => c === 'id' && v.startsWith('in.'))) rows = knownProfiles;
      // Filtros in.(a,b,c)
      for (const [col, val] of u.searchParams) { const mm = /^in\.\((.*)\)$/.exec(val); if (mm && rows.some((r) => col in r)) { const set = new Set(mm[1].split(',').map((x) => x.replace(/^"|"$/g, ''))); rows = rows.filter((r) => set.has(String(r[col]))); } }
      // Respeita filtros simples ?coluna=eq.valor para a consulta devolver só o que o código pediu.
      for (const [col, val] of u.searchParams) { const mm = /^eq\.(.*)$/.exec(val); if (mm && rows.some((r) => col in r)) rows = rows.filter((r) => String(r[col]) === mm[1]); }
      const hdr = { 'content-range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' };
      if (single) return rows[0] ? send(200, rows[0], hdr) : send(406, { code: 'PGRST116', message: 'no rows', details: null, hint: null });
      return send(200, rows, hdr);
    }
    send(200, []);
  });
});
server.listen(PORT, () => console.log('mock on', PORT));
