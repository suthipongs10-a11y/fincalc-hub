// ตรวจ flat.js — ดอกเบี้ยคงที่แบบสินเชื่อรถไทย + การแปลง effective
import { computeFlat, flatToEffective } from '../src/lib/flat.js';
import { pmt } from '../src/lib/loan.js';

let fails = 0;
function check(name, got, expected, tol = 0.01) {
  const ok = Math.abs(got - expected) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got.toFixed(4)}, expected ${expected} (±${tol})`);
}

// เคสอ้างอิงคำนวณมือ: รถ ต้น 500,000 บาท flat 3%/ปี 60 เดือน
// ดอกเบี้ยรวม = 500000×3%×5 = 75,000 · ค่างวด = 575000/60 = 9,583.33
{
  const r = computeFlat({ principal: 500000, flatRatePct: 3, months: 60 });
  check('flat 500k/3%/60 totalInterest', r.totalInterest, 75000, 0.01);
  check('flat 500k/3%/60 installment', r.installment, 9583.3333, 0.01);
  // identity: pmt ที่อัตรา effective ที่แปลงได้ ต้อง reproduce ค่างวดเดิม
  check('effective reproduces installment',
    pmt(500000, r.effectiveRatePct, 60), r.installment, 0.01);
  // sanity: effective ต้องอยู่ช่วง ~1.7–2.0 เท่าของ flat (กฎหัวแม่มือวงการ)
  const ratio = r.effectiveRatePct / 3;
  check('effective/flat ratio in [1.7,2.0]', ratio >= 1.7 && ratio <= 2.0 ? 1 : 0, 1, 0);
}

// มอเตอร์ไซค์: ต้น 50,000 flat 24%/ปี 24 เดือน (ตลาดเช่าซื้อ มอไซค์ดอกโหด)
// ดอกเบี้ยรวม = 50000×24%×2 = 24,000 · ค่างวด = 74000/24 = 3,083.33
{
  const r = computeFlat({ principal: 50000, flatRatePct: 24, months: 24 });
  check('flat 50k/24%/24 totalInterest', r.totalInterest, 24000, 0.01);
  check('flat 50k/24%/24 installment', r.installment, 3083.3333, 0.01);
  check('effective reproduces installment',
    pmt(50000, r.effectiveRatePct, 24), r.installment, 0.01);
}

// ขอบเขต: flat 0% → effective 0
check('flat 0% → effective 0', flatToEffective(100000, 100000 / 48, 48), 0, 0.0001);

if (fails) { console.error(`\n${fails} FAILED`); process.exit(1); }
console.log('\nALL FLAT CHECKS PASSED');
