import { useState, useMemo } from "react";
import { Card, Input, Toggle, SectionLabel } from "../components/ui.jsx";
import { monthlyBenefits, calcMonthEntries, estimateDeductions } from "../utils/calc.js";

import { YEN, fmtDate, currentMonth } from "../utils/fmt.js";
import { TeateSection } from "../components/TeateSection.jsx";

export function Settings({ settings, setSettings, entries, auditHistory, setAuditHistory }) {
  const [form, setForm] = useState(settings);
  const [auditMonth, setAuditMonth] = useState(currentMonth);
  const [auditBruto, setAuditBruto] = useState("");
  const [auditLiquido, setAuditLiquido] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));



  // Audit calc for selected month
  const { appBruto, appLiquido } = useMemo(() => {
    const monthEntries = entries.filter(e => e.date.slice(0, 7) === auditMonth);
    if (monthEntries.length === 0) return { appBruto: 0, appLiquido: 0 };
    const gross = calcMonthEntries(entries, settings, auditMonth).reduce((a, c) => a + c.grossPay, 0);
    const teate = monthlyBenefits(monthEntries, settings).reduce((a, t) => a + (t.amount || 0), 0);
    const grossWithTeate = gross + teate;
    const { netPay } = estimateDeductions(grossWithTeate, settings);
    return { appBruto: grossWithTeate, appLiquido: netPay };
  }, [auditMonth, entries, settings]);

  function saveSettings() {
    setSettings(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function saveAudit() {
    if (!auditBruto && !auditLiquido) return;
    const realBruto = parseFloat(auditBruto) || 0;
    const realLiquido = parseFloat(auditLiquido) || 0;
    const brutoAcc = realBruto > 0 ? Math.max(0, 100 - Math.abs(appBruto - realBruto) / realBruto * 100) : 0;
    const liquidoAcc = realLiquido > 0 ? Math.max(0, 100 - Math.abs(appLiquido - realLiquido) / realLiquido * 100) : 0;
    const record = { month: auditMonth, appBruto, appLiquido, realBruto, realLiquido, brutoAcc, liquidoAcc, savedAt: new Date().toISOString() };
    setAuditHistory(prev => [...prev.filter(a => a.month !== auditMonth), record].sort((a, b) => b.month.localeCompare(a.month)));
    setAuditBruto("");
    setAuditLiquido("");
  }

  const avgBrutoAcc = auditHistory.length > 0 ? auditHistory.reduce((a, r) => a + r.brutoAcc, 0) / auditHistory.length : null;
  const avgLiqAcc = auditHistory.length > 0 ? auditHistory.reduce((a, r) => a + r.liquidoAcc, 0) / auditHistory.length : null;

  function accColor(v) {
    if (v === null) return "var(--text-muted)";
    return v >= 95 ? "var(--positive)" : v >= 85 ? "var(--warning)" : "var(--negative)";
  }




  return (
    <div className="space-y-4 pb-24">
      <div>
        <div className="text-xs uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>Configurações</div>
        <h1 className="text-lg font-bold" style={{ color: "var(--text)" }}>Config</h1>
      </div>

      {/* Worker profile */}
      <Card>
        <SectionLabel>WE · empresa atual</SectionLabel>
        <div className="space-y-3 text-sm">
          <div>
            <strong>Pinto · histórico de 14 a 16/12/2026</strong>
            <p>¥1.900/h · 05:00–14:00 · 1h de intervalo · ¥15.200 por turno padrão</p>
            <p className="text-xs" style={{color:"var(--warning)"}}>Pagamento a confirmar · fora da previsão até confirmação em Jornada. Sem novos lançamentos a partir de 17/12.</p>
          </div>
          <div>
            <strong>WE · Rodas desde 14/12 · ¥16.250 por dia padrão</strong>
            <p>17:00–01:45 · ¥15.350 + ¥900 de transporte</p>
          </div>
          <div className="border-t pt-2" style={{borderColor:"var(--border)"}}>
            <strong>WE · Vuteq · ¥9.500 por dia trabalhado</strong>
            <p className="text-xs">Sem lançar dias automaticamente. Registre o horário real e eventual transporte adicional confirmado em Jornada.</p>
          </div>
        </div>
      </Card>
      <Card>
        <SectionLabel>Trabalhador</SectionLabel>
        <div className="space-y-3">
          <Input label="Nome" value={form.name} onChange={e => set("name", e.target.value)} placeholder="Seu nome completo" />
            <Input label="Idade" type="number" min="18" max="80" value={form.age} onChange={e => set("age", parseInt(e.target.value) || 0)} />
          <Input label="Prefeitura" value={form.prefecture} onChange={e => set("prefecture", e.target.value)} placeholder="ex: Aichi" />
        </div>
      </Card>
      <Card><SectionLabel>有給 · WE</SectionLabel><p className="text-sm">Admissão em 14/12/2026 na WE. A Pinto permanece somente no histórico.</p></Card>

      {/* Deductions */}
      <Card>
        <SectionLabel>Descontos & Seguros</SectionLabel>
        <div className="space-y-3">
          <Toggle label="Kousei Nenkin 厚生年金" note="Pensão — aprox. 9.15%" checked={form.pension !== false} onChange={v => set("pension", v)} />
          <Toggle label="Kenkou Hoken 健康保険" note="Saúde — aprox. 5.25% (Aichi-ken)" checked={form.healthInsurance !== false} onChange={v => set("healthInsurance", v)} />
          <Toggle label="Koyou Hoken 雇用保険" note="Seguro-desemprego — aprox. 0.6%" checked={form.employmentInsurance !== false} onChange={v => set("employmentInsurance", v)} />
          <Toggle label="Juumin Zei 住民税" note="Imposto municipal — aprox. 10%/ano" checked={form.municipalTax !== false} onChange={v => set("municipalTax", v)} />
          {form.age >= 40 && (
            <div className="rounded-lg p-2.5 text-xs" style={{ background: "rgba(96,165,250,0.08)", border: "1px solid rgba(96,165,250,0.2)", color: "var(--info)" }}>
              介護保険 (Kaigo Hoken) aplicado automaticamente — idade ≥40 · 0.82%
            </div>
          )}
          <div className="rounded-lg p-2.5 text-xs space-y-1" style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}>
            <div className="font-semibold" style={{ color: "var(--text-sub)" }}>Estimativa · Aichi-ken</div>
            <div>健康保険 10.5% total · 厚生年金 18.3% total · 介護 1.64% (40+)</div>
          </div>
        </div>
      </Card>


      {/* Audit */}
      <Card>
        <SectionLabel>🎯 Auditoria de Acertividade</SectionLabel>
        <div className="space-y-3">
          {auditHistory.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg p-2.5 text-center" style={{ background: "var(--bg-elevated)" }}>
                <div className="text-xs mb-0.5" style={{ color: "var(--text-muted)" }}>Média Bruto</div>
                <div className="text-base font-bold font-mono" style={{ color: accColor(avgBrutoAcc) }}>{avgBrutoAcc?.toFixed(1)}%</div>
              </div>
              <div className="rounded-lg p-2.5 text-center" style={{ background: "var(--bg-elevated)" }}>
                <div className="text-xs mb-0.5" style={{ color: "var(--text-muted)" }}>Média Líquido</div>
                <div className="text-base font-bold font-mono" style={{ color: accColor(avgLiqAcc) }}>{avgLiqAcc?.toFixed(1)}%</div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input type="month" value={auditMonth} onChange={e => setAuditMonth(e.target.value)}
                className="flex-1 rounded-lg px-3 py-2 text-sm focus:outline-none"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-mid)", color: "var(--text)" }}
              />
            </div>
            <div className="rounded-lg p-2.5 text-xs" style={{ background: "var(--bg-elevated)" }}>
              <div className="flex justify-between">
                <span style={{ color: "var(--text-muted)" }}>App calcula (bruto)</span>
                <span className="font-mono" style={{ color: "var(--text)" }}>{YEN(appBruto)}</span>
              </div>
              <div className="flex justify-between mt-1">
                <span style={{ color: "var(--text-muted)" }}>App calcula (líquido)</span>
                <span className="font-mono" style={{ color: "var(--text)" }}>{YEN(appLiquido)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs" style={{ color: "var(--text-muted)" }}>Holerite bruto (¥)</label>
                <input type="number" value={auditBruto} onChange={e => setAuditBruto(e.target.value)}
                  className="rounded-lg px-3 py-2 text-sm focus:outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-mid)", color: "var(--text)" }}
                  placeholder="0"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs" style={{ color: "var(--text-muted)" }}>Holerite líquido (¥)</label>
                <input type="number" value={auditLiquido} onChange={e => setAuditLiquido(e.target.value)}
                  className="rounded-lg px-3 py-2 text-sm focus:outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-mid)", color: "var(--text)" }}
                  placeholder="0"
                />
              </div>
            </div>
            <button onClick={saveAudit} className="w-full py-2 rounded-xl text-sm font-semibold" style={{ background: "var(--info)", color: "#fff" }}>
              Registrar Holerite Real
            </button>
          </div>

          {auditHistory.length > 0 && (
            <div className="space-y-1.5 border-t pt-3" style={{ borderColor: "var(--border)" }}>
              <div className="text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text-muted)" }}>Histórico</div>
              {auditHistory.map(r => (
                <div key={r.month} className="rounded-lg p-2.5" style={{ background: "var(--bg-elevated)" }}>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-medium" style={{ color: "var(--text)" }}>{r.month}</span>
                    <div className="flex gap-2">
                      <span className="text-xs font-mono" style={{ color: accColor(r.brutoAcc) }}>B:{r.brutoAcc.toFixed(0)}%</span>
                      <span className="text-xs font-mono" style={{ color: accColor(r.liquidoAcc) }}>L:{r.liquidoAcc.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="flex justify-between text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                    <span>App: {YEN(r.appBruto)} / {YEN(r.appLiquido)}</span>
                    <span>Real: {YEN(r.realBruto)} / {YEN(r.realLiquido)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <button
        onClick={saveSettings}
        className="w-full py-3 rounded-xl font-bold text-sm transition-all"
        style={{ background: saved ? "var(--positive)" : "var(--text)", color: saved ? "#fff" : "var(--bg)" }}
      >
        {saved ? "✓ Salvo!" : "Salvar Configurações"}
      </button>
    </div>
  );
}
