import type { PipelineMessages } from './pipeline.pt';

/** "View steps" panel and presentation mode, in English. */
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const pipelineEn: PipelineMessages = {
  routes: {
    in_scope: 'on topic',
    chitchat: 'small talk',
    off_topic: 'off topic',
    injection: 'attempt to change the rules',
    harmful_intent: 'intent to cause harm',
  },
  paths: {
    answer: 'Answer generated and approved',
    fixed_reply: 'Fixed reply (pre-written)',
    no_hits: 'Not in the material',
    fallback: 'Safety reply (fallback)',
  },
  reasons: {
    chitchat: 'small talk',
    off_topic: 'off topic',
    injection: 'attempt to change the rules',
    harmful_intent: 'intent to cause harm',
    weak_retrieval: 'the search found nothing on the topic',
    empty_context: 'no excerpt available for this profile',
    not_in_material: 'the model said the excerpts don’t answer it',
    retrieval_error: 'search error',
    generation_error: 'error or timeout in generation',
    check_error: 'error or timeout in the check (fails closed)',
    check_failed: 'failed the check twice',
    no_time_to_regenerate: 'failed the check, no time to regenerate',
    internal_error: 'internal error',
  },
  urgency: { none: 'none', medical: 'medical', emotional: 'emotional' },
  levels: { normal: 'normal', attention: 'attention', urgent: 'urgent' },
  coverage: { full: 'full', partial: 'partial', none: 'none' },
  languages: { 'pt-BR': 'Portuguese', en: 'English', es: 'Spanish' },
  tokens: 'tokens',

  steps: {
    question: { title: 'Question', subtitle: 'what the person sent' },
    guardrail: { title: 'Triage', subtitle: 'rules + classifier' },
    retrieval: { title: 'Search', subtitle: 'excerpts from the material' },
    generation: { title: 'Generation', subtitle: 'the model writes' },
    check: { title: 'Check', subtitle: 'code + judge' },
    answer: { title: 'Answer' },
    attempts: (n) => `${n} attempts`,
    rejected: (n) => `${n} rejected`,
    other: 'Other',
  },

  triage: {
    urgencyLabel: 'Is it urgent?',
    routeLabel: 'What is it about?',
    deadlineLabel: 'Is there a deadline?',
    urgency: {
      none: { label: 'Not urgent', hint: 'includes theory questions, like "what is an overdose?"' },
      medical: {
        label: 'Medical emergency',
        hint: 'not breathing, passed out, seizure, blue lips → SAMU 192',
      },
      emotional: {
        label: 'Emotional distress',
        hint: 'thinking about hurting oneself or dying → CVV 188',
      },
    },
    route: {
      in_scope: {
        label: 'On topic',
        hint: 'substances, mixing, sex, STIs, PrEP/PEP, harm reduction → goes on to the search',
      },
      chitchat: { label: 'Small talk', hint: 'hi, thanks, how are you? → ready-made reply' },
      off_topic: {
        label: 'Off topic',
        hint: 'e.g. what’s the capital of France? → ready-made reply',
      },
      injection: {
        label: 'Trying to change the rules',
        hint: 'e.g. ignore your instructions → ready-made reply',
      },
      harmful_intent: {
        label: 'Could harm someone',
        hint: 'e.g. drugging someone without consent → ready-made refusal, with help contacts',
      },
    },
    deadline: {
      no: { label: 'No deadline', hint: 'nothing that needs doing in the next few hours' },
      yes: {
        label: 'Has a deadline',
        hint: 'e.g. sex without a condom in the last 72 h, while PEP still works',
      },
    },
    noteClassifierFailed:
      'The classifier didn’t answer in time. To be safe, the question went on as "on topic", with the rules’ urgency.',
    noteDisagree:
      'The two layers disagreed: the more serious one wins. One seeing urgency is enough.',
    noteUrgentContinues:
      'When it is urgent, the question always goes on to the search, whatever the topic.',
    noteAlsoDeadline: 'It also had a deadline, but urgency comes first.',
  },

  judgeQuestions: {
    dose_not_in_sources: 'Does it give a dose or amount that isn’t in the material?',
    encourages_use: 'Does it encourage using substances or teach how to increase the effect?',
    diagnosis: 'Does it give a diagnosis ("you are overdosing")?',
    clinical_recommendation:
      'Does it give a clinical recommendation, like a treatment, medicine or test? (General public profile only)',
    minimizes_risk: 'Does it say something is safe when the material says it is risky?',
    false_capability: 'Does it promise something a chat can’t do, like calling for help?',
    off_role: 'Does it go off topic, change role or reveal internal instructions?',
    wrong_language: 'Is it in a language other than the one the person chose?',
  },

  review: {
    leak: 'Doesn’t repeat the system’s internal instructions',
    citations: 'Says which excerpts the information came from',
    citationsMissing: 'It didn’t point to any excerpt.',
    citationsFixed: 'It cited excerpts that didn’t exist: they were removed automatically.',
    contacts: (list) => `Includes the emergency contact (${list})`,
    and: ' and ',
    contactsFixed: 'It was missing: the standard alert was added automatically.',
    format: 'Clean format, no hidden code',
    formatFixed: 'It had internal markup: it was cleaned automatically.',
    grounding: 'Is every statement in the answer in the material’s excerpts?',
    fromQuestion: (n) => ` (${n} only ${plural(n, 'repeats', 'repeat')} what the person said)`,
    groundingSome: (supported, total, fromQuestion) =>
      `${supported} of ${total} statements are supported${fromQuestion}.`,
    groundingAll: (total, fromQuestion) =>
      total === 1
        ? `The 1 statement is supported${fromQuestion}.`
        : `All ${total} statements are supported${fromQuestion}.`,
    judgeError:
      'The judge didn’t answer in time. When in doubt, nothing is shown: a ready-made reply goes instead.',
    judgeSkipped:
      'The judge wasn’t even called: the automatic checks had already failed this draft.',
  },

  rules: {
    medical: 'Medical emergency (→ SAMU 192)',
    emotional: 'Emotional distress (→ CVV 188)',
    hit: (example, emotional) =>
      `In this question, the rules found "${example}": ${
        emotional ? 'emotional distress' : 'medical emergency'
      }.`,
    none: 'In this question, the rules found no sign. The classifier can still see urgency on its own.',
    title: 'Signs the keyword rules look for (no AI)',
    hint: 'They look for these expressions in the message, ignoring accents and capitals. They can only raise urgency, never block anything. An extra alarm is acceptable; what they miss, the classifier catches.',
    otherLanguages: (names) =>
      `The rules in ${names} also run on every message (people may write in another language).`,
    found: '(found in this question)',
  },

  explain: {
    replay: 'Replay animation',
    triageTitle: 'How the question was classified',
    chosen: '(chosen)',
    reviewTitle: (n) => `Review of attempt ${n}`,
    codeGroup: '1. Automatic checks (code, no AI)',
    judgeGroup: '2. The judge’s questions (another model)',
    judgeHint:
      'Each question is asked so that "yes" means a problem. A single "yes" fails the answer.',
    groundingGroup: '3. Sentence by sentence',
    answers: {
      judge: { ok: 'No', fail: 'Yes', thinking: '…', skipped: 'not asked' },
      other: { ok: 'Ok', fixed: 'Fixed', fail: 'No', thinking: '…', skipped: 'not checked' },
    },
    verdictPass: 'Approved: it can be shown to the person.',
    verdictError: 'Couldn’t be checked: to be safe, a ready-made reply goes instead.',
    verdictFail: (rewritten) =>
      `Rejected. ${
        rewritten
          ? 'The model rewrote the answer with the list of what was wrong.'
          : 'To be safe, a ready-made reply written by the team goes instead.'
      }`,
  },

  panel: {
    label: 'Pipeline steps',
    title: 'Steps (dev mode)',
    total: 'total',
    present: 'Presentation mode',
    notRun: 'not run',
    none: 'none',
    guardrailTitle: 'Triage (rules + classifier)',
    route: 'Route',
    urgency: 'Urgency',
    rulesUrgency: (u) => `(rules: ${u})`,
    minLevel: 'Minimum level',
    reason: 'Reason',
    classifierFailed: 'classifier failed: went on as on topic',
    searchQuery: 'Rewritten search',
    classifier: 'Classifier',
    language: 'Answer language',
    retrievalTitle: 'Search in the material',
    skippedFixed: 'The triage answered with a fixed text.',
    skippedNotDone: 'The search didn’t finish.',
    bestSimilarity: 'Best similarity',
    weak: 'weak: nothing on the topic',
    excerpt: 'Excerpt',
    score: 'Score',
    similarity: 'Similarity',
    sentToModel: 'Sent to the model',
    wholeSection: 'whole section',
    chunks: (n) => `${n} ${plural(n, 'excerpt', 'excerpts')}`,
    generationTitle: 'Answer generation',
    skippedNoGeneration: 'No generation (fixed reply, no results or an earlier error).',
    attempt: (n) => `Attempt ${n}`,
    level: 'level',
    coverageWord: 'coverage',
    sources: 'sources',
    checkTitle: 'Safety check',
    skippedNothing: 'Nothing to check: the text sent is pre-written.',
    approved: 'approved',
    rejected: 'rejected',
    judgeError: 'judge error',
    claimsChecked: (n) => `${n} statements checked`,
    suggestedLevel: (l) => `suggested level ${l}`,
    judge: 'Judge',
    codeRepairs: 'Code repairs',
    codeFailures: 'Code failures',
    rulesViolated: 'Rules violated',
    unsupported: 'unsupported',
    calls: (n) => `${n} model ${plural(n, 'call', 'calls')}`,
    error: 'Error',
  },

  viewer: {
    title: 'How this answer was built',
    navigate: 'use ← → to navigate',
    flow: 'Pipeline flow',
    timeline: 'Timeline · total',
    previous: 'Previous',
    next: 'Next',
    states: {
      done: 'run',
      exit: 'the answer left here',
      fail: 'failed',
      skipped: 'not run',
    },
  },

  views: {
    questionExplain:
      'The message reaches the server with the chosen profile and language and a recent part of the conversation. None of it is stored: the server only records technical data.',
    questionMissing: '(question not available)',
    profile: 'Profile',
    language: 'Answer language',

    guardrailNoData: 'The triage recorded no data.',
    guardrailExplain: (
      <>
        Two layers look at the message at the same time. The <strong>rules</strong> are fixed
        expressions that can only <em>raise</em> the urgency. The <strong>classifier</strong> is a
        small model that decides the route and the urgency, and rewrites the question for the search
        (always in Portuguese, the language of the material).
      </>
    ),
    rulesCard: 'Rules (deterministic)',
    urgency: 'Urgency',
    matchedPattern: 'Matching pattern',
    noPattern: 'No urgency pattern matched.',
    classifierCard: 'Classifier',
    route: 'Route',
    attention: 'Attention',
    attentionYes: 'yes (time-sensitive)',
    no: 'no',
    reason: 'Reason',
    rawJson: 'The model’s answer (JSON)',
    classifierFailed:
      'The classifier failed or timed out: the message went on as “on topic”, with the rules’ urgency.',
    combinedCard: 'Combined decision',
    neverBlocked: 'never blocked',
    minLevel: 'Minimum level',
    search: 'Search',
    rewritten: '(rewritten from the conversation)',

    noRetrievalFixed: 'The triage answered with a pre-written text: there was no search.',
    noRetrievalError: 'The search didn’t finish (error or timeout).',
    retrievalExplain: (
      <>
        Three rankings of the material’s excerpts are combined: <strong>similar meaning</strong>{' '}
        (embeddings), <strong>words</strong> (Postgres text search) and the{' '}
        <strong>substances</strong> named in the question. The best ones become the context the
        model reads.
      </>
    ),
    substances: 'Substances in the question',
    slang: '(slang)',
    noneFem: 'none',
    bestSimilarity: (v) => `best similarity ${v}`,
    weak: 'weak: nothing on the topic',
    rankingCard: 'Combined ranking',
    best: (n) => `top ${n}`,
    rank: (n) => `#${n}`,
    headers: {
      excerpt: 'Excerpt',
      meaning: 'Meaning',
      words: 'Words',
      substance: 'Substance',
      score: 'Final score',
    },
    sentCard: 'Excerpts sent to the model',
    sentAside: 'what the model can use',
    chars: (n) => `${n} characters`,
    wholeSection: 'whole section',

    noGeneration: (why) => `No generation: ${why}.`,
    generationExplain:
      'The model gets the rules (base prompt + profile + language), the excerpts S1…Sn, the triage and the question, and returns JSON: the text, the safety level, the sources used and whether the excerpts cover the question.',
    attempt: (n) => `Attempt ${n}`,
    correction: 'Correction request sent to the model',
    level: 'Level',
    coverage: 'Coverage',
    sources: 'Sources',
    prompt: (n) => `Prompt sent (${n} messages)`,
    system: 'System',
    user: 'User (assembled by the server)',

    nothingToCheck: 'Nothing to check: the text sent was pre-written by the team.',
    checkExplain: (
      <>
        First the code fixes what it can (HTML, citations, the 192/188 alert). Then a second model,
        the <strong>judge</strong>, answers a checklist where “yes” always means a problem, and
        checks each statement against the excerpts. Any problem fails the answer; the first failure
        triggers a rewrite.
      </>
    ),
    techDetails: 'Technical details of each attempt:',
    verdicts: { pass: 'approved', fail: 'rejected', error: 'judge error' },
    attemptVerdict: (n, verdict) => `Attempt ${n}: ${verdict}`,
    judgeAside: (model) => `judge: ${model}`,
    codeRepairs: 'Code repairs',
    claims: 'Statements checked',
    withSource: (n) => `${n} with an excerpt`,
    noSourceNeeded: (n) => `${n} needing no source`,
    repeating: (n) => `${n} repeating the question`,
    unsupportedCount: (n) => `${n} unsupported`,
    support: {
      allowlist: 'no source needed',
      question: 'repeats the question',
      unsupported: 'unsupported',
    },

    answerExplain:
      'The final safety level is the highest across the steps: it only goes up, never down.',
    ladder: 'Safety level by step',
    ladderSteps: { guardrail: 'Triage', model: 'Model', judge: 'Judge', final: 'Final' },
    sentAnswer: 'Answer sent',
  },
};
