export const colors = {
  bg: '#111113',
  card: '#1B1B20',
  cardAlt: '#26262D',
  border: '#33333C',
  text: '#FFFFFF',
  dim: '#A3A3AE',
  faint: '#6B6B76',
  red: '#E5202F',
  redDark: '#8F1520',
  redSoft: 'rgba(229,32,47,0.16)',
  gold: '#F5B921',
  goldSoft: 'rgba(245,185,33,0.14)',
  water: '#2F8CFF',
  waterDark: '#12305C',
  green: '#2ECC71',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

export const type = {
  h1: { fontSize: 28, fontWeight: '800' as const, color: colors.text },
  h2: { fontSize: 21, fontWeight: '800' as const, color: colors.text },
  h3: { fontSize: 17, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  dim: { fontSize: 14, color: colors.dim },
  small: { fontSize: 12, color: colors.dim },
};
