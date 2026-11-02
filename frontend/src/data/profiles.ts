import type { UserProfile } from '../types/chat';

export const PROFILE_OPTIONS: Array<{ value: UserProfile; label: string; description: string }> = [
  {
    value: 'user',
    label: 'Usuário comum',
    description: 'Explicações claras, diretas e sem termos complicados.',
  },
  {
    value: 'health-professional',
    label: 'Profissional da saúde',
    description: 'Linguagem técnica, síntese clínica e referências.',
  },
];

export const profileLabel = (profile: UserProfile) =>
  PROFILE_OPTIONS.find((option) => option.value === profile)?.label ?? '';
