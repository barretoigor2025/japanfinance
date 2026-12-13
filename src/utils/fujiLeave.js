const dates = [
  "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
  "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11",
];

export function pendingLeave(entries) {
  return dates.filter(date => !entries.some(e => e.date === date || e.id === "fuji-" + date))
    .map(date => ({
      id: "fuji-" + date, date, dayType: "yukyu", yukyuPay: 15200,
      start: "", end: "", breakMinutes: 0, note: "Fujishouji · 有給",
    }));
}
