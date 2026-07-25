// @ts-check
/**
 * Engine เสริม: DSR (ภาระหนี้ต่อรายได้) และดอกเบี้ยเงินฝากทบต้น
 * เงินหน่วยบาท ปัดเศษเฉพาะตอนแสดงผล — ทดสอบใน tests/extra-check.mjs
 */

/**
 * DSR = ค่างวดหนี้รวมต่อเดือน ÷ รายได้ต่อเดือน (%)
 * @param {{income:number, debts:number, newPayment?:number}} o
 * @returns {{dsr:number, verdict:'ok'|'tight'|'over', room:number}}
 *   room = ค่างวดที่ยังเพิ่มได้ก่อนชน 40% ของรายได้ (ติดลบ = เกินแล้ว)
 */
export function computeDSR(o) {
  const totalPay = o.debts + (o.newPayment || 0);
  const dsr = o.income > 0 ? (totalPay / o.income) * 100 : 0;
  const verdict = dsr <= 30 ? 'ok' : dsr <= 40 ? 'tight' : 'over';
  return { dsr, verdict, room: o.income * 0.4 - totalPay };
}

/**
 * เงินฝากทบต้นรายเดือน: เงินตั้งต้น + ฝากเพิ่มรายเดือน ดอกเบี้ยทบต้นทุกเดือน
 * @param {{principal:number, monthly:number, annualRatePct:number, months:number,
 *          taxPct?:number}} o  taxPct = ภาษีหัก ณ ที่จ่ายของดอกเบี้ย (15 ถ้าไม่ยกเว้น)
 * @returns {{finalBalance:number, totalDeposited:number, interestGross:number,
 *            interestNet:number, tax:number}}
 */
export function computeDeposit(o) {
  // ฝากเพิ่มปลายงวดทุกเดือน (มาตรฐาน annuity ปลายงวด) — ตรง closed-form:
  // FV = P(1+i)ⁿ + m((1+i)ⁿ − 1)/i
  const i = o.annualRatePct / 100 / 12;
  let balance = o.principal;
  let interestGross = 0;
  for (let m = 1; m <= o.months; m++) {
    const earned = balance * i;
    interestGross += earned;
    balance += earned + o.monthly;
  }
  const totalDeposited = o.principal + o.monthly * o.months;
  const tax = interestGross * ((o.taxPct ?? 15) / 100);
  return {
    finalBalance: balance - tax,
    totalDeposited,
    interestGross,
    interestNet: interestGross - tax,
    tax,
  };
}
