// A data de cada lançamento é a entrada do turno, em horário do Japão.
export const PINTO_LAST_DAY = "2026-12-16";
export const WORK_START = "2026-12-14";
export const WE_RECORDED_THROUGH = "2026-12-17";
export const PINTO_PENDING_NOTE = "Pagamento a confirmar";
export const WORK_MIGRATION_KEY = "workPeriod20261217";

export function reconcileWorkPeriod(entries) {
  const archived = entries.filter(e => e.company === "Pinto" && e.date > PINTO_LAST_DAY);
  const next = entries.filter(e => !archived.includes(e)).map(e => {
    if (e.company !== "Pinto" || e.date < WORK_START || e.date > PINTO_LAST_DAY) return e;
    if (String(e.note || "").includes(PINTO_PENDING_NOTE)) return e;
    return {...e, note: [e.note, PINTO_PENDING_NOTE].filter(Boolean).join(" · ")};
  });
  const dates = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
  for (const date of dates) {
    if (date <= PINTO_LAST_DAY && !next.some(e => e.date === date && e.company === "Pinto")) {
      next.push({id: "pinto-" + date, date, company: "Pinto", start: "05:00", end: "14:00", breakMinutes: 60, dayType: "normal", note: PINTO_PENDING_NOTE});
    }
    if (date <= WE_RECORDED_THROUGH && !next.some(e => e.date === date && e.company === "WE")) {
      next.push({id: "we-" + date, date, company: "WE", start: "17:00", end: "01:45", breakMinutes: 0, dayType: "normal", daily: 15350, commute: 900, note: ""});
    }
  }
  return {next, archived};
}
