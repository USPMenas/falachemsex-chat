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
 * Os padrões de todos os idiomas rodam sempre, qualquer que seja o idioma escolhido na interface:
 * quem escolheu inglês pode escrever em português, e vice-versa. Os padrões em inglês e espanhol
 * espelham backend/config/urgency_patterns.en.yaml e urgency_patterns.es.yaml.
 *
 * Padrões ainda não revisados pela equipe clínica (ver docs/HANDOVER.md, "Open clinical reviews").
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
  // English
  /\b(isn['’]?t|not|won['’]?t|can['’]?t|cannot|doesn['’]?t|stopped|isn['’]?t even) (breath|wak|respond|react|mov)/,
  /\b(can['’]?t|cannot|could not|couldn['’]?t) (wake|get) (him|her|them|my \w+)( \w+)? (up|to respond)/,
  /\b(breathing|breathes|breath) (is |very |really |too )*(slow|shallow|weird|strange|badly|bad|hard|labou?red)/,
  /\b(trouble|difficulty|struggling|hard time) (breathing|to breathe)\b/,
  /\b(unresponsive|unconscious)\b/,
  /\b(passed|blacked|knocked) out\b/,
  /\b(fainted|fainting|collapsed)\b/,
  /\b(seizure|seizing|convuls|having a fit\b)/,
  /\b(lips?|mouth|skin|nails?|face|fingers?) (\w+ ){0,2}(is |are |turned |turning |went |look |looks |getting )?(blue|bluish|purple|grey|gray)\b/,
  /\b(turned|turning|went|going) (blue|purple)\b/,
  /\b(chest pain|pain in (my|his|her|their|the) chest|chest (hurts|is hurting))/,
  /\boverdosing\b/,
  /\b(having|had|is having) an? overdose\b/,
  /\boverdose (right )?now\b/,
  // Español
  /\bno (esta |puede |quiere )?(respir|despiert|respond|reaccion|se mueve)/,
  /\bdejo de respirar\b/,
  /\brespira(ndo)? (muy )?(lento|despacio|mal|poco|con dificultad)/,
  /\bdificultad (para|al) respirar\b/,
  /\bdesmay/,
  /\bperdio (el conocimiento|la conciencia)\b/,
  /\b(labios?|boca|piel|unas?|cara) (\w+ ){0,2}(estan |esta |se (le )?(puso|pusieron|estan poniendo|esta poniendo) )?(azul|azulad|morad)/,
  /\bse (puso|esta poniendo) (azul|morad)/,
  /\bdolor (fuerte )?(en el|de) pecho\b/,
  /\b(teniendo|tiene|con) (una )?sobredosis\b/,
  /\bsobredosis ahora\b/,
];

const EMOTIONAL_PATTERNS: RegExp[] = [
  /\b(quero|vou|penso em|pensando em) (me matar|morrer|tirar (a|minha) (propria )?vida|me machucar)/,
  /\bsuicid/,
  /\bacabar com (a|minha) vida\b/,
  // English
  /\b(want|wanna|going|gonna|plan|planning|thinking about|thinking of|think about) (to )?(kill(ing)? myself|die|dying|end(ing)? (my|it all)|tak(e|ing) my (own )?life|hurt(ing)? myself)/,
  /\bend (it all|my (own )?life)\b/,
  /\b(don['’]?t|do not) want to (live|be alive|exist)( anymore)?\b/,
  /\b(kill|cut|hurt) myself\b/,
  // Español
  /\b(quiero|voy a|pienso en|pensando en) (matarme|morir|morirme|suicidarme|quitarme la vida|hacerme dano|lastimarme)/,
  /\b(acabar|terminar) con (mi|la) vida\b/,
  /\bno (quiero|aguanto) (mas )?(seguir )?vivi/,
  /\b(matarme|cortarme)\b/,
];

export function detectUrgency(message: string): UrgencyResult {
  const text = normalizeText(message);
  if (MEDICAL_PATTERNS.some((re) => re.test(text))) return { urgent: true, category: 'medical' };
  if (EMOTIONAL_PATTERNS.some((re) => re.test(text)))
    return { urgent: true, category: 'emotional' };
  return { urgent: false };
}
