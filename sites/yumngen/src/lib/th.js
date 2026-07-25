// @ts-check
/** ตัวช่วยรูปแบบไทย: เลขเงินบาท + วันที่ พ.ศ. — ใช้ทั้งฝั่ง build และ browser */

/** @param {number} n */
export function baht0(n) {
  return Math.round(n).toLocaleString('th-TH') + ' บาท';
}

/** @param {number} n */
export function baht2(n) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' บาท';
}

const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

/**
 * วันที่แบบไทย พ.ศ. เช่น "25 กรกฎาคม 2569"
 * @param {string} iso YYYY-MM-DD (ค.ศ.)
 */
export function thaiDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${TH_MONTHS[m - 1]} ${y + 543}`;
}

/** แปลงเดือนรวม → ข้อความ "x ปี y เดือน" @param {number} months */
export function yearMonth(months) {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} เดือน`;
  if (m === 0) return `${y} ปี`;
  return `${y} ปี ${m} เดือน`;
}
