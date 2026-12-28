import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const APP = 'src/app/aluno/(app)/';
const shell = read('src/components/shells.tsx');
const studentShell = shell.slice(shell.indexOf('export function StudentShell('), shell.indexOf('export interface WorkspaceNavItem'));
const studentLayout = read(APP + 'layout.tsx');
const home = read(APP + 'inicio/page.tsx');
const lessons = read(APP + 'aulas/page.tsx');
const search = read('src/components/student/lesson-search.tsx');
const builder = read('src/components/student/lesson-builder.tsx');
const booking = read('src/app/actions/booking.ts');
const migration = read('supabase/migrations/20261103000032_student_request_schedule_guard.sql');

// One frame for phone and computer: a sidebar from 1024px, app bar and tab bar below it.
assert.match(studentShell, /<aside aria-label="Menu lateral do aluno"[^>]*lg:flex/);
assert.match(studentShell, /<header [^>]*lg:hidden/);
assert.match(studentShell, /<TabBar[\s\S]*?breakpoint="lg"/);
assert.match(studentShell, /aria-current=\{active \? 'page' : undefined\}/);
assert.match(studentShell, /const active = isActive\(pathname, item\)/, 'Sidebar and tabs share the route matcher');
assert.ok(shell.includes("match:['/aluno/reserva','/aluno/solicitacao']"));
assert.ok(shell.includes("/^\\/(aluno|instrutor|admin|afiliado)(\\/|$)/.test(pathname)) return null"),
  'The site account bar must not stack a second header over the student app');

// Each screen is mounted once. Two copies (one hidden per width) double the
// markup, the ids and the server work, and drift apart.
for (const [name, source, component] of [
  ['home', home, 'HomeDashboard'], ['home', home, 'LessonSearch'], ['lessons', lessons, 'MyLessons'],
]) assert.equal((source.match(new RegExp('<' + component + '\\b', 'g')) ?? []).length, 1, `${name}: ${component} mounted once`);
for (const gone of ['desktop-home', 'desktop-lessons', 'desktop-page-header', 'modelo3-header', 'home-poster-hero'])
  assert.ok(!existsSync(`src/components/student/${gone}.tsx`), gone + ' must not come back as a device-only copy');

assert.ok(studentLayout.includes('vento-student-avatars') &&
  studentLayout.includes('.createSignedUrl(profile.avatar_path, 3600)'),
  'Signed-in student avatar should come from the private Storage bucket');
const studentAvatar = read('src/components/student/profile-avatar.tsx');
assert.ok(studentShell.includes('<StudentProfileAvatar') && studentAvatar.includes('object-cover') &&
  studentAvatar.includes('onError={() => setFailedUrl(photoUrl)}'),
  'The sidebar profile renders the avatar, with initials fallback');
assert.ok(statSync('public/images/prea-coast.webp').size > 100_000, 'The coast photograph must not be a pixelated thumbnail');
assert.ok(search.includes('action="/aluno/reservar"'), 'Booking controls must still submit through the existing reservation route');
assert.ok(builder.includes('meetingsOverlap') &&
  builder.includes('!meetingsOverlap') &&
  builder.includes('Você colocou dois encontros no mesmo horário'),
  'A student should see immediate feedback for overlapping meetings');
assert.ok(migration.includes('pg_advisory_xact_lock') &&
  migration.includes("r.status = 'searching'") &&
  migration.includes("b.status IN ('awaiting_payment', 'confirmed')"),
  'The backend must reject simultaneous requests and conflicts with existing bookings');
assert.ok(booking.includes('const timeSlots = parsed.data.meetings.map') &&
  booking.includes('Há encontros no mesmo dia e horário'),
  'Server must also guard against forged overlapping meetings');
assert.ok(booking.includes("create_instructor_request_with_preference"),
  'Student search should still call the secure instructor queue RPC');
// The phone menu overlay MUST render at the body level or taps outside cannot
// close it on iPhones, and it must cover the floating chat.
const mobile = read('src/components/mobile.tsx');
const sheet = mobile.split('function MoreSheet(')[1]?.split('/** Account block')[0] ?? '';
const studentChatStyles = read('src/components/floating-chat.module.css');
assert.ok(mobile.includes("import { createPortal } from 'react-dom';") &&
  sheet.includes('return createPortal(') &&
  sheet.includes('document.body') &&
  sheet.includes('aria-modal="true"') &&
  sheet.includes("studentStyle ? 'z-[300] theme-aluno' : 'z-[70]'") &&
  studentChatStyles.includes('.studentDock { z-index:250; }') &&
  studentChatStyles.includes('z-index:249'),
  'Mobile menu dialog must be portaled, themed and above the chat, without changing other areas');
assert.ok(sheet.includes('aria-label="Fechar menu"') &&
  sheet.includes('onClick={onClose}') &&
  sheet.includes("event.key === 'Escape'") &&
  mobile.includes('onClick={toggleSheet}') &&
  mobile.includes('togglePageSheet(current, pathname)'),
  'Mobile menu must close via a visible button, backdrop, Escape and trigger toggle');
assert.ok(sheet.includes('href={link.href}') &&
  sheet.includes('onClick={onClose}'),
  'Mobile menu navigation must close the sheet even when the URL does not change');

assert.match(sheet, /max-h-\[85dvh\] overflow-y-auto/, 'A long menu must scroll inside the sheet');
assert.ok(studentShell.includes('photoUrl={photoUrl} signOut={signOut} />') &&
  mobile.includes('<StudentProfileAvatar name={name} initials={initials} photoUrl={photoUrl} />') &&
  mobile.includes('{initials}'),
  'Student menu should reuse the same private signed avatar URL, falling back to initials');

// "Conta e acesso" is redundant with the existing student Perfil tab.
// Keep old bookmarks working, and keep every account action available.
const studentProfile = read('src/app/aluno/(app)/conta/page.tsx');
const legacyAccess = read('src/app/aluno/(app)/acesso/page.tsx');
assert.ok(!shell.includes("label: 'Conta e acesso'") &&
  shell.includes("{ label: 'Perfil', href: '/aluno/conta'") &&
  legacyAccess.includes("redirect('/aluno/conta')"),
  'Student menu must avoid a redundant account page while old bookmarks redirect to Perfil');
assert.ok(studentProfile.includes('<ProfileEditor') &&
  studentProfile.includes('href="/aluno/recuperar"') &&
  studentProfile.includes('action={signOut}'),
  'Student Perfil must retain profile editing, password recovery, and sign out');

assert.ok(studentProfile.includes('<ProfilePhotoPicker') && studentProfile.includes('<KiteLevelEditor') &&
  studentProfile.includes('completedMeetings'), 'Perfil keeps the photo, the level and the recorded hours');

// The redesign must keep every existing function mounted.
const evolution = read(APP + 'evolucao/page.tsx');
assert.ok(evolution.includes('kiteStageStatus(curriculumSkills, id)') && evolution.includes('kiteStageStatus(pathSkills, id)'),
  'Progress stages keep the real status calculations');
assert.ok(read(APP + 'reservar/page.tsx').includes('allowPackageSelection={Boolean(defaults.preferredInstructorId) || requestedHours(params.horas) === undefined}'),
  'Rehiring an instructor allows changing the previous duration; an explicit catalog package stays fixed');
for (const [path, marker] of [
  [APP + 'reservar/page.tsx', '<LessonBuilder'],
  [APP + 'reserva/[id]/page.tsx', '<MeetingQR'],
  [APP + 'reserva/[id]/page.tsx', '<MeetingChangePanel'],
  [APP + 'reserva/[id]/page.tsx', '<BalanceMeetingPanel'],
  [APP + 'solicitacao/[id]/page.tsx', '<RequestPoller'],
  [APP + 'atendimento/[id]/page.tsx', '<BookingChat'],
  ['src/components/auth/area-auth.tsx', '<ActionForm'],
  ['src/components/auth/password-recovery.tsx', '<ActionForm'],
]) assert.ok(read(path).includes(marker), `${path} must keep ${marker}`);
const voucher = read(APP + 'reserva/[id]/page.tsx');
assert.match(voucher, /showPresenceCode = booking\.status === 'confirmed' && Boolean\(booking\.instructor_id\)/,
  'The presence code only appears on a confirmed booking with an instructor');

// The visible content must follow the finger. Adjacent authenticated page
// snapshots are only inert visuals; route navigation stays server-authorized.
const pager = read('src/components/student/swipe-pager.tsx');
const swipeGuards = read('src/lib/student-swipe-guards.ts');
const swipePreview = read('src/lib/student-swipe-preview.ts');
const phoneTabs = [
  '/aluno/inicio', '/aluno/aulas', '/aluno/reservar',
  '/aluno/evolucao', '/aluno/conta',
];
const swipeDeclaration = pager.match(/export const STUDENT_SWIPE_ROUTES = \[([\s\S]*?)\] as const;/)?.[1] ?? '';
assert.deepEqual(
  [...swipeDeclaration.matchAll(/'(\/aluno\/[^']+)'/g)].map((match) => match[1]),
  phoneTabs,
  'Student swipe track must match the visual order including middle Agendar',
);
assert.ok(
  shell.includes("import { StudentSwipePager } from './student/swipe-pager'") &&
  shell.includes('<StudentSwipePager pathname={pathname} signedIn={signedIn}>') &&
  shell.includes('</StudentSwipePager>') &&
  !shell.includes('onTouchStart={onStudentTouchStart}') &&
  pager.includes("signedIn && index >= 0") &&
  pager.includes("const isMobile = () => window.innerWidth < 768") &&
  pager.includes('if (!route) {') &&
  pager.includes("const direction = dx < 0 ? 1 : -1") &&
  pager.includes("nextStudentSwipeRoute(STUDENT_SWIPE_ROUTES, index, direction)") &&
  swipeGuards.includes('routes[currentIndex + direction] ?? null'),
  'Only exact student mobile tabs may swipe; Início right and Perfil left are hard stops',
);
assert.ok(
  pager.includes("page.addEventListener('touchmove', onMove, { passive: false })") &&
  pager.includes("page.addEventListener('touchstart', onStart, { passive: false })") &&
  pager.includes("event.preventDefault()") &&
  pager.includes("g.axis = 'vertical'; return") &&
  pager.includes("Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3") &&
  pager.includes("target.closest(IGNORE_SWIPE)") &&
  pager.includes("window.getComputedStyle(node).overflowX") &&
  pager.includes("onMove") &&
  pager.includes("page.style.transform = \`translate3d(\${g.dx}px,0,0)\`") &&
  pager.includes("incoming.style.transform = \`translate3d(\${offset + g.dx}px,0,0)\`") &&
  pager.includes('incoming.style.transform = \x27translate3d(0,0,0)\x27') &&
  pager.includes("router.replace(destination, { scroll: true })"),
  'Interactive swipe must follow the finger, attach neighbor, snap/rollback, and preserve vertical controls',
);
assert.ok(
  pager.includes("await fetch(route, {") &&
  pager.includes("credentials: 'same-origin'") &&
  pager.includes("response.headers.get('content-type')?.includes('text/html')") &&
  pager.includes("doc.querySelector('main.vento-student-main')") &&
  pager.includes("sanitizeStudentSwipePreview(main, window.location.origin)") &&
  swipePreview.includes('main.querySelectorAll(DROP_ELEMENTS)') &&
  swipePreview.includes("element.removeAttribute(attr.name)") &&
  pager.includes("ref={preview} inert aria-hidden=\x22true\x22") &&
  !pager.includes('<TabBar') &&
  !pager.includes('<FloatingChat') &&
  pager.includes("window.matchMedia('(prefers-reduced-motion: reduce)')"),
  'Adjacent page preview must be authenticated, inert, script-free and exclude duplicated nav or chat',
);

const pagerCss = read('src/app/aluno/aluno.css');
assert.ok(pagerCss.includes('Interactive student pager: neighboring PAGE CONTENT moves with the finger') &&
  pagerCss.includes('.vento-student-swipe-viewport') &&
  pagerCss.includes('.vento-student-swipe-preview') &&
  pagerCss.includes('touch-action: pan-y pinch-zoom;'),
  'Swipe preview must stay clipped inside one mobile viewport with vertical scroll available');
assert.ok(
  pager.includes("shouldBlockEdgeTouchStart(touch.clientX, window.innerWidth, isStandalone())") &&
  pager.includes('ref={viewport}') &&
  pager.includes("data-student-swipe={active ? 'true' : undefined}"),
  'Mobile tab swipes must suppress iOS edge history and horizontal page pan while preserving vertical scroll');
assert.ok(
  mobile.includes("const centerActive = Boolean(center && isActive(pathname, center))") &&
  mobile.includes("const active = !centerActive && isActive(pathname, item)") &&
  mobile.includes("aria-current={centerActive ? 'page' : undefined}") &&
  mobile.includes("vento-student-single-tabbar"),
  'Exactly one highlighted tab must be visible in one fixed shared bar on every student screen');

console.log('PASS: one responsive student frame, private profile photo and layered meeting-conflict protection');

const workspaceDensity = read('src/app/globals.css').split('/* V1 professional workspaces:')[1];
assert.ok(workspaceDensity, 'Professional shells have a desktop density standard');
assert.match(workspaceDensity, /@media \(min-width:1024px\)/);
assert.doesNotMatch(workspaceDensity, /\bzoom\s*:|transform\s*:\s*scale\(/, 'No artificial browser zoom or scaled layout');
assert.match(workspaceDensity,/--vk-desktop-sidebar:220px/);
assert.match(workspaceDensity,/--vk-desktop-topbar:56px/);
for (const marker of ['vk-desktop-workspace','vk-workspace-header','vk-workspace-main']) assert.ok(shell.includes(marker), marker);
assert.match(workspaceDensity,/max-width:1199px/);
console.log('PASS: compact desktop density of the professional shells without global zoom');
