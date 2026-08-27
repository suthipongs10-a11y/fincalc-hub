/**
 * Shared visual constants for menu screens, so every scene looks like one app.
 *
 * Mutable rather than `as const`: the widgets in this folder are the reason the
 * kit exists — one button, one panel, one row, drawn the same way in every game
 * — and a game re-skins them by changing this palette, not by re-writing them.
 * `configureTheme` is the whole re-skin surface.
 */
export interface Theme {
  font: string;
  ink: string;
  inkDim: string;
  panel: number;
  panelEdge: number;
  accent: number;
  /** Text drawn on top of `accent`. Must stay legible against it. */
  accentInk: string;
  warn: number;
  gold: number;
  radius: number;
}

export const UI: Theme = {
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
};

export interface FontScale {
  h1: { fontSize: string; color: string };
  h2: { fontSize: string; color: string };
  body: { fontSize: string; color: string };
  small: { fontSize: string; color: string };
}

export const FONT: FontScale = {
  h1: { fontSize: '30px', color: UI.ink },
  h2: { fontSize: '20px', color: UI.ink },
  body: { fontSize: '15px', color: UI.ink },
  small: { fontSize: '12px', color: UI.inkDim },
};

/**
 * Re-skin the shared widgets. Call once at boot, before any scene starts.
 *
 * The text scale is rebuilt from the new ink colours, because it is derived
 * from them — overriding `ink` and then still drawing the old colour is the
 * bug this saves every game from finding on its own.
 */
export function configureTheme(overrides: Partial<Theme>, sizes: Partial<Record<keyof FontScale, string>> = {}): void {
  Object.assign(UI, overrides);
  FONT.h1 = { fontSize: sizes.h1 ?? FONT.h1.fontSize, color: UI.ink };
  FONT.h2 = { fontSize: sizes.h2 ?? FONT.h2.fontSize, color: UI.ink };
  FONT.body = { fontSize: sizes.body ?? FONT.body.fontSize, color: UI.ink };
  FONT.small = { fontSize: sizes.small ?? FONT.small.fontSize, color: UI.inkDim };
}
