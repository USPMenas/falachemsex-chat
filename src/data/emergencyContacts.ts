export interface EmergencyContact {
  id: string;
  name: string;
  description: string;
  /** Número exibido. */
  display: string;
  /** Número para o link tel: (somente dígitos). */
  tel: string;
  primary?: boolean;
}

/** PENDÊNCIA: confirmar periodicamente com a equipe do projeto se os números seguem vigentes. */
export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'samu',
    name: 'SAMU',
    description: 'Urgência médica',
    display: '192',
    tel: '192',
    primary: true,
  },
  {
    id: 'bombeiros',
    name: 'Bombeiros / Resgate',
    description: 'Acidentes e resgate',
    display: '193',
    tel: '193',
  },
  {
    id: 'ceatox',
    name: 'Disque Intoxicação / CEATOX',
    description: 'Orientação sobre intoxicações',
    display: '0800 722 6001',
    tel: '08007226001',
  },
  { id: 'cvv', name: 'CVV', description: 'Apoio emocional, 24 horas', display: '188', tel: '188' },
];

export const EMERGENCY_MAIN_MESSAGE =
  'Se alguém estiver inconsciente, com dificuldade para respirar, convulsão, dor no peito, coloração azulada ou outro sinal grave, acione imediatamente o SAMU pelo 192.';

export const EMERGENCY_DISCLAIMER =
  'O FalaChemsex Chat é um serviço educativo. Ele não é um serviço de emergência, não acompanha conversas em tempo real e não conhece o estado de saúde de ninguém.';
