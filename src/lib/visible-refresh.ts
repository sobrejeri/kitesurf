/** One active request and one timer per surface. Foreground events share the same request. */
export function visibleRefresh(update: (signal: AbortSignal) => Promise<void>, delay: number, immediate = true, changes?: EventTarget) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: AbortController | undefined;
  let dirty = false;
  let stopped = false;
  const available = () => document.visibilityState === 'visible' && navigator.onLine !== false;
  const pause = () => {
    clearTimeout(timer);
    pending?.abort();
    pending = undefined;
    dirty = false;
  };
  const cycle = async () => {
    if (stopped) return;
    if (!available()) { pause(); return; }
    if (pending) return;
    clearTimeout(timer);
    const active = new AbortController();
    pending = active;
    // A stalled read must not keep the surface locked after a network change.
    timer = setTimeout(() => {
      if (pending !== active || stopped) return;
      pause();
      if (available()) timer = setTimeout(wake, delay);
    }, 15_000);
    try { await update(active.signal); }
    finally {
      if (active === pending) {
        clearTimeout(timer);
        pending = undefined;
        if (!stopped && available()) timer = setTimeout(wake, dirty ? 0 : delay);
        dirty = false;
      }
    }
  };
  const wake = () => { void cycle().catch(() => { /* transient failure: next cycle retries */ }); };
  const invalidate = () => {
    if (pending) dirty = true;
    else wake();
  };
  changes?.addEventListener('change', invalidate);
  const events = ['online', 'pageshow', 'focus'];
  for (const name of events) window.addEventListener(name, wake);
  window.addEventListener('offline', pause);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', wake);
  if (immediate) wake();
  else if (available()) timer = setTimeout(wake, delay);
  return () => {
    stopped = true;
    changes?.removeEventListener('change', invalidate);
    pause();
    for (const name of events) window.removeEventListener(name, wake);
    window.removeEventListener('offline', pause);
    window.removeEventListener('pagehide', pause);
    document.removeEventListener('visibilitychange', wake);
  };
}
