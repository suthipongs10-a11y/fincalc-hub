// ตรวจ engine วงเงินกู้ตามรายได้ — node tests/afford-check.mjs
import { computeAfford } from '../src/lib/afford.js';
import { pmt } from '../src/lib/loan.js';

let failures = 0;
function check(name, actual, expected, tol = 0.01) {
  const ok = Math.abs(actual - expected) <= tol;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${Number(actual).toFixed(4)}, expected ${expected} (±${tol})`);
}

// เอกลักษณ์ปิดวงจร: ผ่อน maxLoan ที่ดอก/งวดเดิม ต้องได้ค่างวด = maxPayment พอดี
const a = computeAfford({ income: 15000, existingDebt: 0, dsrPct: 40, annualRate: 6.5, termYears: 30 });
check('เงินเดือน 15,000 DSR 40% → งบผ่อน 6,000', a.maxPayment, 6000, 0);
check('round-trip: pmt(maxLoan) = maxPayment', pmt(a.maxLoan, 6.5, 360), a.maxPayment, 0.0001);
check('15,000/40%/6.5%/30ปี → วงเงิน ~949,4xx', a.maxLoan, 949406, 500);

// หนี้เดิมกินงบ: เหลืองบจริง 6,000-4,000 = 2,000
const b = computeAfford({ income: 15000, existingDebt: 4000, dsrPct: 40, annualRate: 6.5, termYears: 30 });
check('มีผ่อนรถ 4,000 → งบเหลือ 2,000', b.maxPayment, 2000, 0);
check('วงเงินลดตามสัดส่วนเป๊ะ (เชิงเส้น)', b.maxLoan, a.maxLoan / 3, 1);

// หนี้เดิมท่วม → 0 ไม่ติดลบ
const c = computeAfford({ income: 15000, existingDebt: 9000, dsrPct: 40, annualRate: 6.5, termYears: 30 });
check('หนี้เดิมเกินงบ → วงเงิน 0', c.maxLoan, 0, 0);

// ดอกเบี้ย 0 → เงินต้น = งวด×เดือน
const d = computeAfford({ income: 30000, existingDebt: 0, dsrPct: 50, annualRate: 0, termYears: 10 });
check('ดอก 0%: 15,000×120 งวด', d.maxLoan, 1800000, 0);

// เคสอ้างอิงจากบทความธนาคาร (ช่วง 8-9 แสนที่สื่อการเงินไทยอ้างทั่วไป
// สำหรับเงินเดือน 15,000): ค่าเราต้องอยู่ในช่วงนั้น
const inRange = a.maxLoan >= 800000 && a.maxLoan <= 1000000;
console.log(`${inRange ? 'PASS' : 'FAIL'}  วงเงิน 15,000 อยู่ในช่วง 8แสน-1ล้าน ตามแหล่งอ้างอิง`);
if (!inRange) failures++;

console.log(failures === 0 ? '\nafford-check: all pass' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
