// Dates in Asia/Jerusalem. Used by the browser and by the functions.
export function todayInJerusalem(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}
