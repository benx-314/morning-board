// Local calendar-day helpers. Keys look like "2026-11-29" in the visitor's time zone.
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftDay(key, delta) {
  const date = parseDay(key);
  date.setDate(date.getDate() + delta);
  return dayKey(date);
}

export function dayLabel(key) {
  const today = dayKey();
  if (key === today) return 'Today';
  if (key === shiftDay(today, -1)) return 'Yesterday';
  return parseDay(key).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

// Calls fn whenever the calendar day changes (checked every minute and on tab focus).
export function onNewDay(fn) {
  let current = dayKey();
  const check = () => {
    const now = dayKey();
    if (now !== current) { current = now; fn(now); }
  };
  const timer = setInterval(check, 60_000);
  document.addEventListener('visibilitychange', check);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
}
