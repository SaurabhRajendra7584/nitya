export const colors = {
  background: '#0B0D12',
  surface: '#161A22',
  surfaceAlt: '#1E232D',
  border: '#272C37',
  text: '#F5F6F8',
  textMuted: '#9AA1AC',
  primary: '#5B9BFF',
  primarySoft: '#5B9BFF22',
  accent: '#A78BFA',
  danger: '#FF7070',
  success: '#4FCB8B',
  warning: '#F7B84F',
  onPrimary: '#0B0D12',
};

export const radius = {sm: 10, md: 14, lg: 20, pill: 999};

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.28,
  shadowRadius: 8,
  shadowOffset: {width: 0, height: 3},
  elevation: 4,
};

export const priorityColor = {
  low: colors.success,
  medium: colors.warning,
  high: colors.danger,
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
