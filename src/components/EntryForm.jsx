import { useState, useMemo } from "react";
import { Input, BottomSheet, Pills } from "./ui.jsx";
import { calcDay, DAY_TYPES, checkConflict, isVuteqRoute, VUTEQ_DAILY } from "../utils/calc.js";
import { YEN, formatMinutes } from "../utils/fmt.js";
import { PINTO_LAST_DAY, PINTO_PENDING_NOTE } from "../utils/workPeriod.js";

export function EntryForm({ initial, settings, onSave, onClose, entries = [] }) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  const [form, setForm] = useState(initial ? {...initial, yukyuPay: initial.yukyuPay ?? (initial.dayType==="yukyu" && initial.company ? (initial.company==="WE"?15350:15200) : undefined)} : {
    date: today, company: "WE", start: "17:00", end: "01:45", breakMinutes: 0,
    dayType: "normal", daily: 15350, commute: 900, note: "",
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const calc = useMemo(() => {
    try { return calcDay(form, settings); } catch { return null; }
  }, [form, settings]);

  const vuteq = form.company === "WE" && isVuteqRoute(form.route);
  function changeRoute(route) {
    setForm(f => {
      const wasVuteq = isVuteqRoute(f.route);
      const nextVuteq = isVuteqRoute(route);
      if (wasVuteq === nextVuteq) return {...f, route};
      return {...f, route, daily: nextVuteq ? VUTEQ_DAILY : 15350, commute: nextVuteq ? 0 : 900, ...(nextVuteq ? {start:"", end:"", breakMinutes:0, breakStart:""} : {})};
    });
  }

  const conflict = form.dayType !== "yukyu" ? checkConflict(form, entries, initial?.id) : null;
  const isDobra = form.start === "05:45" && form.end === "03:45" && Number(form.breakMinutes) === 120;

  const breakOptions = [
    { value: 0, label: "Sem" },
    { value: 30, label: "30m" },
    { value: 45, label: "45m" },
    { value: 60, label: "1h" },
  ];

  const duplicateLeave = form.company && entries.some(e=>e.id!==initial?.id && e.date===form.date && e.company===form.company && (e.dayType==="yukyu" || form.dayType==="yukyu"));
  const pintoAfterEnd = form.company === "Pinto" && form.date > PINTO_LAST_DAY;
  const invalid = (vuteq && form.date > today) || pintoAfterEnd || duplicateLeave || (!form.company && form.date >= "2026-12-14") || (form.company && form.date < "2026-12-14") || (form.dayType==="yukyu" && form.company && !(Number(form.yukyuPay)>0)) || !form.date || conflict?.duplicate || (form.dayType !== "yukyu" &&
    (!form.start || !form.end || form.start === form.end || !(calc?.totalMin > 0))) ||
    (form.company === "WE" && [vuteq ? VUTEQ_DAILY : form.daily, form.commute].some(v => v === "" || Number(v) < 0));
  function handleSave() {
    const next = { ...form, breakMinutes: Number(form.breakMinutes), id: initial?.id || Date.now().toString() };
    if (vuteq && form.dayType !== "yukyu") {
      next.daily = VUTEQ_DAILY;
      next.commute = Number(form.commute ?? 0);
    }
    if (form.company === "Pinto" && form.paymentStatus === "confirmed") {
      next.note = String(form.note || "").split(" · ").filter(part => part !== PINTO_PENDING_NOTE).join(" · ");
    }
    onSave(next);
  }

  return (
    <BottomSheet onClose={onClose} title={initial?.id ? "Editar Lançamento" : "Novo Lançamento"}>
      <div className="p-4 space-y-4">
        <Input label="Data" type="date" value={form.date} onChange={e => set("date", e.target.value)} />

        <div className="grid grid-cols-2 gap-2">
          {[
            ...(form.date <= PINTO_LAST_DAY ? [["Pinto", "05:00", "14:00", 60]] : []),
            ["WE", "17:00", "01:45", 0],
            ...(form.date < "2026-12-14" ? [["", "05:45", "17:00", 60]] : []),
          ].map(([company, start, end, breakMinutes]) => {
            const active = (form.company || "") === company;
            return <button key={company} className="rounded-xl py-2 text-xs"
              style={{background: active ? "var(--text)" : "var(--bg-elevated)", color: active ? "var(--bg)" : "var(--text)"}}
              onClick={() => setForm(f => ({...f, company, yukyuPay: undefined, start, end, breakMinutes, breakStart: "", dayType: "normal",
                route: company === "WE" ? f.route : "", paymentStatus: company === "Pinto" && f.company === "Pinto" ? f.paymentStatus : undefined, note: company === "Pinto" && !initial?.id && !f.note ? PINTO_PENDING_NOTE : f.note === PINTO_PENDING_NOTE && company !== "Pinto" ? "" : f.note,
                daily: f.daily ?? 15350, commute: f.commute ?? 900 }))}>
              <strong className="block text-sm">{company || "Anterior"}</strong>
              {company ? start + "–" + end : "Personalizar"}
            </button>;
          })}
        </div>
        {form.company === "WE" && form.dayType !== "yukyu" ? <>
          <Input label="Linha (vazio = Rodas)" value={form.route || ""} onChange={e => changeRoute(e.target.value)} placeholder="Rodas, Vuteq ou outra linha" />
          <div className="flex gap-2">
            <button type="button" className="rounded-lg px-3 py-2 text-xs" style={{background:"var(--bg-elevated)"}} onClick={()=>changeRoute("")}>Rodas</button>
            <button type="button" className="rounded-lg px-3 py-2 text-xs" style={{background:"var(--bg-elevated)"}} onClick={()=>changeRoute("Vuteq")}>Vuteq</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Diária (¥)" type="number" min="0" value={vuteq ? VUTEQ_DAILY : form.daily ?? 15350} readOnly={vuteq} onChange={e => set("daily", e.target.value)} />
            <Input label="Transporte (¥)" type="number" min="0" value={form.commute ?? (vuteq ? 0 : 900)} onChange={e => set("commute", e.target.value)} />
          </div>
          <p className="text-xs">{vuteq ? "¥9.500 por dia trabalhado. Informe transporte adicional apenas se confirmado. Use a data real de entrada." : "A diária é fixa. Ajuste o valor se mudar a rota. Use a data de entrada."}</p>
        </> : null}
        {vuteq && form.date > today && <p className="text-xs" style={{color:"var(--warning)"}}>Registre somente dias já trabalhados.</p>}
        {form.company === "Pinto" && <>
          <p className="text-xs">¥1.900/h · Histórico até 16/12/2026. Ajuste o horário e o intervalo abaixo.</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.paymentStatus === "confirmed"} onChange={e => set("paymentStatus", e.target.checked ? "confirmed" : "pending")} />
            Pagamento confirmado (incluir na previsão)
          </label>
          {calc?.paymentPending && <p className="text-xs" style={{color:"var(--warning)"}}>Pendente: {YEN(calc.pendingPay)} · fora da previsão. Horas preservadas.</p>}
        </>}
        {pintoAfterEnd && <p className="text-xs" style={{color:"var(--warning)"}}>Último dia da Pinto: 16/12/2026. Selecione WE para lançar esta data.</p>}
        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>Tipo de Dia</label>
          <select
            value={form.dayType}
            onChange={e => setForm({...form, dayType:e.target.value, yukyuPay:e.target.value==="yukyu" ? (form.company==="WE"?15350:15200) : undefined})}
            className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-mid)", color: "var(--text)" }}
          >
            {DAY_TYPES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
          {!form.company && (
          <div className="flex gap-1.5">
            <button
              onClick={() => setForm(f => ({ ...f, dayType: "normal", start: "05:45", end: "17:00", breakMinutes: 60 }))}
              className="flex-1 py-1.5 rounded-lg text-xs font-bold border-2 transition-all whitespace-nowrap"
              style={{
                borderColor: "var(--warning)",
                background: form.start === "05:45" && form.end === "17:00" ? "var(--warning)" : "transparent",
                color: form.start === "05:45" && form.end === "17:00" ? "var(--bg)" : "var(--warning)",
              }}
            >☀️ 昼勤</button>
            <button
              onClick={() => setForm(f => ({ ...f, dayType: "normal", start: "17:00", end: "03:45", breakMinutes: 60 }))}
              className="flex-1 py-1.5 rounded-lg text-xs font-bold border-2 transition-all whitespace-nowrap"
              style={{
                borderColor: "var(--night)",
                background: form.start === "17:00" && form.end === "03:45" ? "var(--night)" : "transparent",
                color: form.start === "17:00" && form.end === "03:45" ? "#fff" : "var(--night)",
              }}
            >🌙 夜勤</button>
            <button
              onClick={() => setForm(f => ({ ...f, dayType: "normal", start: "05:45", end: "03:45", breakMinutes: 120 }))}
              className="flex-1 py-1.5 rounded-lg text-xs font-bold border-2 transition-all whitespace-nowrap"
              style={{
                borderColor: "var(--info)",
                background: isDobra ? "var(--info)" : "transparent",
                color: isDobra ? "#fff" : "var(--info)",
              }}
            >⚡ Dobra</button>
          </div>
          )}
        </div>


        {form.dayType !== "yukyu" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Entrada" type="time" value={form.start} onChange={e => set("start", e.target.value)} />
              <Input label="Saída" type="time" value={form.end} onChange={e => set("end", e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>Intervalo</label>
              <div className="flex gap-2 items-center">
                <Pills
                  options={breakOptions}
                  value={breakOptions.find(b => b.value === Number(form.breakMinutes))?.value ?? -1}
                  onChange={v => set("breakMinutes", v)}
                />
                <input
                  type="number" min="0" max="480"
                  value={form.breakMinutes}
                  onChange={e => set("breakMinutes", e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-16 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-mid)", color: "var(--text)" }}
                />
                <span className="text-xs" style={{ color: "var(--text-muted)" }}>min</span>
              </div>
            </div>

            {Number(form.breakMinutes) > 0 && (
              <div className="space-y-1">
                <Input
                  label="Início do intervalo (opcional)"
                  type="time"
                  value={form.breakStart || ""}
                  onChange={e => set("breakStart", e.target.value)}
                />
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Só importa em turnos que passam pela madrugada (22h–5h): sem isso, o intervalo dentro desse horário é contado como se fosse hora noturna trabalhada.
                </p>
              </div>
            )}
          </>
        )}

        <Input label="Observação" value={form.note} onChange={e => set("note", e.target.value)} placeholder="opcional" />

        {/* Conflict warning */}
        {conflict && (
          <div className="rounded-xl p-3" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>
            <div className="text-xs font-semibold" style={{ color: "var(--negative)" }}>⚠️ Conflito de horário</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--negative)" }}>{conflict.message}</div>
          </div>
        )}

        {duplicateLeave && <p>Já existe lançamento para essa empresa nessa data.</p>}
        {form.dayType==="yukyu" && form.company && <Input label="Valor do 有給 (¥)" type="number" min="1" value={form.yukyuPay ?? ""} onChange={e=>set("yukyuPay",Number(e.target.value))}/>} 
        {form.dayType === "yukyu" && (
          <div className="rounded-xl p-3 text-center" style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)" }}>
            <div className="text-sm font-semibold" style={{ color: "var(--positive)" }}>有給休暇</div>
            <div className="text-lg font-mono font-bold mt-1" style={{ color: "var(--positive)" }}>{YEN(calc?.grossPay)}</div>
          </div>
        )}

        {/* Quick preview */}
        {form.dayType !== "yukyu" && calc && calc.totalHours > 0 && (
          <div className="rounded-xl p-3" style={{ background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xs mb-0.5" style={{ color: "var(--text-muted)" }}>Total</div>
                <div className="text-sm font-mono font-bold" style={{ color: "var(--text)" }}>{formatMinutes(calc.totalMin)}</div>
              </div>
              <div>
                <div className="text-xs mb-0.5" style={{ color: "var(--text-muted)" }}>HE</div>
                <div className="text-sm font-mono font-bold" style={{ color: "var(--warning)" }}>{formatMinutes(calc.overtimeDailyMin)}</div>
              </div>
              <div>
                <div className="text-xs mb-0.5" style={{ color: "var(--text-muted)" }}>Bruto</div>
                <div className="text-sm font-mono font-bold" style={{ color: "var(--positive)" }}>{YEN(calc.grossPay)}</div>
              </div>
            </div>
            {calc.nightHours > 0 && (
              <div className="mt-2 text-xs text-center" style={{ color: "var(--night)" }}>🌙 {formatMinutes(calc.nightMin)} noturno</div>
            )}
          </div>
        )}
      </div>

      <div className="flex gap-2 px-4 pb-4">
        <button onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm" style={{ border: "1px solid var(--border-mid)", color: "var(--text-sub)" }}>Cancelar</button>
        <button disabled={invalid} onClick={handleSave} className="disabled:opacity-40 flex-1 py-2.5 rounded-xl font-semibold text-sm" style={{ background: "var(--text)", color: "var(--bg)" }}>Salvar</button>
      </div>
    </BottomSheet>
  );
}
