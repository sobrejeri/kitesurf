// Pure eligibility planner for a future service-only offline queue worker.
// It never reads or writes a database. Callers must enforce authorization,
// locking, and recheck eligibility transactionally before advancing an offer.
export function planExpiredQueueBatch(rows, options = {}) {
  const { now, activatedAt, limit = 25, maxAgeMinutes = 15 } = options;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new RangeError('invalid batch limit');
  if (!Number.isSafeInteger(maxAgeMinutes) || maxAgeMinutes < 1 || maxAgeMinutes > 1440) throw new RangeError('invalid age window');
  const current = Date.parse(now);
  const activation = Date.parse(activatedAt);
  if (!Number.isFinite(current) || !Number.isFinite(activation) || activation > current) throw new TypeError('invalid worker timestamps');
  if (!Array.isArray(rows)) throw new TypeError('rows must be an array');
  const seen = new Set();
  const eligible = [];
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(row.id)) continue;
    if (row.status !== 'searching' || seen.has(row.id)) continue;
    const created = Date.parse(row.created_at);
    const requestEnd = Date.parse(row.expires_at);
    if (!Number.isFinite(requestEnd)) continue;
    // Nested offers may expire well before the overall search deadline.
    let deadline = requestEnd;
    if (Array.isArray(row.instructor_offers)) {
      for (const offer of row.instructor_offers) {
        if (!['offered', 'suggested'].includes(offer?.status)) continue;
        const end = Date.parse(offer.expires_at);
        if (Number.isFinite(end) && end >= created) deadline = Math.min(deadline, end);
      }
    }
    if (!Number.isFinite(created) || !Number.isFinite(deadline)) continue;
    // Reject inconsistent fixtures before considering an offline mutation.
    if (created > current || deadline < created) continue;
    // Legacy requests must be triaged, never silently reprocessed.
    if (created < activation || deadline > current || deadline < current - maxAgeMinutes * 60000) continue;
    seen.add(row.id);
    eligible.push({ id: row.id, deadline });
  }
  eligible.sort((a, b) => a.deadline - b.deadline || a.id.localeCompare(b.id));
  return eligible.slice(0, limit).map(({ id }) => id);
}
