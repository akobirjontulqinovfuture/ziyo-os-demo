// Asia/Tashkent is UTC+5 all year (no DST), so date math is exact.
export const TZ = "Asia/Tashkent";

export function todayTashkent(now = new Date()): string {
  return new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}
export function nowMinTashkent(now = new Date()): number {
  const d = new Date(now.getTime() + 5 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
export function hhmm(t: string | null | undefined) {
  return t ? t.slice(0, 5) : "";
}
