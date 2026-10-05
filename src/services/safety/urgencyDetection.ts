import { normalizeText } from '../../utils/text';

/**
 * Triagem LOCAL e PROVISÓRIA de mensagens potencialmente urgentes.
 *
 * Objetivo único: mostrar os contatos de emergência imediatamente, sem esperar a API.
 * Não é um classificador clínico. A classificação definitiva de segurança deve vir do
 * backend e ser validada pela equipe clínica do projeto. Falsos positivos são aceitáveis
 * (o custo é mostrar os contatos de emergência); falsos negativos são esperados e por isso
 * o botão "Preciso de ajuda urgente" fica sempre visível.
 *
 * PENDÊNCIA CLÍNICA: lista de padrões a ser revisada por especialistas.
 */
export type UrgencyCategory = 'medical' | 'emotional';

export interface UrgencyResult {
  urgent: boolean;
  category?: UrgencyCategory;
}

const MEDICAL_PATTERNS: RegExp[] = [
  /\bnao (esta |ta |consigo |quer )?(acord|respir|respond|reag|mexe)/,
  /\bparou de respirar\b/,
  /\brespira(ndo)? (muito )?(devagar|mal|pouco|com dificuldade)/,
  /\bdificuldade (para|pra|de) respirar\b/,
  /\bdesmai/,
  /\bdesacordad/,
  /\binconscien/,
  /\bapagou\b/,
  /\bconvuls/,
  /\b(labios?|boca|pele|unhas?|rosto) (estao |esta |ficou |ficaram )?(azul|azulad|roxo|roxa|roxos|roxas)/,
  /\b(ficou|esta|ta) (azul|azulad|roxo|roxa)/,
  /\bdor (forte )?no peito\b/,
  /\boverdose agora\b/,
  /\btendo (uma )?overdose\b/,
  /\b(esta|ta) (tendo|com) (uma )?overdose\b/,
];

const EMOTIONAL_PATTERNS: RegExp[] = [
  /\b(quero|vou|penso em|pensando em) (me matar|morrer|tirar (a|minha) (propria )?vida|me machucar)/,
  /\bsuicid/,
  /\bacabar com (a|minha) vida\b/,
];

export function detectUrgency(message: string): UrgencyResult {
  const text = normalizeText(message);
  if (MEDICAL_PATTERNS.some((re) => re.test(text))) return { urgent: true, category: 'medical' };
  if (EMOTIONAL_PATTERNS.some((re) => re.test(text)))
    return { urgent: true, category: 'emotional' };
  return { urgent: false };
}
