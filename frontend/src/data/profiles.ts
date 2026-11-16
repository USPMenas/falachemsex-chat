import type { UserProfile } from '../types/chat';

/**
 * A ordem dos perfis e os rótulos em português (usados pelo modo apresentação, só em pt-BR).
 * Na interface, os rótulos vêm de src/i18n (profile.options), no idioma escolhido.
 */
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
