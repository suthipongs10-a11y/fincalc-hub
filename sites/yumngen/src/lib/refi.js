// @ts-check
/**
 * คณิตรีไฟแนนซ์-คุ้มไหม: เทียบ "ผ่อนสัญญาเดิมต่อจนจบ" กับ "ย้ายไปสัญญาใหม่
 * ยอดเท่ากัน" (เลือกได้ว่าค่าใช้จ่ายรีไฟแนนซ์จ่ายสด หรือบวกเข้ายอดกู้ใหม่)
 * พอร์ตจาก engine ของ payofflogic — สูตรเดียวกัน ทดสอบใน tests/refi-check.mjs
 */
import { pmt, amortizeLoan } from './loan.js';

/**
 * @param {{balance:number, currentRate:number, remainingYears:number,
 *          newRate:number, newTermYears:number, closingCosts:number,
 *          financeClosingCosts:boolean}} o
 */
export function computeRefinance(o) {
  const curMonths = Math.round(o.remainingYears * 12);
  const newMonths = Math.round(o.newTermYears * 12);
  const currentPayment = pmt(o.balance, o.currentRate, curMonths);

  const newPrincipal = o.balance + (o.financeClosingCosts ? o.closingCosts : 0);
  const newPayment = pmt(newPrincipal, o.newRate, newMonths);
  const monthlySavings = currentPayment - newPayment;

  const cur = amortizeLoan({ principal: o.balance, annualRate: o.currentRate, payment: currentPayment, maxMonths: curMonths + 1 });
  const nw = amortizeLoan({ principal: newPrincipal, annualRate: o.newRate, payment: newPayment, maxMonths: newMonths + 1 });

  // จุดคืนทุน: กี่เดือนกว่าส่วนต่างค่างวดจะครอบคลุมค่าใช้จ่ายรีไฟแนนซ์
  // (กรณีบวกเข้ายอดกู้ ต้นทุนอยู่ในยอดหนี้แล้ว แต่ยังวัดด้วยเกณฑ์เดียวกัน)
  const breakEvenMonths = monthlySavings > 0 ? Math.ceil(o.closingCosts / monthlySavings) : Infinity;

  const totalCostCurrent = currentPayment * cur.months; // ต้น + ดอกเบี้ย
  const totalCostNew = newPayment * nw.months + (o.financeClosingCosts ? 0 : o.closingCosts);

  return {
    currentPayment,
    newPayment,
    newPrincipal,
    monthlySavings,
    breakEvenMonths,
    currentInterest: cur.totalInterest,
    newInterest: nw.totalInterest,
    lifetimeSavings: totalCostCurrent - totalCostNew,
    curMonths: cur.months,
    newMonths: nw.months,
  };
}
