import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const home = read('src/app/aluno/(app)/inicio/page.tsx');
const search = read('src/components/student/lesson-search.tsx');

// The homepage has two branches: returning students see their next lesson,
// new students see one photo, the promise and the booking search.
assert.match(home, /<HomeDashboard bookings=\{bookings\}/, 'Returning students must continue to receive their personal lessons dashboard');
assert.match(home, /const returning\s*=\s*bookings\.length\s*>\s*0/, 'The branch depends on the bookings of the student');
const photo = home.match(/<img\s+src="\/images\/([\w-]+\.(?:webp|jpg))" alt="([^"]+)"/);
assert.ok(photo, 'The first visit opens with a described photograph');
assert.ok(statSync('public/images/' + photo[1]).size > 60_000, 'The welcome photo must not be a pixelated thumbnail');
assert.equal((home.match(/<h1\b/g) ?? []).length, 1, 'A single welcome title for phone and computer');
assert.ok(home.indexOf('<LessonSearch') > home.indexOf('id="welcome-title"') &&
  home.includes('studentLevel={kiteLevel?.effective'),
  'New students must keep the lesson search below the banner, respecting the selected level');
assert.ok(search.includes('id="buscar-aula"') && search.includes('action="/aluno/reservar"'),
  'The search action must still lead to the existing reservation route');
assert.ok(search.includes('name="horas"') && search.includes('setHours'),
  'Booking must keep adjustable hours, pricing and selected hours submitted');
assert.ok(home.includes('getStudentBookingInstructorAvatar') &&
  home.includes('instructorPhotoUrl={instructorPhotoUrl}'),
  'Returning students keep the actual instructor photo where available');

// The app must use the same official owner-supplied artwork in every header.
const officialSource = read('src/components/official-logo.tsx');
const transparentLogo = readFileSync('public/images/ventokite-logo-transparente.png');
assert.ok(transparentLogo.length > 30_000 && transparentLogo.subarray(1, 4).toString() === 'PNG'
  && transparentLogo[25] === 6,
  'VentoKite logo must be a real RGBA PNG with a transparency channel');
assert.ok(officialSource.includes('ventokite-logo-transparente.png') &&
  !officialSource.includes('ventokite-logo-oficial.webp'),
  'OfficialLogo must load the transparent official brand PNG, never the white-backed source');
for (const [name, path] of [
  ['student sign-in frame', 'src/components/auth/student-auth-frame.tsx'],
  ['partner/workspace headers', 'src/components/student/sunset.tsx'],
  ['student and staff shells', 'src/components/shells.tsx'],
]) assert.ok(read(path).includes('OfficialLogo'), name + ' should use the official wordmark');

console.log('PASS: student home branches, booking route and official logo');
