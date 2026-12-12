import { homeColors } from '@/theme/home-and-tabs';

export const chatColors = {
  surface: homeColors.surface,
  text: homeColors.text,
  muted: homeColors.secondaryText,
  border: homeColors.border,
  action: homeColors.controlText,
  incoming: '#F3F3F4',
  outgoing: '#E0E4E9',
  inactive: '#D3D3D6',
} as const;
