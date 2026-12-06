/** Os nomes e descrições ficam em src/i18n (emergency.contacts), por idioma. */
export interface EmergencyContact {
  id: 'samu' | 'policia' | 'bombeiros' | 'ciatox' | 'cvv' | 'direitosHumanos' | 'mulher';
  /** Número exibido. */
  display: string;
  /** Número para o link tel: (somente dígitos). */
  tel: string;
  /** Grupo no diálogo "Preciso de ajuda urgente" (títulos em src/i18n, emergency.groups). */
  group: 'emergency' | 'support';
  primary?: boolean;
  /** Também aparece no quadro que surge logo depois de uma mensagem urgente (só os essenciais). */
  callout?: boolean;
}

/**
 * Lista revisada pela equipe de enfermagem (EERP-USP) em 2026-12-01. Os números devem ser
 * confirmados periodicamente com a equipe do projeto.
 */
export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  { id: 'samu', display: '192', tel: '192', group: 'emergency', primary: true, callout: true },
  { id: 'policia', display: '190', tel: '190', group: 'emergency' },
  { id: 'bombeiros', display: '193', tel: '193', group: 'emergency' },
  { id: 'ciatox', display: '0800 722 6001', tel: '08007226001', group: 'support', callout: true },
  { id: 'cvv', display: '188', tel: '188', group: 'support', callout: true },
  { id: 'direitosHumanos', display: '100', tel: '100', group: 'support' },
  { id: 'mulher', display: '180', tel: '180', group: 'support' },
];
