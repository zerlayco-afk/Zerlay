/** One date style across the app: "2 Dec 2026" and "2 Dec 2026, 06:32". Pass the user's timezone when rendering on the server. */
export function fmtDate(v: string | Date, timeZone?: string) {
  return new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });
}
export function fmtDateTime(v: string | Date, timeZone?: string) {
  return new Date(v).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
}
