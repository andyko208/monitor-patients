// Date/duration formatting, ported verbatim from the prototype. `now` is injected
// (defaulting to Date.now) so relative-time output is deterministic under test.

export function formatDate(value: string | null): string {
  if (!value) return "not completed";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

function minutesSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

// Duration between two ISO timestamps, as "m:ss".
export function formatDuration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) return "0:00";
  const start = new Date(startedAt).getTime();
  const end = new Date(completedAt).getTime();
  const diffSecs = Math.max(0, Math.floor((end - start) / 1000));
  return minutesSeconds(diffSecs);
}

// A raw seconds count (e.g. summary.duration), as "m:ss".
export function formatSeconds(totalSeconds: number): string {
  return minutesSeconds(Math.max(0, Math.floor(totalSeconds)));
}

export function formatRelativeTime(
  completedAt: string | null,
  startedAt: string,
  now: number = Date.now(),
): string {
  const target = new Date(completedAt ?? startedAt).getTime();
  const diffMins = Math.floor((now - target) / 60000);
  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}
