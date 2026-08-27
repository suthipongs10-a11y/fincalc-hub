/** Shared visual constants for menu screens, so every scene looks like one app. */
export const UI = {
  font: '"Noto Sans Thai", "Sarabun", system-ui, -apple-system, sans-serif',
  ink: '#f5f7fb',
  inkDim: '#a9b4c6',
  panel: 0x18203a,
  panelEdge: 0x2c3860,
  accent: 0x4ecdc4,
  accentInk: '#0b1020',
  warn: 0xff6b6b,
  gold: 0xffd166,
  radius: 14,
} as const;

export const FONT = {
  h1: { fontSize: '30px', color: UI.ink },
  h2: { fontSize: '20px', color: UI.ink },
  body: { fontSize: '15px', color: UI.ink },
  small: { fontSize: '12px', color: UI.inkDim },
} as const;
