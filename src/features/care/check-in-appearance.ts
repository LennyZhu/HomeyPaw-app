import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import type { CareType, HealthObservationType } from '@/types/database';

type CheckInKind = Exclude<CareType, 'health'> | HealthObservationType;
type Appearance = {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  ink: string;
  tint: string;
};

const oat = { ink: '#93602F', tint: '#FAF1E5' };
const leaf = { ink: '#426F5D', tint: '#EAF3ED' };
const clay = { ink: '#A14F45', tint: '#FBEDEA' };
const mist = { ink: '#456B88', tint: '#EAF2F8' };
const stone = { ink: '#655F59', tint: '#F4F2EF' };

export const checkInAppearance = {
  feeding: { icon: 'bowl-outline', ...oat },
  walk: { icon: 'paw-outline', ...leaf },
  medicine: { icon: 'pill', ...clay },
  bath: { icon: 'bathtub-outline', ...mist },
  grooming: { icon: 'content-cut', ...stone },
  other: { icon: 'dots-horizontal-circle-outline', ...stone },
  stool: { icon: 'emoticon-poop-outline', ...oat },
  vomiting: { icon: 'stomach', ...clay },
  energy: { icon: 'pulse', ...leaf },
} as const satisfies Record<CheckInKind, Appearance>;
