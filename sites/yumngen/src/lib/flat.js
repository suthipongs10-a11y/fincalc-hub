// @ts-check
/**
 * ดอกเบี้ยแบบคงที่ (flat rate) — มาตรฐานสินเชื่อรถยนต์/มอเตอร์ไซค์ไทย.
 * ดอกเบี้ยคิดจากเงินต้น "เต็มก้อน" ตลอดอายุสัญญา ไม่ลดตามยอดคงเหลือ
 * จึงแพงกว่าตัวเลขที่เห็น ~1.8 เท่าเมื่อเทียบเป็นดอกเบี้ยจริง (effective).
 * เครื่องมือเราแปลงให้ดูทั้งสองแบบ — จุดที่เว็บธนาคารไทยไม่ทำ.
 * เงินหน่วยบาท; ปัดเศษเฉพาะตอนแสดงผล.
 */
import { pmt } from './loan.js';

/**
 * @param {{principal:number, flatRatePct:number, months:number}} o
 *   flatRatePct = ดอกเบี้ยคงที่ % ต่อปี (เช่น 2.79)
 * @returns {{installment:number, totalInterest:number, totalPaid:number,
 *            effectiveRatePct:number}}
 */
export function computeFlat(o) {
  const years = o.months / 12;
  const totalInterest = (o.principal * o.flatRatePct * years) / 100;
  const totalPaid = o.principal + totalInterest;
  const installment = totalPaid / o.months;
  return {
    installment,
    totalInterest,
    totalPaid,
    effectiveRatePct: flatToEffective(o.principal, installment, o.months),
  };
}

/**
 * แปลงค่างวดแบบ flat → อัตราดอกเบี้ยจริงต่อปี (effective / ลดต้นลดดอก)
 * โดยหาอัตราที่ทำให้ค่างวดตามสูตร amortization เท่ากับค่างวด flat.
 * Bisection บนอัตราต่อปี — pmt เป็น monotonic เพิ่มตามอัตรา จึงลู่เข้าเสมอ.
 * @param {number} principal @param {number} installment @param {number} months
 * @returns {number} อัตราต่อปี (%)
 */
export function flatToEffective(principal, installment, months) {
  if (principal <= 0 || months <= 0) return 0;
  if (installment * months <= principal + 0.005) return 0; // ไม่มีดอกเบี้ย
  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (pmt(principal, mid, months) > installment) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}
