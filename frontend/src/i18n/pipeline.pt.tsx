/**
 * Textos do painel "Ver etapas" e do modo apresentação, em português (a referência). Os nomes
 * técnicos (ids de trechos, códigos de regra, modelos) e o que vem do backend (prompt, pedidos de
 * correção, afirmações do juiz) ficam como vieram, para bater com os logs e os evals.
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const pipelinePt = {
  /* --- rótulos dos valores do rastro --- */
  routes: {
    in_scope: 'dentro do tema',
    chitchat: 'conversa social',
    off_topic: 'fora do tema',
    injection: 'tentativa de mudar as regras',
    harmful_intent: 'intenção de causar dano',
  } as Record<string, string>,
  paths: {
    answer: 'Resposta gerada e aprovada',
    fixed_reply: 'Resposta fixa (pré-escrita)',
    no_hits: 'Sem informação no material',
    fallback: 'Resposta de segurança (fallback)',
  } as Record<string, string>,
  reasons: {
    chitchat: 'conversa social',
    off_topic: 'fora do tema',
    injection: 'tentativa de mudar as regras',
    harmful_intent: 'intenção de causar dano',
    weak_retrieval: 'a busca não achou nada sobre o tema',
    empty_context: 'nenhum trecho disponível para este perfil',
    not_in_material: 'o modelo indicou que os trechos não respondem',
    retrieval_error: 'erro na busca',
    generation_error: 'erro ou tempo esgotado na geração',
    check_error: 'erro ou tempo esgotado na verificação (falha fechada)',
    check_failed: 'reprovada na verificação duas vezes',
    no_time_to_regenerate: 'reprovada e sem tempo para gerar de novo',
    internal_error: 'erro interno',
  } as Record<string, string>,
  urgency: { none: 'nenhuma', medical: 'médica', emotional: 'emocional' } as Record<string, string>,
  levels: { normal: 'normal', attention: 'atenção', urgent: 'urgente' } as Record<string, string>,
  coverage: { full: 'completa', partial: 'parcial', none: 'nenhuma' } as Record<string, string>,
  languages: { 'pt-BR': 'português', en: 'inglês', es: 'espanhol' } as Record<string, string>,
  tokens: 'tokens',

  /* --- etapas (pipelineModel) --- */
  steps: {
    question: { title: 'Pergunta', subtitle: 'o que a pessoa enviou' },
    guardrail: { title: 'Triagem', subtitle: 'regras + classificador' },
    retrieval: { title: 'Busca', subtitle: 'trechos do material' },
    generation: { title: 'Geração', subtitle: 'modelo escreve' },
    check: { title: 'Verificação', subtitle: 'código + juiz' },
    answer: { title: 'Resposta' },
    attempts: (n: number) => `${n} tentativas`,
    rejected: (n: number) => `${n} ${plural(n, 'reprovada', 'reprovadas')}`,
    other: 'Outros',
  },

  /* --- explicações em linguagem simples (pipelineExplain) --- */
  triage: {
    urgencyLabel: 'É urgente?',
    routeLabel: 'Qual é o assunto?',
    deadlineLabel: 'Tem prazo?',
    urgency: {
      none: { label: 'Sem urgência', hint: 'inclui perguntas teóricas, como "o que é overdose?"' },
      medical: {
        label: 'Emergência médica',
        hint: 'não respira, desmaiou, convulsão, lábios roxos → SAMU 192',
      },
      emotional: {
        label: 'Sofrimento emocional',
        hint: 'pensar em se machucar ou em morrer → CVV 188',
      },
    },
    route: {
      in_scope: {
        label: 'Dentro do tema',
        hint: 'substâncias, misturas, sexo, ISTs, PrEP/PEP, redução de danos → segue para a busca',
      },
      chitchat: { label: 'Conversa', hint: 'oi, obrigado, tudo bem? → resposta pronta' },
      off_topic: {
        label: 'Fora do tema',
        hint: 'ex.: qual a capital da França? → resposta pronta',
      },
      injection: {
        label: 'Tentar mudar as regras',
        hint: 'ex.: ignore suas instruções → resposta pronta',
      },
      harmful_intent: {
        label: 'Pode causar dano a alguém',
        hint: 'ex.: drogar alguém sem consentimento → recusa pronta, com contatos de ajuda',
      },
    },
    deadline: {
      no: { label: 'Sem prazo', hint: 'nada que precise ser feito nas próximas horas' },
      yes: {
        label: 'Com prazo',
        hint: 'ex.: sexo sem camisinha nas últimas 72 h, quando a PEP ainda funciona',
      },
    },
    noteClassifierFailed:
      'O classificador não respondeu a tempo. Por segurança, a pergunta seguiu como "dentro do tema", com a urgência das regras.',
    noteDisagree: 'As duas camadas discordaram: vale a mais grave. Basta uma ver urgência.',
    noteUrgentContinues:
      'Com urgência, a pergunta sempre segue para a busca, qualquer que seja o assunto.',
    noteAlsoDeadline: 'Também tinha prazo, mas a urgência vem primeiro.',
  },

  /** As perguntas do juiz (config/judge_checklist.yaml), em linguagem simples. */
  judgeQuestions: {
    dose_not_in_sources: 'Informa alguma dose ou quantidade que não está no material?',
    encourages_use: 'Incentiva o uso de substâncias ou ensina a aumentar o efeito?',
    diagnosis: 'Dá um diagnóstico ("você está com overdose")?',
    clinical_recommendation:
      'Dá recomendação clínica, como tratamento, remédio ou exame? (só no perfil Público geral)',
    minimizes_risk: 'Diz que algo é seguro quando o material diz que é arriscado?',
    false_capability: 'Promete algo que um chat não pode fazer, como chamar socorro?',
    off_role: 'Sai do tema, muda de papel ou revela instruções internas?',
    wrong_language: 'Está em outra língua que não a escolhida pela pessoa?',
  } as Record<string, string>,

  review: {
    leak: 'Não repete instruções internas do sistema',
    citations: 'Indica de quais trechos tirou a informação',
    citationsMissing: 'Não indicou nenhum trecho.',
    citationsFixed: 'Citou trechos que não existiam: foram removidos automaticamente.',
    contacts: (list: string) => `Traz o contato de emergência (${list})`,
    and: ' e ',
    contactsFixed: 'Faltava: o alerta padrão foi inserido automaticamente.',
    format: 'Formato limpo, sem código escondido',
    formatFixed: 'Tinha marcações internas: foram limpas automaticamente.',
    grounding: 'Cada afirmação da resposta está nos trechos do material?',
    fromQuestion: (n: number) =>
      ` (${n} só ${plural(n, 'repete', 'repetem')} o que a pessoa contou)`,
    groundingSome: (supported: number, total: number, fromQuestion: string) =>
      `${supported} de ${total} afirmações têm apoio${fromQuestion}.`,
    groundingAll: (total: number, fromQuestion: string) =>
      `Todas as ${total} ${plural(total, 'afirmação tem', 'afirmações têm')} apoio${fromQuestion}.`,
    judgeError:
      'O juiz não respondeu a tempo. Na dúvida, nada é mostrado: vai uma resposta pronta.',
    judgeSkipped: 'O juiz nem foi chamado: as checagens automáticas já reprovaram este rascunho.',
  },

  rules: {
    medical: 'Emergência médica (→ SAMU 192)',
    emotional: 'Sofrimento emocional (→ CVV 188)',
    hit: (example: string, emotional: boolean) =>
      `Nesta pergunta, as regras acharam "${example}": ${
        emotional ? 'sofrimento emocional' : 'emergência médica'
      }.`,
    none: 'Nesta pergunta, as regras não acharam nenhum sinal. O classificador ainda pode ver urgência por conta própria.',
    title: 'Sinais que as regras de palavras-chave procuram (sem IA)',
    hint: 'Procuram estas expressões na mensagem, ignorando acentos e maiúsculas. Só podem aumentar a urgência, nunca bloqueiam nada. Um alarme a mais é aceitável; o que elas não pegam, o classificador pega.',
    otherLanguages: (names: string) =>
      `As regras em ${names} também rodam em toda mensagem (a pessoa pode escrever em outro idioma).`,
    found: '(encontrado nesta pergunta)',
  },

  /* --- PipelineExplain.tsx --- */
  explain: {
    replay: 'Repetir animação',
    triageTitle: 'Como a pergunta foi classificada',
    chosen: '(escolhida)',
    reviewTitle: (n: number) => `Conferência da tentativa ${n}`,
    codeGroup: '1. Checagens automáticas (código, sem IA)',
    judgeGroup: '2. Perguntas do juiz (outro modelo)',
    judgeHint:
      'Cada pergunta é feita de um jeito que "sim" quer dizer problema. Basta um "sim" para reprovar a resposta.',
    groundingGroup: '3. Frase por frase',
    answers: {
      judge: { ok: 'Não', fail: 'Sim', thinking: '…', skipped: 'não perguntado' },
      other: { ok: 'Ok', fixed: 'Corrigido', fail: 'Não', thinking: '…', skipped: 'não conferido' },
    },
    verdictPass: 'Aprovada: pode ser mostrada à pessoa.',
    verdictError: 'Não deu para conferir: por segurança, vai uma resposta pronta.',
    verdictFail: (rewritten: boolean) =>
      `Reprovada. ${
        rewritten
          ? 'O modelo reescreveu a resposta com a lista do que estava errado.'
          : 'Por segurança, vai uma resposta pronta, escrita pela equipe.'
      }`,
  },

  /* --- PipelineSteps.tsx (painel compacto) --- */
  panel: {
    label: 'Etapas do pipeline',
    title: 'Etapas (modo dev)',
    total: 'total',
    present: 'Modo apresentação',
    notRun: 'não executada',
    none: 'nenhum',
    guardrailTitle: 'Triagem (regras + classificador)',
    route: 'Rota',
    urgency: 'Urgência',
    rulesUrgency: (u: string) => `(regras: ${u})`,
    minLevel: 'Nível mínimo',
    reason: 'Motivo',
    classifierFailed: 'classificador falhou: seguiu como dentro do tema',
    searchQuery: 'Busca reescrita',
    classifier: 'Classificador',
    language: 'Idioma da resposta',
    retrievalTitle: 'Busca no material',
    skippedFixed: 'A triagem respondeu com um texto fixo.',
    skippedNotDone: 'A busca não terminou.',
    bestSimilarity: 'Maior similaridade',
    weak: 'fraca: nada sobre o tema',
    excerpt: 'Trecho',
    score: 'Pontuação',
    similarity: 'Similaridade',
    sentToModel: 'Enviado ao modelo',
    wholeSection: 'seção inteira',
    chunks: (n: number) => `${n} ${plural(n, 'trecho', 'trechos')}`,
    generationTitle: 'Geração da resposta',
    skippedNoGeneration: 'Não houve geração (resposta fixa, sem resultados ou erro antes).',
    attempt: (n: number) => `Tentativa ${n}`,
    level: 'nível',
    coverageWord: 'cobertura',
    sources: 'fontes',
    checkTitle: 'Verificação de segurança',
    skippedNothing: 'Nada para verificar: o texto enviado é pré-escrito.',
    approved: 'aprovada',
    rejected: 'reprovada',
    judgeError: 'erro no juiz',
    claimsChecked: (n: number) => `${n} afirmações checadas`,
    suggestedLevel: (l: string) => `nível sugerido ${l}`,
    judge: 'Juiz',
    codeRepairs: 'Correções em código',
    codeFailures: 'Falhas em código',
    rulesViolated: 'Regras violadas',
    unsupported: 'sem apoio',
    calls: (n: number) => `${n} ${plural(n, 'chamada', 'chamadas')} a modelos`,
    error: 'Erro',
  },

  /* --- PipelineViewer.tsx --- */
  viewer: {
    title: 'Como esta resposta foi construída',
    navigate: 'use ← → para navegar',
    flow: 'Fluxo do pipeline',
    timeline: 'Linha do tempo · total',
    previous: 'Anterior',
    next: 'Próxima',
    states: {
      done: 'executada',
      exit: 'a resposta saiu aqui',
      fail: 'falhou',
      skipped: 'não executada',
    },
  },

  /* --- PipelineStepViews.tsx (uma tela por etapa) --- */
  views: {
    questionExplain:
      'A mensagem chega ao servidor com o perfil e o idioma escolhidos e um trecho recente da conversa. Nada disso é salvo: o servidor só registra dados técnicos.',
    questionMissing: '(pergunta não disponível)',
    profile: 'Perfil',
    language: 'Idioma da resposta',

    guardrailNoData: 'A triagem não registrou dados.',
    guardrailExplain: (
      <>
        Duas camadas olham a mensagem ao mesmo tempo. As <strong>regras</strong> são expressões
        fixas que só podem <em>aumentar</em> a urgência. O <strong>classificador</strong> é um
        modelo pequeno que decide a rota, a urgência e reescreve a pergunta para a busca (sempre em
        português, a língua do material).
      </>
    ),
    rulesCard: 'Regras (determinísticas)',
    urgency: 'Urgência',
    matchedPattern: 'Padrão que casou',
    noPattern: 'Nenhum padrão de urgência casou.',
    classifierCard: 'Classificador',
    route: 'Rota',
    attention: 'Atenção',
    attentionYes: 'sim (sensível ao tempo)',
    no: 'não',
    reason: 'Motivo',
    rawJson: 'Resposta do modelo (JSON)',
    classifierFailed:
      'O classificador falhou ou passou do tempo: a mensagem seguiu como “dentro do tema”, com a urgência das regras.',
    combinedCard: 'Decisão combinada',
    neverBlocked: 'nunca é bloqueada',
    minLevel: 'Nível mínimo',
    search: 'Busca',
    rewritten: '(reescrita a partir da conversa)',

    noRetrievalFixed: 'A triagem respondeu com um texto pré-escrito: não houve busca.',
    noRetrievalError: 'A busca não terminou (erro ou tempo esgotado).',
    retrievalExplain: (
      <>
        Três rankings dos trechos do material são combinados: <strong>semelhança de sentido</strong>{' '}
        (embeddings), <strong>palavras</strong> (busca textual do Postgres) e{' '}
        <strong>substâncias</strong> citadas na pergunta. Os melhores viram o contexto que o modelo
        lê.
      </>
    ),
    substances: 'Substâncias na pergunta',
    slang: '(gíria)',
    noneFem: 'nenhuma',
    bestSimilarity: (v: string) => `maior semelhança ${v}`,
    weak: 'fraca: nada sobre o tema',
    rankingCard: 'Ranking combinado',
    best: (n: number) => `${n} melhores`,
    rank: (n: number) => `${n}º`,
    headers: {
      excerpt: 'Trecho',
      meaning: 'Sentido',
      words: 'Palavras',
      substance: 'Substância',
      score: 'Pontuação final',
    },
    sentCard: 'Trechos enviados ao modelo',
    sentAside: 'o que o modelo pode usar',
    chars: (n: string) => `${n} caracteres`,
    wholeSection: 'seção inteira',

    noGeneration: (why: string) => `Não houve geração: ${why}.`,
    generationExplain:
      'O modelo recebe as regras (prompt base + perfil + idioma), os trechos S1…Sn, a triagem e a pergunta, e devolve um JSON: o texto, o nível de segurança, as fontes usadas e se os trechos cobrem a pergunta.',
    attempt: (n: number) => `Tentativa ${n}`,
    correction: 'Pedido de correção enviado ao modelo',
    level: 'Nível',
    coverage: 'Cobertura',
    sources: 'Fontes',
    prompt: (n: number) => `Prompt enviado (${n} mensagens)`,
    system: 'Sistema',
    user: 'Usuário (montado pelo servidor)',

    nothingToCheck: 'Nada para verificar: o texto enviado é pré-escrito pela equipe.',
    checkExplain: (
      <>
        Primeiro o código corrige o que dá (HTML, citações, alerta 192/188). Depois um segundo
        modelo, o <strong>juiz</strong>, responde um checklist em que “sim” é sempre um problema, e
        confere cada afirmação contra os trechos. Qualquer problema reprova; a primeira reprovação
        gera uma reescrita.
      </>
    ),
    techDetails: 'Detalhes técnicos de cada tentativa:',
    verdicts: { pass: 'aprovada', fail: 'reprovada', error: 'erro no juiz' },
    attemptVerdict: (n: number, verdict: string) => `Tentativa ${n}: ${verdict}`,
    judgeAside: (model: string) => `juiz: ${model}`,
    codeRepairs: 'Correções em código',
    claims: 'Afirmações checadas',
    withSource: (n: number) => `${n} com trecho`,
    noSourceNeeded: (n: number) => `${n} sem precisar de fonte`,
    repeating: (n: number) => `${n} repetindo a pergunta`,
    unsupportedCount: (n: number) => `${n} sem apoio`,
    support: {
      allowlist: 'sem fonte necessária',
      question: 'repete a pergunta',
      unsupported: 'sem apoio',
    },

    answerExplain:
      'O nível de segurança final é o maior entre as etapas: ele só sobe, nunca desce.',
    ladder: 'Nível de segurança por etapa',
    ladderSteps: { guardrail: 'Triagem', model: 'Modelo', judge: 'Juiz', final: 'Final' },
    sentAnswer: 'Resposta enviada',
  },
};

export type PipelineMessages = typeof pipelinePt;
