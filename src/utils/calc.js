import { parseTime } from "./fmt.js";

export const DAY_TYPES = [
  { value: "normal",  label: "Normal" },
  { value: "saturday", label: "Sábado (6º dia)" },
  { value: "sunday",  label: "Domingo" },
  { value: "holiday", label: "Feriado Legal" },
  { value: "yukyu",   label: "有給休暇 (Folga Remunerada)" },
];

// Regras da 藤商事 (cooperativa de caminhoneiros, Aichi-ken), conferidas
// contra o holerite de julho/2026. Este app é de uso pessoal, uma única
// pessoa numa única empresa — por isso não há modo "personalizado": as
// regras abaixo SÃO a empresa.
const COMPANY_RULES = {
  // dailyHours só é usado como aproximação na pré-visualização de um único
  // lançamento (antes de salvar) e no modal de detalhe — sem o contexto da
  // semana inteira, calcDay cai de volta pro limite diário. O cálculo do
  // mês inteiro (calcMonthEntries) sempre usa o banco de horas semanal.
  dailyHours: 8,
  weeklyHours: 40,
  overtimeRate: 0.25,
  overtimeHighRate: 0.50,
  monthlyOvertimeThreshold: 60,
  nightStart: 22,
  nightEnd: 5,
  nightRate: 0.25,
  holidayRate: 0.35,
};

const AICHI_RATES = {
  kenkouHoken: 0.0525,
  kouseiNenkin: 0.0915,
  kaigoHoken: 0.0082,
  koyouHoken: 0.006,
};

export function getRules() {
  return COMPANY_RULES;
}

// breakStartMin/breakMins são opcionais: quando informados, excluem do
// noturno a parte do intervalo que cai dentro da janela de 22h–5h — sem
// isso, minutos de intervalo (não trabalhados) dentro da madrugada eram
// contados como se fossem hora noturna paga.
function calcNightMinutes(startMin, endMin, rules, breakStartMin, breakMins) {
  const nightStart = (rules.nightStart || 22) * 60;
  const nightEnd = (rules.nightEnd || 5) * 60;
  const dayLen = 24 * 60;

  // Build night windows for current day and next day
  const windows = [
    [nightStart, dayLen],
    [0, nightEnd],
    [nightStart + dayLen, dayLen + dayLen],
    [dayLen, dayLen + nightEnd],
  ];

  const shiftLen = endMin > startMin ? endMin - startMin : endMin + dayLen - startMin;
  const normEnd = endMin > startMin ? endMin : endMin + dayLen;

  function windowOverlap(oStartBase, oEndBase) {
    let mins = 0;
    for (const [ws, we] of windows) {
      const oStart = Math.max(oStartBase, ws);
      const oEnd = Math.min(oEndBase, we);
      if (oEnd > oStart) mins += oEnd - oStart;
    }
    return mins;
  }

  let nightMins = windowOverlap(startMin, normEnd);

  if (breakStartMin != null && breakMins > 0) {
    let bStart = breakStartMin;
    if (bStart < startMin) bStart += dayLen;
    const bEnd = bStart + breakMins;
    // Limita o intervalo aos limites do próprio turno — um horário de
    // intervalo digitado fora do turno (por engano) não deve descontar nada.
    const clampedStart = Math.max(bStart, startMin);
    const clampedEnd = Math.min(bEnd, normEnd);
    if (clampedEnd > clampedStart) {
      nightMins = Math.max(0, nightMins - windowOverlap(clampedStart, clampedEnd));
    }
  }

  return Math.min(nightMins, shiftLen);
}

export const VUTEQ_DAILY = 9500;

export function isVuteqRoute(route) {
  return ["vuteq", "vutech", "vutec", "ビューテック"].includes(String(route || "").trim().toLowerCase());
}

// Historical work remains recorded. Only an explicit confirmation releases Pinto's pay.
export function isPaymentPending(entry) {
  return entry.company === "Pinto" && entry.paymentStatus !== "confirmed";
}

export function calcDay(entry, settings, monthlyOvertimeSoFar = 0, overrideSplit = null) {
  const nominal = calcNominalDay(entry, settings, monthlyOvertimeSoFar, overrideSplit);
  if (!isPaymentPending(entry)) return nominal;
  return {
    ...nominal, paymentPending: true, pendingPay: nominal.grossPay, nominal,
    grossPay: 0, normalPay: 0, overtimePay: 0, nightPay: 0, holidayPay: 0, satSunPay: 0,
  };
}

function calcNominalDay(entry, settings, monthlyOvertimeSoFar = 0, overrideSplit = null) {
  const rules = getRules(settings);
  const rate = entry.company === "Pinto" ? 1900 : settings.hourlyRate || 0;

  if (entry.dayType === "yukyu") {
    const pay = entry.yukyuPay ?? 8 * rate;
    return {
      totalMin: 480, totalHours: 8,
      normalMin: 480, normalHours: 8,
      overtimeDailyMin: 0, overtimeHours: 0,
      nightMin: 0, nightHours: 0,
      isHoliday: false, isSaturday: false, isSunday: false, isYukyu: true,
      normalPay: pay, overtimePay: 0, nightPay: 0, holidayPay: 0, satSunPay: 0,
      grossPay: pay,
      breakdown: { isYukyu: true, overtimeNormal: 0, overtimeHigh: 0, nightHours: 0, jpSaturdayIsAllOT: false, rates: { overtimeRate: rules.overtimeRate, nightRate: rules.nightRate, holidayRate: rules.holidayRate } },
    };
  }

  const startMin = parseTime(entry.start);
  let endMin = parseTime(entry.end);
  const breakMins = parseInt(entry.breakMinutes || 0, 10);

  // Handle overnight shifts
  const rawDuration = endMin > startMin ? endMin - startMin : endMin + 1440 - startMin;
  const totalMin = Math.max(0, rawDuration - breakMins);
  const totalHours = totalMin / 60;

  const breakStartMin = entry.breakStart ? parseTime(entry.breakStart) : null;
  const nightMin = calcNightMinutes(startMin, endMin > startMin ? endMin : endMin + 1440, rules, breakStartMin, breakMins);
  const nightHours = nightMin / 60;

  if (entry.company === "WE") {
    const vuteq = isVuteqRoute(entry.route);
    const daily = vuteq ? VUTEQ_DAILY : Number(entry.daily ?? 15350);
    // Do not assume a second transport allowance when none was recorded.
    const commute = Number(entry.commute ?? (vuteq ? 0 : 900));
    return {
      totalMin, totalHours, normalMin: totalMin, normalHours: totalHours,
      nightMin, nightHours, overtimeDailyMin: 0, overtimeHours: 0,
      daily, commute, grossPay: daily + commute, normalPay: daily + commute,
      overtimePay: 0, nightPay: 0, holidayPay: 0, satSunPay: 0,
      breakdown: { overtimeNormal: 0, overtimeHigh: 0, nightHours, rates: rules },
    };
  }

  const isHoliday = entry.dayType === "holiday";
  const isSaturday = entry.dayType === "saturday";
  const isSunday = entry.dayType === "sunday";
  const jpSaturdayIsAllOT = isSaturday;

  const dailyLimit = (rules.dailyHours || 8) * 60;
  let overtimeDailyMin = 0;
  let normalMin = totalMin;

  if (jpSaturdayIsAllOT) {
    overtimeDailyMin = totalMin;
    normalMin = 0;
  } else if (isHoliday) {
    // normalMin/overtimeDailyMin não afetam o pagamento em feriado (pago via
    // holidayPay abaixo), então não precisam de tratamento especial aqui.
  } else if (overrideSplit) {
    // Usado pelo modo de banco de horas semanal (calcMonthEntries): a
    // divisão normal/extra já foi decidida com base no total da semana,
    // não no limite diário de 8h.
    normalMin = overrideSplit.normalMin;
    overtimeDailyMin = overrideSplit.overtimeDailyMin;
  } else {
    overtimeDailyMin = Math.max(0, totalMin - dailyLimit);
    normalMin = Math.min(totalMin, dailyLimit);
  }

  const overtimeHours = overtimeDailyMin / 60;
  const normalHours = normalMin / 60;

  // Monthly OT tiers
  const threshold = (rules.monthlyOvertimeThreshold || 60) * 60;
  const soFarMins = monthlyOvertimeSoFar * 60;
  const afterMins = soFarMins + overtimeDailyMin;
  let overtimeHighMin = 0;
  let overtimeNormalMin = overtimeDailyMin;
  if (afterMins > threshold) {
    overtimeHighMin = Math.min(overtimeDailyMin, afterMins - threshold);
    overtimeNormalMin = overtimeDailyMin - overtimeHighMin;
  }

  // Pay calculations
  let normalPay, overtimePay = 0, nightPay, holidayPay = 0, satSunPay = 0;

  if (isHoliday) {
    holidayPay = totalHours * rate * rules.holidayRate;
    normalPay = totalHours * rate;
  } else {
    normalPay = normalHours * rate;
    // 1 + rate: overtime hours are paid base + premium (e.g. 1.25x for 25% OT)
    overtimePay = (overtimeNormalMin / 60) * rate * (1 + rules.overtimeRate)
      + (overtimeHighMin / 60) * rate * (1 + (rules.overtimeHighRate || 0.5));
  }

  nightPay = nightHours * rate * rules.nightRate;

  const grossPay = normalPay + overtimePay + nightPay + holidayPay + satSunPay;

  return {
    totalMin, totalHours: Math.round(totalHours * 100) / 100,
    normalMin, normalHours: Math.round(normalHours * 100) / 100,
    overtimeDailyMin, overtimeHours: Math.round(overtimeHours * 100) / 100,
    nightMin, nightHours: Math.round(nightHours * 100) / 100,
    isHoliday, isSaturday, isSunday, isYukyu: false,
    normalPay: Math.round(normalPay),
    overtimePay: Math.round(overtimePay),
    nightPay: Math.round(nightPay),
    holidayPay: Math.round(holidayPay),
    satSunPay: Math.round(satSunPay),
    grossPay: Math.round(grossPay),
    breakdown: {
      isYukyu: false,
      overtimeNormal: overtimeNormalMin / 60,
      overtimeHigh: overtimeHighMin / 60,
      nightHours,
      jpSaturdayIsAllOT,
      rates: { overtimeRate: rules.overtimeRate, overtimeHighRate: rules.overtimeHighRate || 0.5, nightRate: rules.nightRate, holidayRate: rules.holidayRate },
    },
  };
}

// Faixas do imposto de renda (aproximação simplificada — não é a tabela
// oficial de retenção na fonte do Japão, que também considera número de
// dependentes). Cada faixa é aplicada só na fatia que excede o limite
// anterior, como um imposto progressivo de verdade: quem cai levemente
// acima de um limite não paga a alíquota maior sobre o valor inteiro.
const INCOME_TAX_BRACKETS = [
  { limit: 88000, rate: 0 },
  { limit: 162500, rate: 0.05 },
  { limit: 300000, rate: 0.10 },
  { limit: 500000, rate: 0.20 },
  { limit: Infinity, rate: 0.23 },
];

function progressiveIncomeTax(taxable) {
  let tax = 0;
  let prevLimit = 0;
  for (const { limit, rate } of INCOME_TAX_BRACKETS) {
    if (taxable <= prevLimit) break;
    tax += (Math.min(taxable, limit) - prevLimit) * rate;
    prevLimit = limit;
  }
  return tax;
}

function isoWeekStart(dateStr) {
  const d = new Date(dateStr + "T12:00:00");
  const day = (d.getDay() + 6) % 7; // Mon=0..Sun=6
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
}

// Calcula os lançamentos de um mês usando banco de horas semanal (limite
// de weeklyHours por semana, ao invés de dailyHours por dia) — é assim
// que a empresa (cooperativa de caminhoneiros com jornada variável,
// 変形労働時間制) paga os turnos longos de "dobra" na prática, conferido
// contra o holerite real. A separação mensal em hora extra normal/alta
// (limiar de 60h) continua igual.
//
// Recebe TODOS os lançamentos (não só os do mês): quando o mês começa no
// meio de uma semana ISO, os dias já trabalhados no fim do mês anterior
// contam pra semana compartilhada, senão a semana "reinicia" zerada e a
// hora extra dos primeiros dias do mês fica subestimada. Só os
// lançamentos do mês pedido entram no resultado.
export function calcMonthEntries(allEntries, settings, month) {
  const rules = getRules(settings);
  const sorted = [...allEntries].sort((a, b) => a.date.localeCompare(b.date));

  const weekCtxStart = isoWeekStart(`${month}-01`);
  const [y, m] = month.split("-").map(Number);
  const monthEnd = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  const windowEntries = sorted.filter(e => e.date >= weekCtxStart && e.date <= monthEnd);

  const weeklyLimit = (rules.weeklyHours || 40) * 60;
  const weekRunningMin = {};

  const splits = windowEntries.map(e => {
    if (e.company || e.dayType === "yukyu" || e.dayType === "holiday" || e.dayType === "saturday") {
      return null; // esses casos não usam overrideSplit (ver calcDay)
    }
    const startMin = parseTime(e.start);
    const endMin = parseTime(e.end);
    const breakMins = parseInt(e.breakMinutes || 0, 10);
    const rawDuration = endMin > startMin ? endMin - startMin : endMin + 1440 - startMin;
    const totalMin = Math.max(0, rawDuration - breakMins);

    const week = isoWeekStart(e.date);
    const before = weekRunningMin[week] || 0;
    weekRunningMin[week] = before + totalMin;

    const normalMin = Math.max(0, Math.min(totalMin, weeklyLimit - before));
    return { normalMin, overtimeDailyMin: totalMin - normalMin };
  });

  const accOT = new Map();
  const results = [];
  windowEntries.forEach((e, i) => {
    if (e.date.slice(0, 7) !== month) return; // contexto da semana anterior, fora do resultado
    const prior = accOT.get(e.company) || 0;
    const c = calcDay(e, settings, prior, splits[i]);
    accOT.set(e.company, prior + c.overtimeHours);
    results.push(c);
  });
  return results;
}

export function estimateDeductions(grossMonthly, settings) {
  const deductions = [];

  if (settings.healthInsurance !== false) {
    const amount = Math.round(grossMonthly * AICHI_RATES.kenkouHoken);
    deductions.push({ name: "健康保険", label: "Kenkou Hoken", amount, rate: AICHI_RATES.kenkouHoken });
  }
  if (settings.pension !== false) {
    const amount = Math.round(grossMonthly * AICHI_RATES.kouseiNenkin);
    deductions.push({ name: "厚生年金", label: "Kousei Nenkin", amount, rate: AICHI_RATES.kouseiNenkin });
  }
  if (settings.age >= 40) {
    const amount = Math.round(grossMonthly * AICHI_RATES.kaigoHoken);
    deductions.push({ name: "介護保険", label: "Kaigo Hoken (40+)", amount, rate: AICHI_RATES.kaigoHoken });
  }
  if (settings.employmentInsurance !== false) {
    const amount = Math.round(grossMonthly * AICHI_RATES.koyouHoken);
    deductions.push({ name: "雇用保険", label: "Koyou Hoken", amount, rate: AICHI_RATES.koyouHoken });
  }

  const socialSecurity = deductions.reduce((a, d) => a + d.amount, 0);
  const taxable = Math.max(0, grossMonthly - socialSecurity);

  const incomeTax = Math.round(progressiveIncomeTax(taxable));
  if (incomeTax > 0) {
    deductions.push({ name: "所得税", label: "Shotoku Zei (est.)", amount: incomeTax, rate: null });
  }

  if (settings.municipalTax !== false) {
    const amount = Math.round(grossMonthly * (0.10 / 12));
    deductions.push({ name: "住民税", label: "Juumin Zei (est.)", amount, rate: 0.10 / 12 });
  }

  const totalDeductions = deductions.reduce((a, d) => a + d.amount, 0);
  const netPay = Math.max(0, grossMonthly - totalDeductions);

  return { deductions, totalDeductions, netPay, totalRate: grossMonthly ? totalDeductions / grossMonthly : 0 };
}

export function workLabel(entry) {
  return entry.company === "WE" && entry.route?.trim() ? "WE · " + (isVuteqRoute(entry.route) ? "Vuteq" : entry.route.trim()) : (entry.company || "Anterior");
}

export function workRouteKey(entry) {
  return isVuteqRoute(entry.route) ? "vuteq" : (entry.route?.trim() || "Rodas").toLocaleLowerCase("pt-BR");
}

export function checkConflict(entry, entries, excludeId) {
  if (!entry.date || !entry.start || !entry.end) return null;
  function interval(e) {
    const day = Date.parse(e.date) / 60000;
    return [day + parseTime(e.start), day + parseTime(e.end) + (e.end < e.start ? 1440 : 0)];
  }
  const [start, end] = interval(entry);
  if (entry.company === "WE" && entries.some(e => e.id !== excludeId && e.company === "WE" && e.date === entry.date && e.dayType !== "yukyu" && workRouteKey(e) === workRouteKey(entry)))
    return { message: "Diária desta linha WE já lançada. Edite o lançamento existente.", duplicate: true };
  for (const e of entries) {
    if ((excludeId != null && e.id === excludeId) || e.dayType === "yukyu") continue;
    const [a, b] = interval(e);
    if (a < end && start < b)
      return { message: `${e.company || "Anterior"} · ${e.date} · ${e.start}–${e.end}` };
  }
  return null;
}

export function workedDates(entries) {
  return new Set(entries.filter(e => e.dayType !== "yukyu").map(e => e.date)).size;
}

export function monthlyBenefits(entries, settings) {
  return entries.some(e => !e.company && e.date < "2026-12-01") ? (settings.teate || []).filter(t => t.active) : [];
}

export function companyTotals(entries, calcs) {
  const groups = new Map();
  entries.forEach((e, i) => {
    const name = workLabel(e);
    const row = groups.get(name) || { name, minutes: 0, pay: 0, transport: 0, pendingPay: 0, pendingCount: 0 };
    row.minutes += calcs[i].totalMin;
    row.pay += calcs[i].grossPay;
    row.pendingPay += calcs[i].pendingPay || 0;
    row.pendingCount += calcs[i].paymentPending ? 1 : 0;
    row.transport += calcs[i].commute || 0;
    groups.set(name, row);
  });
  return [...groups.values()];
}

export const defaultSettings = {
  name: "",
  hourlyRate: 1500,
  age: 30,
  prefecture: "",
  hireDate: "",
  healthInsurance: true,
  pension: true,
  employmentInsurance: true,
  municipalTax: true,
  defaultBreak: 60,
  teate: [
    { id: "t1", name: "非課税通勤手当", label: "Vale Transporte", amount: 12900, taxable: false, active: true },
    { id: "t2", name: "住宅手当①", label: "Moradia 1", amount: 15000, taxable: true, active: true },
    { id: "t3", name: "住宅手当②", label: "Moradia 2", amount: 10000, taxable: true, active: true },
    { id: "t4", name: "その他手当", label: "Outros", amount: 0, taxable: true, active: false },
  ],
};

export const defaultGastos = {
  rendas: [],
  despesas: [],
  overrides: {},
  cartao: {},
  monthItems: {},
  monthHidden: {},
};


export function dailyEarnings(entries, calcs) {
  const days = new Map();
  entries.forEach((entry, i) => {
    const day = days.get(entry.date) || {date:entry.date, items:[], total:0};
    day.items.push({entry, calc:calcs[i]});
    day.total += calcs[i].grossPay;
    days.set(entry.date,day);
  });
  return [...days.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
