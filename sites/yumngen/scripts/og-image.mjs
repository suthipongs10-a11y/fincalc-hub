import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f2352"/>
      <stop offset="1" stop-color="#1e3a8a"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="80" y="120" width="120" height="120" rx="28" fill="#1d4ed8"/>
  <path d="M112 205v-42l21 21 21-31.5v52.5" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="180" cy="152" r="9" fill="#34d399"/>
  <text x="80" y="330" font-family="'Noto Sans Thai','Leelawadee UI',sans-serif" font-size="88" font-weight="700" fill="#ffffff">ยืมเงิน<tspan fill="#60a5fa">.com</tspan></text>
  <text x="80" y="410" font-family="'Noto Sans Thai','Leelawadee UI',sans-serif" font-size="36" fill="#bfdbfe">แหล่งข้อมูลยืมเงิน-สินเชื่อที่ตรวจสอบได้</text>
  <text x="80" y="465" font-family="'Noto Sans Thai','Leelawadee UI',sans-serif" font-size="36" fill="#bfdbfe">พร้อมเครื่องมือคำนวณ ใช้ฟรี</text>
  <rect x="80" y="510" width="12" height="12" rx="6" fill="#34d399"/>
  <text x="106" y="523" font-family="'Noto Sans Thai',sans-serif" font-size="26" fill="#93c5fd">ไม่ใช่ผู้ให้กู้ · ไม่เก็บข้อมูลผู้ใช้ · ทุกตัวเลขมีแหล่งอ้างอิง</text>
</svg>`;

await sharp(Buffer.from(svg)).png().toFile('public/og.png');
console.log('og.png created');
