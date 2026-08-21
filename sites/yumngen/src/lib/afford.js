// @ts-check
import { pmt } from './loan.js';

/**
 * วงเงินกู้สูงสุดจากรายได้ (หลัก DSR ที่ธนาคารใช้จริง)
 *
 * แนวคิด: ธนาคารยอมให้ภาระผ่อนรวมทุกก้อนไม่เกิน dsrPct ของรายได้ต่อเดือน
 * งบผ่อนที่เหลือ = income * dsrPct/100 - existingDebt แล้วแปลงกลับเป็น
 * เงินต้นด้วยสูตร present value ของ annuity (ผกผันของ pmt)
 *
 * P = M * (1 - (1+i)^-n) / i   โดย i = ดอกเบี้ยต่อเดือน, n = จำนวนงวด
 *
 * @param {object} o
 * @param {number} o.income รายได้ต่อเดือน (บาท)
 * @param {number} o.existingDebt ภาระผ่อนหนี้เดิมต่อเดือน (บาท)
 * @param {number} o.dsrPct เพดาน DSR ที่ใช้ (% ของรายได้ เช่น 40)
 * @param {number} o.annualRate ดอกเบี้ยต่อปี (%)
 * @param {number} o.termYears ระยะเวลาผ่อน (ปี)
 * @returns {{maxPayment:number, maxLoan:number}}
 *   maxPayment = งบผ่อนต่อเดือนที่เหลือให้หนี้ก้อนใหม่ (0 ถ้าหนี้เดิมกินหมดแล้ว)
 *   maxLoan    = วงเงินกู้สูงสุดโดยประมาณจากงบผ่อนนั้น
 */
export function computeAfford({ income, existingDebt, dsrPct, annualRate, termYears }) {
  const budget = income * (dsrPct / 100) - existingDebt;
  const maxPayment = Math.max(0, budget);
  const i = annualRate / 100 / 12;
  const n = Math.round(termYears * 12);
  const maxLoan = maxPayment <= 0 ? 0 : i === 0 ? maxPayment * n : (maxPayment * (1 - Math.pow(1 + i, -n))) / i;
  return { maxPayment, maxLoan };
}

export { pmt };
