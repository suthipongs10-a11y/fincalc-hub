/**
 * Character skins — GDD §11. Cosmetic only: a skin never changes a stat, which
 * keeps the shop out of pay-to-win territory and the leaderboard comparable.
 */
export interface Skin {
  id: string;
  nameTh: string;
  nameEn: string;
  /** Body colour used by the renderer until real sprites land in Phase 3. */
  color: number;
  /** Coin price, or 0 when the skin is unlocked by watching ads. */
  price: number;
  /** Rewarded ads that must be watched to unlock, or 0 for coin skins. */
  adsRequired: number;
}

export const SKINS: Skin[] = [
  { id: 'puy', nameTh: 'ปุย', nameEn: 'Puy', color: 0xf2b880, price: 0, adsRequired: 0 },
  { id: 'climber', nameTh: 'ปุยชุดนักปีน', nameEn: 'Climber Puy', color: 0xe07a5f, price: 150, adsRequired: 0 },
  { id: 'tiger', nameTh: 'ปุยลายเสือ', nameEn: 'Tiger Puy', color: 0xf4a261, price: 300, adsRequired: 0 },
  { id: 'bat', nameTh: 'ค้างคาวแม่ไก่', nameEn: 'Flying Fox', color: 0x6d597a, price: 500, adsRequired: 0 },
  { id: 'hornbill', nameTh: 'นกเงือก', nameEn: 'Hornbill', color: 0xffd166, price: 800, adsRequired: 0 },
  { id: 'gecko', nameTh: 'ตุ๊กแกทอง', nameEn: 'Golden Gecko', color: 0xffe066, price: 1200, adsRequired: 0 },
  { id: 'squirrel', nameTh: 'พญากระรอกเผือก', nameEn: 'White Squirrel', color: 0xf1faee, price: 2000, adsRequired: 0 },
  { id: 'astro', nameTh: 'ปุยนักบินอวกาศ', nameEn: 'Astro Puy', color: 0x8ecae6, price: 0, adsRequired: 5 },
  { id: 'krasue', nameTh: 'ปุยกระสือ', nameEn: 'Krasue Puy', color: 0x9d4edd, price: 0, adsRequired: 10 },
];

export function skinById(id: string): Skin {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}
