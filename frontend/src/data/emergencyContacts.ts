/** Os nomes e descrições ficam em src/i18n (emergency.contacts), por idioma. */
export interface EmergencyContact {
  id: 'samu' | 'bombeiros' | 'ceatox' | 'cvv';
  /** Número exibido. */
  display: string;
  /** Número para o link tel: (somente dígitos). */
  tel: string;
  primary?: boolean;
}

/** PENDÊNCIA: confirmar periodicamente com a equipe do projeto se os números seguem vigentes. */
export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  { id: 'samu', display: '192', tel: '192', primary: true },
  { id: 'bombeiros', display: '193', tel: '193' },
  { id: 'ceatox', display: '0800 722 6001', tel: '08007226001' },
  { id: 'cvv', display: '188', tel: '188' },
];
