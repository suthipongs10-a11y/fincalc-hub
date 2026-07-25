// ตรวจ loan.js ที่พอร์ตมาจาก payofflogic ด้วยเคสอ้างอิงหน่วยบาท
import { pmt, amortizeLoan, monthsToPayoff } from '../src/lib/loan.js';

let fails = 0;
function check(name, got, expected, tol = 0.01) {
  const ok = Math.abs(got - expected) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got.toFixed(4)}, expected ${expected} (±${tol})`);
}

// เคส 1: สินเชื่อ 100,000 บาท 25% ต่อปี 36 เดือน (เพดานสินเชื่อส่วนบุคคล)
// ตรวจ identity: ตารางผ่อนต้องจบที่ศูนย์พอดี และดอกเบี้ยรวม = ค่างวด×งวด − ต้น
{
  const p = 100000, rate = 25, n = 36;
  const pay = pmt(p, rate, n);
  const s = amortizeLoan({ principal: p, annualRate: rate, payment: pay });
  check('pmt 100k/25%/36m months', s.months, 36, 0);
  check('interest identity', s.totalInterest, pay * s.months - p, 1);
  const last = s.rows[s.rows.length - 1];
  check('balance ends at zero', last.balance, 0, 0.01);
}

// เคส 2: ลดต้นลดดอก 20,000 บาท 33% ต่อปี (เพดานนาโนไฟแนนซ์) จ่าย 1,000/เดือน
// closed-form: n = -ln(1 - rP/M)/ln(1+r), r = 0.0275
{
  const r = 33 / 100 / 12;
  const expected = Math.ceil(-Math.log(1 - (r * 20000) / 1000) / Math.log(1 + r));
  const s = amortizeLoan({ principal: 20000, annualRate: 33, payment: 1000 });
  check('nano 20k/33%/1000 months vs closed-form', s.months, expected, 0);
  check('monthsToPayoff agrees', Math.ceil(monthsToPayoff(20000, 33, 1000)), expected, 0);
}

// เคส 3: จ่ายไม่พอดอกเบี้ย → unpayable
{
  const s = amortizeLoan({ principal: 50000, annualRate: 25, payment: 1000 });
  check('unpayable flag (1000 < 50000*25%/12=1041.67)', s.unpayable ? 1 : 0, 1, 0);
}

// เคส 4: 0% (ผ่อนของ 0%) — ค่างวด = ต้น/งวด
check('0% rate', pmt(12000, 0, 12), 1000, 0);

if (fails) { console.error(`\n${fails} FAILED`); process.exit(1); }
console.log('\nALL LOAN CHECKS PASSED');
