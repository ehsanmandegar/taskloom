export const THEMES = {light: 'light', dark: 'dark'};
export const DEFAULT_THEME = THEMES.light;

export function getInitialTheme(storage) {
  const saved = storage?.getItem('taskloom-theme');
  if (saved === THEMES.light || saved === THEMES.dark) return saved;
  return DEFAULT_THEME;
}

export function nextTheme(theme) {
  return theme === THEMES.dark ? THEMES.light : THEMES.dark;
}
