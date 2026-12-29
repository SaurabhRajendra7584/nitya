// "Pastel Paper": warm cream canvas, slate ink, pastel cards (sage / sand / sky / rose / lavender).
export const colors = {
  background: '#F6F4EF',
  surface: '#FFFFFF',
  surfaceAlt: '#EFEBE2',
  border: '#E8E4DA',
  hairline: '#D9D4C7',
  text: '#1F2933',
  textMuted: '#7B8794',
  faint: '#9AA5B1', // section labels, placeholders
  primary: '#1F2933',
  primarySoft: '#1F29331A',
  accent: '#F2A65A', // amber: the "+" button and small highlights
  danger: '#D64545',
  success: '#2F7D4F',
  warning: '#C9822B',
  onPrimary: '#FFFFFF',
  // the floating dock
  dock: '#1F2933',
  dockText: '#9AA5B1',
  // hero card
  hero: '#CFE8D5',
  heroInk: '#173B26',
  scrim: '#1F293366',
};

/** Soft card colours. Rows cycle through them; each has a matching ink for text on top. */
export const pastel = {
  sage: '#CFE8D5',
  sand: '#FBE7C6',
  sky: '#DCE7FB',
  rose: '#F8D9DF',
  lavender: '#E6DDF7',
};
export const pastelCycle = [pastel.sand, pastel.sky, pastel.rose, pastel.lavender, pastel.sage];

export const radius = {sm: 10, md: 14, lg: 20, pill: 999};

export const shadow = {
  shadowColor: '#1F2933',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: {width: 0, height: 4},
  elevation: 2,
};

export const priorityColor = {
  low: '#8FA3B5',
  medium: '#F2A65A',
  high: '#E5484D',
};

export const priorityLabel = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const statusLabel = {
  pending: 'Pending',
  in_progress: 'In Progress',
  done: 'Done',
};

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 5) {
    return 'Burning the midnight oil';
  }
  if (h < 12) {
    return 'Good morning';
  }
  if (h < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}
