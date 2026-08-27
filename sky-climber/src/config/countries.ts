/**
 * Country list for the ranking flag. Deliberately short: the picker only needs
 * enough options to be usable, and every extra row is dead weight in the bundle.
 * Any ISO 3166-1 alpha-2 code renders correctly, this list just drives the UI.
 */
export interface Country {
  code: string;
  name: string;
}

export const COUNTRIES: Country[] = [
  { code: 'TH', name: 'ไทย' },
  { code: 'JP', name: '日本' },
  { code: 'KR', name: '한국' },
  { code: 'VN', name: 'Việt Nam' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'PH', name: 'Philippines' },
  { code: 'SG', name: 'Singapore' },
  { code: 'TW', name: '台灣' },
  { code: 'CN', name: '中国' },
  { code: 'IN', name: 'India' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'DE', name: 'Deutschland' },
  { code: 'FR', name: 'France' },
  { code: 'BR', name: 'Brasil' },
  { code: 'MX', name: 'México' },
  { code: 'AU', name: 'Australia' },
];

/**
 * Turn a country code into its flag emoji by mapping A-Z to the regional
 * indicator block. Returns the raw code when the input is not two letters, so a
 * bad value shows as text rather than a broken glyph.
 */
export function flagOf(code: string): string {
  const c = (code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return code || '??';
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export function countryName(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code;
}
