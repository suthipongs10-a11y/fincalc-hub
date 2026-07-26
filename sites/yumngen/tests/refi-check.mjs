// ตรวจ refi.js — เทียบ closed-form pmt และ invariant พื้นฐาน
import { computeRefinance } from '../src/lib/refi.js';
import { pmt } from '../src/lib/loan.js';

let fails = 0;
function check(name, got, expected, tol = 0.01) {
  const ok = Math.abs(got - expected) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${Number(got).toFixed(4)}, expected ${expected} (±${tol})`);
}

// เคสหลัก: หนี้บ้านเหลือ 2,000,000 ดอก 6.5% เหลือ 15 ปี → รีเป็น 5.0% 15 ปี
// ค่าใช้จ่าย 30,000 จ่ายสด
{
  const r = computeRefinance({
    balance: 2_000_000, currentRate: 6.5, remainingYears: 15,
    newRate: 5.0, newTermYears: 15, closingCosts: 30_000, financeClosingCosts: false,
  });
  check('current pmt = closed-form', r.currentPayment, pmt(2_000_000, 6.5, 180), 1e-9);
  check('new pmt = closed-form', r.newPayment, pmt(2_000_000, 5.0, 180), 1e-9);
  check('monthly savings = diff', r.monthlySavings, r.currentPayment - r.newPayment, 1e-9);
  check('break-even = ceil(costs/savings)', r.breakEvenMonths, Math.ceil(30_000 / r.monthlySavings), 0);
  // งวดเท่ากันทั้งคู่ → lifetime savings = ดอกเบี้ยที่ลด − ค่าใช้จ่าย
  check('lifetime = interest saved - costs', r.lifetimeSavings, r.currentInterest - r.newInterest - 30_000, 0.5);
  check('cur months 180', r.curMonths, 180, 0);
  check('new months 180', r.newMonths, 180, 0);
}

// บวกค่าใช้จ่ายเข้ายอดกู้ → ยอดกู้ใหม่โต และ pmt คิดจากยอดโต
{
  const r = computeRefinance({
    balance: 2_000_000, currentRate: 6.5, remainingYears: 15,
    newRate: 5.0, newTermYears: 15, closingCosts: 30_000, financeClosingCosts: true,
  });
  check('financed principal', r.newPrincipal, 2_030_000, 0);
  check('financed pmt', r.newPayment, pmt(2_030_000, 5.0, 180), 1e-9);
}

// ดอกใหม่แพงกว่า → ไม่มีวันคืนทุน
{
  const r = computeRefinance({
    balance: 1_000_000, currentRate: 5.0, remainingYears: 10,
    newRate: 7.0, newTermYears: 10, closingCosts: 20_000, financeClosingCosts: false,
  });
  check('no break-even when savings <= 0', r.breakEvenMonths === Infinity ? 1 : 0, 1, 0);
  check('negative lifetime savings', r.lifetimeSavings < 0 ? 1 : 0, 1, 0);
}

// ยืดงวด: ดอกถูกลงแต่ยืด 10→20 ปี — ค่างวดเบาลงแน่ แต่ต้องรายงานตามจริง
{
  const r = computeRefinance({
    balance: 1_500_000, currentRate: 6.0, remainingYears: 10,
    newRate: 4.5, newTermYears: 20, closingCosts: 25_000, financeClosingCosts: false,
  });
  check('payment drops when term stretched', r.newPayment < r.currentPayment ? 1 : 0, 1, 0);
  check('new months 240', r.newMonths, 240, 0);
}

if (fails) { console.error(`\n${fails} FAILED`); process.exit(1); }
console.log('\nrefi-check: all pass');
