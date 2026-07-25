/**
 * ยืมเงิน.com site-wide constants.
 * url = punycode canonical host; displayDomain = what humans read.
 * Positioning (SEO_PLAN §1, non-negotiable): เว็บข้อมูล + เครื่องมือ —
 * ไม่ใช่ผู้ให้กู้ ไม่ใช่นายหน้า ไม่เก็บข้อมูลผู้ใช้.
 */
export const SITE = {
  name: 'ยืมเงิน.com',
  displayDomain: 'ยืมเงิน.com',
  tagline: 'แหล่งข้อมูลการยืมเงิน-สินเชื่อที่เชื่อถือได้ พร้อมเครื่องมือคำนวณฟรี',
  url: 'https://xn--72c0bwad6gpa8d.com',
  contactEmail: 'contact@payofflogic.com', // ชั่วคราว — เจ้าของตั้งอีเมลโดเมนนี้แล้วค่อยสลับ
  author: 'Thanakorn Praisee',
  launchedYear: 2569, // พ.ศ.
} as const;

/** Nav หลัก — เพิ่มรายการเมื่อ cluster นั้น ๆ ขึ้นจริง (กติกา 0 ลิงก์เสีย) */
export const NAV: { href: string; label: string }[] = [
  { href: '/', label: 'หน้าแรก' },
  { href: '/airtime/', label: 'ยืมเงินค่ายมือถือ' },
  { href: '/loans/', label: 'กู้เงิน' },
  { href: '/apps/', label: 'แอพยืมเงิน' },
  { href: '/urgent/', label: 'ยืมเงินด่วน' },
  { href: '/calc/', label: 'เครื่องมือคำนวณ' },
  { href: '/knowledge/', label: 'ความรู้การเงิน' },
];

/** Cluster hubs — ใช้สร้างการ์ดหน้าแรก + footer; status ควบคุมการแสดงลิงก์ */
export const HUBS: {
  href: string;
  label: string;
  desc: string;
  status: 'live' | 'soon';
}[] = [
  { href: '/airtime/', label: 'ยืมเงินค่ายมือถือ', desc: 'ยืมค่าโทร-ยืมเน็ต AIS, True, dtac โค้ดกดล่าสุด ค่าธรรมเนียมจริง และวิธีคืน', status: 'live' },
  { href: '/apps/', label: 'แอพยืมเงินถูกกฎหมาย', desc: 'รวมแอพกู้เงินที่มีใบอนุญาต ธปท. วงเงิน ดอกเบี้ยจริง และวิธีเช็คแอพเถื่อน', status: 'live' },
  { href: '/urgent/', label: 'ยืมเงินด่วนตามจำนวน', desc: 'ต้องการ 500 ถึง 100,000 บาท — ทางเลือกถูกกฎหมายที่ได้จริงของแต่ละระดับ พร้อมค่างวดจริง', status: 'live' },
  { href: '/loans/', label: 'กู้เงิน-สินเชื่อ', desc: 'แผนที่สินเชื่อทุกประเภท + เทียบสินเชื่อส่วนบุคคล 6 ธนาคารหลัก', status: 'live' },
  { href: '/calc/', label: 'เครื่องมือคำนวณ', desc: 'คำนวณสินเชื่อลดต้นลดดอก ผ่อนรถพร้อมดอกเบี้ยจริง ฟรี ไม่ต้องสมัคร', status: 'live' },
  { href: '/knowledge/', label: 'ความรู้การเงิน-หนี้', desc: 'เครดิตบูโร กฎหมายทวงหนี้ คลินิกแก้หนี้ ทางออกหนี้นอกระบบ และคำศัพท์ในสัญญา', status: 'live' },
];
