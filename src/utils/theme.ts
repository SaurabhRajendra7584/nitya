// Pure black canvas, white / off-white ink. Hierarchy comes from brightness, size and weight.
export const colors = {
  background: '#000000',
  surface: '#0D0D0D',
  surfaceAlt: '#161616',
  border: '#262626',
  text: '#F2F2F2',
  textMuted: '#8C8C8C',
  primary: '#F2F2F2',
  primarySoft: '#F2F2F21F',
  accent: '#BDBDBD',
  danger: '#FF6B6B', // only for destructive actions and errors
  success: '#F2F2F2',
  warning: '#BDBDBD',
  onPrimary: '#000000',
};

export const radius = {sm: 10, md: 14, lg: 20, pill: 999};

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0,
  shadowRadius: 0,
  shadowOffset: {width: 0, height: 0},
  elevation: 0,
};

export const priorityColor = {
  low: '#5C5C5C',
  medium: '#A3A3A3',
  high: '#FFFFFF',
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
