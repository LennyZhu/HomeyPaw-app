import { homeColors } from '@/theme/home-and-tabs';

export const chatColors = {
  surface: homeColors.surface,
  text: homeColors.text,
  muted: homeColors.secondaryText,
  border: homeColors.border,
  action: homeColors.controlText,
  canvas: '#F1F0EB',
  incoming: homeColors.surface,
  outgoing: '#DCEEDC',
  accent: '#34634F',
  timestamp: '#58635B',
  inactive: homeColors.controlSurface,
  avatar: { background: '#E0E4DB', text: homeColors.sageInk },
} as const;
