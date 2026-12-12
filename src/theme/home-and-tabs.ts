export const homeColors = {
  background: '#F6F5F3',
  surface: '#FFFFFF',
  text: '#171717',
  secondaryText: '#666666',
  controlSurface: '#F0F0EE',
  controlText: '#222222',
  controlSecondaryText: '#555555',
  avatarInitial: '#333333',
  sage: '#78866C',
  sageSoft: '#E9EBE2',
  sageInk: '#34432C',
  border: '#E8E8E8',
  neutral: '#ECEBE8',
  danger: '#9C3737',
} as const;

export const homeLayout = {
  screenPadding: 20,
  sectionGap: 12,
  cardPadding: 16,
  cardRadius: 20,
  imageRadius: 16,
} as const;

export const homeCardShadow = {
  shadowColor: '#171717',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.045,
  shadowRadius: 10,
  elevation: 1,
} as const;

export const tabColors = {
  surface: 'rgba(255,255,255,0.94)',
  selected: '#222222',
  inactive: '#555555',
  onSelected: '#FFFFFF',
} as const;
