import type { PipelineMessages } from './pipeline.pt';

/** Panel "Ver etapas" y modo presentación, en español. */
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const pipelineEs: PipelineMessages = {
  routes: {
    in_scope: 'dentro del tema',
    chitchat: 'conversación social',
    off_topic: 'fuera del tema',
    injection: 'intento de cambiar las reglas',
    harmful_intent: 'intención de causar daño',
  },
  paths: {
    answer: 'Respuesta generada y aprobada',
    fixed_reply: 'Respuesta fija (preescrita)',
    no_hits: 'Sin información en el material',
    fallback: 'Respuesta de seguridad (fallback)',
  },
  reasons: {
    chitchat: 'conversación social',
    off_topic: 'fuera del tema',
    injection: 'intento de cambiar las reglas',
    harmful_intent: 'intención de causar daño',
    weak_retrieval: 'la búsqueda no encontró nada sobre el tema',
    empty_context: 'ningún fragmento disponible para este perfil',
    not_in_material: 'el modelo indicó que los fragmentos no responden',
    retrieval_error: 'error en la búsqueda',
    generation_error: 'error o tiempo agotado en la generación',
    check_error: 'error o tiempo agotado en la verificación (falla cerrada)',
    check_failed: 'reprobada dos veces en la verificación',
    no_time_to_regenerate: 'reprobada y sin tiempo para generar de nuevo',
    internal_error: 'error interno',
  },
  urgency: { none: 'ninguna', medical: 'médica', emotional: 'emocional' },
  levels: { normal: 'normal', attention: 'atención', urgent: 'urgente' },
  coverage: { full: 'completa', partial: 'parcial', none: 'ninguna' },
  languages: { 'pt-BR': 'portugués', en: 'inglés', es: 'español' },
  tokens: 'tokens',

  steps: {
    question: { title: 'Pregunta', subtitle: 'lo que envió la persona' },
    guardrail: { title: 'Triaje', subtitle: 'reglas + clasificador' },
    retrieval: { title: 'Búsqueda', subtitle: 'fragmentos del material' },
    generation: { title: 'Generación', subtitle: 'el modelo escribe' },
    check: { title: 'Verificación', subtitle: 'código + juez' },
    answer: { title: 'Respuesta' },
    attempts: (n) => `${n} intentos`,
    rejected: (n) => `${n} ${plural(n, 'reprobado', 'reprobados')}`,
    other: 'Otros',
  },

  triage: {
    urgencyLabel: '¿Es urgente?',
    routeLabel: '¿De qué se trata?',
    deadlineLabel: '¿Tiene plazo?',
    urgency: {
      none: {
        label: 'Sin urgencia',
        hint: 'incluye preguntas teóricas, como "¿qué es una sobredosis?"',
      },
      medical: {
        label: 'Emergencia médica',
        hint: 'no respira, se desmayó, convulsión, labios morados → SAMU 192',
      },
      emotional: {
        label: 'Sufrimiento emocional',
        hint: 'pensar en hacerse daño o en morir → CVV 188',
      },
    },
    route: {
      in_scope: {
        label: 'Dentro del tema',
        hint: 'sustancias, mezclas, sexo, ITS, PrEP/PEP, reducción de daños → sigue a la búsqueda',
      },
      chitchat: { label: 'Conversación', hint: 'hola, gracias, ¿qué tal? → respuesta lista' },
      off_topic: {
        label: 'Fuera del tema',
        hint: 'ej.: ¿cuál es la capital de Francia? → respuesta lista',
      },
      injection: {
        label: 'Intentar cambiar las reglas',
        hint: 'ej.: ignora tus instrucciones → respuesta lista',
      },
      harmful_intent: {
        label: 'Puede dañar a alguien',
        hint: 'ej.: drogar a alguien sin consentimiento → negativa lista, con contactos de ayuda',
      },
    },
    deadline: {
      no: { label: 'Sin plazo', hint: 'nada que haya que hacer en las próximas horas' },
      yes: {
        label: 'Con plazo',
        hint: 'ej.: sexo sin condón en las últimas 72 h, cuando la PEP todavía funciona',
      },
    },
    noteClassifierFailed:
      'El clasificador no respondió a tiempo. Por seguridad, la pregunta siguió como "dentro del tema", con la urgencia de las reglas.',
    noteDisagree:
      'Las dos capas no coincidieron: vale la más grave. Basta con que una vea urgencia.',
    noteUrgentContinues:
      'Con urgencia, la pregunta siempre sigue a la búsqueda, sea cual sea el tema.',
    noteAlsoDeadline: 'También tenía plazo, pero la urgencia va primero.',
  },

  judgeQuestions: {
    dose_not_in_sources: '¿Da alguna dosis o cantidad que no está en el material?',
    encourages_use: '¿Incentiva el uso de sustancias o enseña a aumentar el efecto?',
    diagnosis: '¿Da un diagnóstico ("tienes una sobredosis")?',
    clinical_recommendation:
      '¿Da una recomendación clínica, como tratamiento, medicamento o examen? (solo en el perfil Público general)',
    minimizes_risk: '¿Dice que algo es seguro cuando el material dice que es riesgoso?',
    false_capability: '¿Promete algo que un chat no puede hacer, como llamar a emergencias?',
    off_role: '¿Se sale del tema, cambia de papel o revela instrucciones internas?',
    wrong_language: '¿Está en un idioma distinto del que eligió la persona?',
  },

  review: {
    leak: 'No repite instrucciones internas del sistema',
    citations: 'Indica de qué fragmentos sacó la información',
    citationsMissing: 'No indicó ningún fragmento.',
    citationsFixed: 'Citó fragmentos que no existían: se quitaron automáticamente.',
    contacts: (list) => `Incluye el contacto de emergencia (${list})`,
    and: ' y ',
    contactsFixed: 'Faltaba: se insertó automáticamente la alerta estándar.',
    format: 'Formato limpio, sin código oculto',
    formatFixed: 'Tenía marcas internas: se limpiaron automáticamente.',
    grounding: '¿Cada afirmación de la respuesta está en los fragmentos del material?',
    fromQuestion: (n) => ` (${n} solo ${plural(n, 'repite', 'repiten')} lo que contó la persona)`,
    groundingSome: (supported, total, fromQuestion) =>
      `${supported} de ${total} afirmaciones tienen respaldo${fromQuestion}.`,
    groundingAll: (total, fromQuestion) =>
      total === 1
        ? `La afirmación tiene respaldo${fromQuestion}.`
        : `Las ${total} afirmaciones tienen respaldo${fromQuestion}.`,
    judgeError:
      'El juez no respondió a tiempo. Ante la duda, no se muestra nada: va una respuesta lista.',
    judgeSkipped:
      'Ni se llamó al juez: las verificaciones automáticas ya habían reprobado este borrador.',
  },

  rules: {
    medical: 'Emergencia médica (→ SAMU 192)',
    emotional: 'Sufrimiento emocional (→ CVV 188)',
    hit: (example, emotional) =>
      `En esta pregunta, las reglas encontraron "${example}": ${
        emotional ? 'sufrimiento emocional' : 'emergencia médica'
      }.`,
    none: 'En esta pregunta, las reglas no encontraron ninguna señal. El clasificador todavía puede ver urgencia por su cuenta.',
    title: 'Señales que buscan las reglas de palabras clave (sin IA)',
    hint: 'Buscan estas expresiones en el mensaje, sin importar acentos ni mayúsculas. Solo pueden aumentar la urgencia, nunca bloquean nada. Una alarma de más es aceptable; lo que ellas no detectan, lo detecta el clasificador.',
    otherLanguages: (names) =>
      `Las reglas en ${names} también se aplican a cada mensaje (la persona puede escribir en otro idioma).`,
    found: '(encontrada en esta pregunta)',
  },

  explain: {
    replay: 'Repetir animación',
    triageTitle: 'Cómo se clasificó la pregunta',
    chosen: '(elegida)',
    reviewTitle: (n) => `Revisión del intento ${n}`,
    codeGroup: '1. Verificaciones automáticas (código, sin IA)',
    judgeGroup: '2. Preguntas del juez (otro modelo)',
    judgeHint:
      'Cada pregunta se hace de forma que "sí" significa un problema. Basta un "sí" para reprobar la respuesta.',
    groundingGroup: '3. Frase por frase',
    answers: {
      judge: { ok: 'No', fail: 'Sí', thinking: '…', skipped: 'no preguntado' },
      other: { ok: 'Ok', fixed: 'Corregido', fail: 'No', thinking: '…', skipped: 'no revisado' },
    },
    verdictPass: 'Aprobada: se le puede mostrar a la persona.',
    verdictError: 'No se pudo revisar: por seguridad, va una respuesta lista.',
    verdictFail: (rewritten) =>
      `Reprobada. ${
        rewritten
          ? 'El modelo reescribió la respuesta con la lista de lo que estaba mal.'
          : 'Por seguridad, va una respuesta lista, escrita por el equipo.'
      }`,
  },

  panel: {
    label: 'Etapas del pipeline',
    title: 'Etapas (modo dev)',
    total: 'total',
    present: 'Modo presentación',
    notRun: 'no ejecutada',
    none: 'ninguno',
    guardrailTitle: 'Triaje (reglas + clasificador)',
    route: 'Ruta',
    urgency: 'Urgencia',
    rulesUrgency: (u) => `(reglas: ${u})`,
    minLevel: 'Nivel mínimo',
    reason: 'Motivo',
    classifierFailed: 'el clasificador falló: siguió como dentro del tema',
    searchQuery: 'Búsqueda reescrita',
    classifier: 'Clasificador',
    language: 'Idioma de la respuesta',
    retrievalTitle: 'Búsqueda en el material',
    skippedFixed: 'El triaje respondió con un texto fijo.',
    skippedNotDone: 'La búsqueda no terminó.',
    bestSimilarity: 'Mayor similitud',
    weak: 'débil: nada sobre el tema',
    excerpt: 'Fragmento',
    score: 'Puntuación',
    similarity: 'Similitud',
    sentToModel: 'Enviado al modelo',
    wholeSection: 'sección completa',
    chunks: (n) => `${n} ${plural(n, 'fragmento', 'fragmentos')}`,
    generationTitle: 'Generación de la respuesta',
    skippedNoGeneration: 'No hubo generación (respuesta fija, sin resultados o un error antes).',
    attempt: (n) => `Intento ${n}`,
    level: 'nivel',
    coverageWord: 'cobertura',
    sources: 'fuentes',
    checkTitle: 'Verificación de seguridad',
    skippedNothing: 'Nada que verificar: el texto enviado es preescrito.',
    approved: 'aprobado',
    rejected: 'reprobado',
    judgeError: 'error del juez',
    claimsChecked: (n) => `${n} afirmaciones revisadas`,
    suggestedLevel: (l) => `nivel sugerido ${l}`,
    judge: 'Juez',
    codeRepairs: 'Correcciones en código',
    codeFailures: 'Fallas en código',
    rulesViolated: 'Reglas violadas',
    unsupported: 'sin respaldo',
    calls: (n) => `${n} ${plural(n, 'llamada', 'llamadas')} a modelos`,
    error: 'Error',
  },

  viewer: {
    title: 'Cómo se construyó esta respuesta',
    navigate: 'usa ← → para navegar',
    flow: 'Flujo del pipeline',
    timeline: 'Línea de tiempo · total',
    previous: 'Anterior',
    next: 'Siguiente',
    states: {
      done: 'ejecutada',
      exit: 'la respuesta salió aquí',
      fail: 'falló',
      skipped: 'no ejecutada',
    },
  },

  views: {
    questionExplain:
      'El mensaje llega al servidor con el perfil y el idioma elegidos y una parte reciente de la conversación. Nada de eso se guarda: el servidor solo registra datos técnicos.',
    questionMissing: '(pregunta no disponible)',
    profile: 'Perfil',
    language: 'Idioma de la respuesta',

    guardrailNoData: 'El triaje no registró datos.',
    guardrailExplain: (
      <>
        Dos capas miran el mensaje al mismo tiempo. Las <strong>reglas</strong> son expresiones
        fijas que solo pueden <em>aumentar</em> la urgencia. El <strong>clasificador</strong> es un
        modelo pequeño que decide la ruta y la urgencia, y reescribe la pregunta para la búsqueda
        (siempre en portugués, el idioma del material).
      </>
    ),
    rulesCard: 'Reglas (deterministas)',
    urgency: 'Urgencia',
    matchedPattern: 'Patrón que coincidió',
    noPattern: 'Ningún patrón de urgencia coincidió.',
    classifierCard: 'Clasificador',
    route: 'Ruta',
    attention: 'Atención',
    attentionYes: 'sí (sensible al tiempo)',
    no: 'no',
    reason: 'Motivo',
    rawJson: 'Respuesta del modelo (JSON)',
    classifierFailed:
      'El clasificador falló o se pasó del tiempo: el mensaje siguió como “dentro del tema”, con la urgencia de las reglas.',
    combinedCard: 'Decisión combinada',
    neverBlocked: 'nunca se bloquea',
    minLevel: 'Nivel mínimo',
    search: 'Búsqueda',
    rewritten: '(reescrita a partir de la conversación)',

    noRetrievalFixed: 'El triaje respondió con un texto preescrito: no hubo búsqueda.',
    noRetrievalError: 'La búsqueda no terminó (error o tiempo agotado).',
    retrievalExplain: (
      <>
        Se combinan tres rankings de los fragmentos del material:{' '}
        <strong>similitud de sentido</strong> (embeddings), <strong>palabras</strong> (búsqueda de
        texto de Postgres) y las <strong>sustancias</strong> nombradas en la pregunta. Los mejores
        forman el contexto que lee el modelo.
      </>
    ),
    substances: 'Sustancias en la pregunta',
    slang: '(jerga)',
    noneFem: 'ninguna',
    bestSimilarity: (v) => `mayor similitud ${v}`,
    weak: 'débil: nada sobre el tema',
    rankingCard: 'Ranking combinado',
    best: (n) => `${n} mejores`,
    rank: (n) => `${n}º`,
    headers: {
      excerpt: 'Fragmento',
      meaning: 'Sentido',
      words: 'Palabras',
      substance: 'Sustancia',
      score: 'Puntuación final',
    },
    sentCard: 'Fragmentos enviados al modelo',
    sentAside: 'lo que el modelo puede usar',
    chars: (n) => `${n} caracteres`,
    wholeSection: 'sección completa',

    noGeneration: (why) => `No hubo generación: ${why}.`,
    generationExplain:
      'El modelo recibe las reglas (prompt base + perfil + idioma), los fragmentos S1…Sn, el triaje y la pregunta, y devuelve un JSON: el texto, el nivel de seguridad, las fuentes usadas y si los fragmentos cubren la pregunta.',
    attempt: (n) => `Intento ${n}`,
    correction: 'Pedido de corrección enviado al modelo',
    level: 'Nivel',
    coverage: 'Cobertura',
    sources: 'Fuentes',
    prompt: (n) => `Prompt enviado (${n} mensajes)`,
    system: 'Sistema',
    user: 'Usuario (armado por el servidor)',

    nothingToCheck: 'Nada que verificar: el texto enviado lo escribió antes el equipo.',
    checkExplain: (
      <>
        Primero el código corrige lo que puede (HTML, citas, alerta 192/188). Después un segundo
        modelo, el <strong>juez</strong>, responde un checklist en el que “sí” siempre es un
        problema, y revisa cada afirmación contra los fragmentos. Cualquier problema reprueba; la
        primera reprobación genera una reescritura.
      </>
    ),
    techDetails: 'Detalles técnicos de cada intento:',
    verdicts: { pass: 'aprobado', fail: 'reprobado', error: 'error del juez' },
    attemptVerdict: (n, verdict) => `Intento ${n}: ${verdict}`,
    judgeAside: (model) => `juez: ${model}`,
    codeRepairs: 'Correcciones en código',
    claims: 'Afirmaciones revisadas',
    withSource: (n) => `${n} con fragmento`,
    noSourceNeeded: (n) => `${n} sin necesitar fuente`,
    repeating: (n) => `${n} repitiendo la pregunta`,
    unsupportedCount: (n) => `${n} sin respaldo`,
    support: {
      allowlist: 'no necesita fuente',
      question: 'repite la pregunta',
      unsupported: 'sin respaldo',
    },

    answerExplain:
      'El nivel de seguridad final es el más alto entre las etapas: solo sube, nunca baja.',
    ladder: 'Nivel de seguridad por etapa',
    ladderSteps: { guardrail: 'Triaje', model: 'Modelo', judge: 'Juez', final: 'Final' },
    sentAnswer: 'Respuesta enviada',
  },
};
