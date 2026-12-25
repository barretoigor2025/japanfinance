import test from 'node:test';
import assert from 'node:assert/strict';
import {calcDay, calcMonthEntries, companyTotals, dailyEarnings, defaultSettings, checkConflict} from '../src/utils/calc.js';
import {sumSalaryMonth, buildMonthlyFinance} from '../src/utils/finance.js';
import {buildHoursReportText} from '../src/utils/hoursReport.js';
import {reconcileWorkPeriod} from '../src/utils/workPeriod.js';

const settings = {...defaultSettings, hourlyRate:1900, age:43};
const {next: recorded} = reconcileWorkPeriod([]);
const pinto = recorded.filter(e=>e.company==='Pinto');
const wheels = recorded.filter(e=>e.company==='WE');
const month = '2026-12';
// Synthetic fixture only: never inserted into user records.
const vuteq = {id:'test-vuteq',date:'2026-12-17',company:'WE',route:'Vuteq',start:'04:00',end:'09:45',breakMinutes:0,dayType:'normal'};
const fuji = {id:'test-fuji',date:'2026-12-11',dayType:'yukyu',yukyuPay:15200};

test('Pinto remains in history and hours, without contributing to salary or tax estimate',()=>{
  const snapshot = JSON.stringify(recorded);
  const base = sumSalaryMonth(wheels,settings,month);
  const mixed = sumSalaryMonth(recorded,settings,month);
  assert.equal(mixed.grossSalary,65000);
  assert.equal(mixed.grossSalary,base.grossSalary);
  assert.equal(mixed.estimatedNet,base.estimatedNet);
  assert.equal(mixed.totalHours-base.totalHours,24);
  assert.equal(mixed.entries.length,7);
  const groups=companyTotals(mixed.entries,mixed.calcs);
  assert.deepEqual(groups.find(g=>g.name==='Pinto'),{name:'Pinto',minutes:1440,pay:0,transport:0,pendingPay:45600,pendingCount:3});
  assert.equal(dailyEarnings(mixed.entries,mixed.calcs).find(d=>d.date==='2026-12-14').total,16250);
  assert.equal(JSON.stringify(recorded),snapshot);
  assert.equal(buildMonthlyFinance(recorded,settings,{}, {},month).incomeReal,base.estimatedNet);
  assert.match(buildHoursReportText(recorded,settings,month),/Pendente fora da previsão/);
});

test('confirmation is explicit, reversible and affects only the selected entry',()=>{
  assert.equal(calcDay({...pinto[0],note:''},settings).grossPay,0);
  const confirmed={...pinto[0],paymentStatus:'confirmed'};
  assert.equal(calcDay(confirmed,settings).grossPay,15200);
  assert.equal(calcDay({...confirmed,paymentStatus:'pending'},settings).grossPay,0);
  assert.equal(sumSalaryMonth([confirmed,...pinto.slice(1),...wheels],settings,month).grossSalary,80200);
});

test('Vuteq counted only from recorded working entries, at 9500 with no inferred second transport',()=>{
  assert.equal(calcDay(vuteq,settings).grossPay,9500);
  assert.equal(calcDay({...vuteq,daily:15350},settings).grossPay,9500);
  assert.equal(calcDay({...vuteq,route:'Vutech',commute:200},settings).grossPay,9700);
  assert.equal(calcDay(wheels[0],settings).grossPay,16250);
  const salary=sumSalaryMonth([...recorded,vuteq,fuji],settings,month);
  assert.equal(salary.grossSalary,89700);
  assert.equal(salary.entries.length,9);
  assert.equal(salary.workedDays,4);
  assert.equal(calcMonthEntries(recorded,settings,month).length,7);
  assert.equal(checkConflict({...vuteq,id:'other',route:'Vutec'},[vuteq],'other').duplicate,true);
});
