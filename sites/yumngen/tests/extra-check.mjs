// ตรวจ extra.js — DSR + เงินฝากทบต้น เทียบ closed-form
import { computeDSR, computeDeposit } from '../src/lib/extra.js';

let fails = 0;
function check(name, got, expected, tol = 0.01) {
  const ok = Math.abs(got - expected) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got.toFixed(4)}, expected ${expected} (±${tol})`);
}

// DSR: รายได้ 30,000 หนี้เดิม 6,000 งวดใหม่ 4,000 → 33.33% (tight), room = 2,000
{
  const r = computeDSR({ income: 30000, debts: 6000, newPayment: 4000 });
  check('dsr 33.33%', r.dsr, 33.3333, 0.01);
  check('dsr room 2000', r.room, 2000, 0.01);
  check('verdict tight', r.verdict === 'tight' ? 1 : 0, 1, 0);
  check('verdict over at 45%', computeDSR({ income: 20000, debts: 9000 }).verdict === 'over' ? 1 : 0, 1, 0);
  check('verdict ok at 20%', computeDSR({ income: 30000, debts: 6000 }).verdict === 'ok' ? 1 : 0, 1, 0);
}

// เงินฝาก: closed-form FV = P(1+i)^n + m((1+i)^n − 1)/i
// P=50,000 m=2,000 rate 1.5%/ปี 24 เดือน
{
  const P = 50000, m = 2000, rate = 1.5, n = 24;
  const i = rate / 100 / 12;
  const fvGross = P * Math.pow(1 + i, n) + m * ((Math.pow(1 + i, n) - 1) / i);
  const r = computeDeposit({ principal: P, monthly: m, annualRatePct: rate, months: n, taxPct: 15 });
  const gross = r.finalBalance + r.tax;
  check('deposit FV matches closed-form', gross, fvGross, 0.01);
  check('total deposited', r.totalDeposited, P + m * n, 0.01);
  check('interest = FV - deposited', r.interestGross, fvGross - (P + m * n), 0.01);
  check('tax = 15% of gross interest', r.tax, r.interestGross * 0.15, 0.01);
}

// 0% → ไม่มีดอกเบี้ย
{
  const r = computeDeposit({ principal: 1000, monthly: 100, annualRatePct: 0, months: 12, taxPct: 15 });
  check('0% no interest', r.interestGross, 0, 0.0001);
  check('0% balance = deposited', r.finalBalance, 2200, 0.01);
}

if (fails) { console.error(`\n${fails} FAILED`); process.exit(1); }
console.log('\nALL EXTRA CHECKS PASSED');
