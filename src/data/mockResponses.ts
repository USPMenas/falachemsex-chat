/* ==========================================================================
   RESPOSTAS SIMULADAS — somente para a fase sem backend.
   Conteúdo derivado do protótipo, ainda NÃO revisado pela equipe clínica.
   Remover (junto com mockChatService.ts) quando o RAG estiver conectado.
   ========================================================================== */
import type { Citation, ContentBlock, SafetyLevel, UserProfile } from '../types/chat';
import { SITE_SECTIONS, SITE_URL, type SiteSectionKey } from './site';

export const MOCK_REVIEWED_AT = '2026-08-01';

// MOCK: referências ilustrativas. Substituir pelas citações reais retornadas pelo RAG.
const SRC = {
  fcGhb: {
    id: 'mock-fc-ghb',
    title: 'GHB/GBL: efeitos, riscos e cuidados',
    publisher: 'FalaChemsex USP · conteúdo educativo',
    url: SITE_URL,
  },
  fcInter: {
    id: 'mock-fc-inter',
    title: 'Interações entre substâncias',
    publisher: 'FalaChemsex USP · conteúdo educativo',
    url: SITE_URL,
  },
  fcAjuda: {
    id: 'mock-fc-ajuda',
    title: 'Onde buscar ajuda',
    publisher: 'FalaChemsex USP · rede de serviços',
    url: SITE_URL,
  },
  fcPrev: {
    id: 'mock-fc-prev',
    title: 'Prevenção combinada de ISTs',
    publisher: 'FalaChemsex USP · conteúdo educativo',
    url: SITE_URL,
  },
  fcReducao: {
    id: 'mock-fc-reducao',
    title: 'Redução de danos',
    publisher: 'FalaChemsex USP · conteúdo educativo',
    url: SITE_URL,
  },
  busardo: {
    id: 'mock-busardo',
    title:
      'GHB pharmacology and toxicology: acute intoxication, concentrations in blood and urine in forensic cases and treatment of the withdrawal syndrome',
    authors: ['Busardò FP', 'Jones AW'],
    year: 2015,
    publisher: 'Current Neuropharmacology',
  },
  euda: {
    id: 'mock-euda',
    title: 'Chemsex: respostas em saúde, redução de danos e cuidado integrado',
    publisher: 'Relatório técnico europeu (EUDA/EMCDDA) · referência ilustrativa',
  },
  msPrep: {
    id: 'mock-ms-prep',
    title: 'PCDT para Profilaxia Pré-Exposição (PrEP) de risco à infecção pelo HIV',
    publisher: 'Ministério da Saúde (Brasil)',
  },
  msPep: {
    id: 'mock-ms-pep',
    title:
      'PCDT para Profilaxia Pós-Exposição (PEP) de risco à infecção pelo HIV, IST e hepatites virais',
    publisher: 'Ministério da Saúde (Brasil)',
  },
  ceatox: {
    id: 'mock-ceatox',
    title: 'Orientação toxicológica: Disque-Intoxicação',
    publisher: 'Rede Nacional de Centros de Informação e Assistência Toxicológica',
  },
} satisfies Record<string, Citation>;

const S = (text: string): ContentBlock => ({ type: 'summary', text });
const P = (text: string): ContentBlock => ({ type: 'paragraph', text });
const H = (text: string): ContentBlock => ({ type: 'heading', text });
const L = (items: string[]): ContentBlock => ({ type: 'list', items });
const STEPS = (items: string[]): ContentBlock => ({ type: 'steps', items });
const WARN = (title: string, text: string): ContentBlock => ({
  type: 'alert',
  level: 'attention',
  title,
  text,
});
const URG = (title: string, items: string[], text?: string): ContentBlock => ({
  type: 'alert',
  level: 'urgent',
  title,
  text,
  items,
});
const DET = (title: string, items: string[]): ContentBlock => ({ type: 'details', title, items });
const LK = (keys: SiteSectionKey[]): ContentBlock => ({
  type: 'links',
  items: keys.map((k) => SITE_SECTIONS[k]),
});

const PRO_NOTE = P(
  'Conteúdo de apoio educativo. Não substitui protocolos institucionais nem o julgamento clínico.',
);
const USER_NOTE = P(
  'Esta é uma informação educativa e não substitui atendimento profissional. Nos serviços de saúde você pode ser atendido sem julgamento.',
);

export type MockTopic =
  | 'ghb'
  | 'overdose'
  | 'ist'
  | 'acolhimento'
  | 'combinacoes'
  | 'reducao'
  | 'encaminhamento'
  | 'geral';

interface MockEntry {
  blocks: ContentBlock[];
  sources: Citation[];
  safetyLevel: SafetyLevel;
}

type MockKnowledgeBase = Record<MockTopic, Record<UserProfile, MockEntry>>;

export const MOCK_KB: MockKnowledgeBase = {
  ghb: {
    user: {
      safetyLevel: 'attention',
      blocks: [
        S(
          'Sim. Misturar álcool com GHB aumenta muito o risco. As duas substâncias diminuem a atividade do sistema nervoso e, juntas, podem causar sedação profunda, perda de consciência e respiração muito lenta, mesmo em quantidades que sozinhas pareceriam pequenas.',
        ),
        URG('ligue 192 (SAMU) se a pessoa', [
          'não acorda ou não responde quando é chamada ou tocada',
          'respira devagar, com ronco estranho ou com pausas',
          'tem convulsão',
          'fica com lábios ou pele azulados',
        ]),
        H('Se a mistura já aconteceu'),
        STEPS([
          'Não use mais nada por enquanto: nem álcool, nem outra dose de G.',
          'Fique perto de alguém de confiança e conte o que foi usado.',
          'Se alguém estiver muito sonolento, deite a pessoa de lado e não a deixe sozinha.',
          'Não tente “cortar o efeito” com banho frio, café ou outra substância.',
        ]),
        H('Por que essa mistura é arriscada'),
        P(
          'No GHB, a diferença entre a quantidade que dá o efeito esperado e a que causa intoxicação é pequena. O álcool reduz ainda mais essa margem e deixa o efeito imprevisível.',
        ),
        DET('Mais informações', [
          'O efeito do G pode demorar a aparecer. Repetir a dose antes da hora aumenta muito o risco.',
          'Calmantes (benzodiazepínicos) e opioides têm um risco parecido quando combinados com G.',
          'Anotar horário e quantidade ajuda a evitar repetições muito próximas.',
        ]),
        LK(['ghb', 'interacoes', 'ajuda']),
        USER_NOTE,
      ],
      sources: [SRC.fcGhb, SRC.fcInter, SRC.busardo],
    },
    'health-professional': {
      safetyLevel: 'attention',
      blocks: [
        S(
          'A coadministração de etanol e GHB/GBL produz depressão aditiva a sinérgica do SNC, com risco elevado de rebaixamento do nível de consciência, depressão respiratória, broncoaspiração e óbito. O etanol estreita ainda mais a janela terapêutica do GHB.',
        ),
        H('Mecanismo e farmacocinética'),
        L([
          'GHB: agonista de receptores GABA-B e de receptor específico de GHB. GBL e 1,4-butanodiol são convertidos rapidamente em GHB.',
          'Etanol: modulação positiva de receptores GABA-A e antagonismo NMDA.',
          'Cinética não linear (eliminação saturável), início em 15–30 min e meia-vida curta, de 30 a 60 min.',
        ]),
        H('Pontos de avaliação clínica'),
        L([
          'Nível de consciência (Glasgow) e proteção de via aérea.',
          'Frequência respiratória, SpO₂ e capnografia quando disponível.',
          'Bradicardia, hipotermia, vômitos e mioclonias.',
          'Glicemia capilar e investigação de coingestões (benzodiazepínicos, opioides, cetamina).',
          'Despertar abrupto com agitação após coma profundo é característico.',
        ]),
        WARN(
          'Manejo',
          'Não há antídoto específico. O tratamento é de suporte: via aérea, ventilação, monitorização e posição lateral de segurança na ausência de via aérea definitiva. Naloxona pode ser considerada se houver suspeita de coingestão de opioides.',
        ),
        H('Encaminhamento'),
        L([
          'Rebaixamento de consciência ou depressão respiratória: SAMU 192 ou sala de emergência.',
          'Orientação toxicológica: CEATOX 0800 722 6001.',
          'Após estabilização: abordagem de redução de danos, rastreio de dependência de GHB e vinculação a CAPS AD e ao serviço de PrEP/PEP.',
        ]),
        DET('Detalhes adicionais', [
          'Uso em intervalos curtos (a cada 1–3 h, inclusive noturno) sugere dependência. A abstinência pode evoluir para delirium e exige manejo hospitalar.',
          'Registre a abordagem sem julgamento: o estigma reduz a revelação de uso e a adesão ao seguimento.',
        ]),
        PRO_NOTE,
      ],
      sources: [SRC.busardo, SRC.euda, SRC.ceatox, SRC.fcGhb],
    },
  },
  overdose: {
    user: {
      safetyLevel: 'attention',
      blocks: [
        S(
          'Overdose, ou intoxicação grave, acontece quando o corpo não consegue lidar com a quantidade ou com a mistura de substâncias. Reconhecer os sinais cedo e pedir ajuda rápido faz diferença.',
        ),
        URG('ligue 192 imediatamente se a pessoa', [
          'não acorda ou não responde a chamados e toques',
          'respira muito devagar, ronca de forma estranha ou para de respirar',
          'tem convulsão',
          'está com lábios, unhas ou pele azulados ou acinzentados',
          'sente dor forte no peito ou está muito quente e confusa',
        ]),
        H('Enquanto a ajuda chega'),
        STEPS([
          'Fique com a pessoa e não a deixe sozinha.',
          'Se ela respira mas está sonolenta, deite-a de lado.',
          'Não dê comida, bebida, café ou outra substância.',
          'Conte à equipe de saúde o que foi usado, se souber. Isso ajuda no atendimento.',
        ]),
        H('Sinais conforme o tipo de substância'),
        L([
          'Depressoras (GHB, álcool, calmantes): sono profundo, respiração lenta, vômito com a pessoa desacordada.',
          'Estimulantes (metanfetamina, cocaína, mefedrona): coração muito acelerado, dor no peito, calor extremo, agitação intensa, confusão.',
        ]),
        LK(['ajuda', 'interacoes']),
        USER_NOTE,
      ],
      sources: [SRC.fcAjuda, SRC.fcInter, SRC.euda],
    },
    'health-professional': {
      safetyLevel: 'attention',
      blocks: [
        S(
          'A intoxicação aguda em contexto de chemsex costuma envolver policonsumo. O quadro depende da classe predominante (depressores do SNC ou simpatomiméticos) e pode ser misto ou flutuante.',
        ),
        H('Síndromes a reconhecer'),
        L([
          'Depressora (GHB/GBL, etanol, benzodiazepínicos, opioides): rebaixamento de consciência, bradipneia, hipoxemia, bradicardia, hipotermia e risco de broncoaspiração.',
          'Simpatomimética (metanfetamina, catinonas sintéticas, cocaína): taquicardia, hipertensão, hipertermia, agitação, dor torácica e convulsões.',
          'Com MDMA, considerar síndrome serotoninérgica e hiponatremia.',
        ]),
        H('Avaliação inicial'),
        STEPS([
          'ABCDE, Glasgow, SpO₂, temperatura central e glicemia capilar.',
          'ECG de 12 derivações em dor torácica, taquiarritmia ou uso de estimulantes.',
          'Eletrólitos, CK, função renal e gasometria conforme gravidade.',
          'Anamnese de coingestões e horário do último uso, se possível com acompanhante.',
        ]),
        WARN(
          'Atenção',
          'Hipertermia com agitação grave é emergência: priorize resfriamento ativo e controle da agitação conforme protocolo institucional.',
        ),
        H('Encaminhamento'),
        L([
          'Instabilidade clínica: SAMU 192 ou sala de emergência.',
          'Orientação toxicológica: CEATOX 0800 722 6001.',
          'Após a alta: redução de danos, PrEP/PEP quando indicado e vinculação a CAPS AD.',
        ]),
        PRO_NOTE,
      ],
      sources: [SRC.euda, SRC.ceatox, SRC.busardo],
    },
  },
  ist: {
    user: {
      safetyLevel: 'normal',
      blocks: [
        S(
          'Prevenção combinada é usar mais de uma estratégia ao mesmo tempo, escolhendo o que faz sentido para você. Todas estão disponíveis gratuitamente no SUS.',
        ),
        H('Estratégias disponíveis'),
        L([
          'Camisinha (externa ou interna) e gel lubrificante: protegem contra HIV e várias outras ISTs.',
          'PrEP: medicamento tomado antes da exposição, que reduz muito o risco de HIV.',
          'PEP: tratamento de emergência que deve começar em até 72 horas após uma exposição de risco. Quanto antes, melhor.',
          'Testagem regular para HIV, sífilis e hepatites, e vacinas contra hepatite B e HPV.',
          'Pessoas vivendo com HIV em tratamento e com carga viral indetectável não transmitem o HIV pelo sexo.',
        ]),
        WARN(
          'Exposição recente',
          'Se houve uma exposição de risco nas últimas 72 horas, procure uma UPA, pronto-socorro ou serviço de referência para avaliar a PEP.',
        ),
        P(
          'Em sessões longas, o efeito das substâncias pode dificultar o uso de camisinha e lubrificante. Deixar esses itens à mão antes e combinar limites com as parcerias ajuda.',
        ),
        LK(['prevencao', 'ajuda']),
        USER_NOTE,
      ],
      sources: [SRC.msPrep, SRC.msPep, SRC.fcPrev],
    },
    'health-professional': {
      safetyLevel: 'normal',
      blocks: [
        S(
          'Pessoas que praticam chemsex apresentam maior incidência de HIV, sífilis, gonorreia, clamídia e hepatite C. Recomenda-se prevenção combinada integrada à redução de danos.',
        ),
        H('Pontos para a consulta'),
        L([
          'Avaliar elegibilidade para PrEP e oferecer início no mesmo dia quando possível.',
          'Exposição nas últimas 72 h: indicar PEP com testagem basal, conforme PCDT vigente.',
          'Rastreio periódico de HIV, sífilis e hepatites; clamídia e gonorreia por sítio anatômico (oral, anal, genital).',
          'Verificar vacinação para hepatite A, hepatite B e HPV.',
          'Interações: antirretrovirais com potencializadores (ritonavir, cobicistate) aumentam a exposição a GHB, MDMA e metanfetamina.',
        ]),
        H('Encaminhamento'),
        L([
          'SAE/CTA: PrEP, PEP, testagem e tratamento de ISTs.',
          'CAPS AD: padrão de uso problemático ou desejo de reduzir o uso.',
        ]),
        PRO_NOTE,
      ],
      sources: [SRC.msPrep, SRC.msPep, SRC.euda],
    },
  },
  acolhimento: {
    user: {
      safetyLevel: 'normal',
      blocks: [
        S(
          'Ouvir sem julgar é o passo mais importante. Pessoas que se sentem acolhidas têm mais chance de cuidar da própria saúde e de procurar ajuda quando precisam.',
        ),
        H('Como conversar'),
        STEPS([
          'Agradeça a confiança e mantenha em sigilo o que foi contado.',
          'Pergunte como a pessoa está antes de dar conselhos.',
          'Evite rótulos e sermões. Frases como “isso é errado” costumam encerrar a conversa.',
          'Pergunte se ela gostaria de mudar algo e o quê.',
          'Ofereça informação e companhia para buscar um serviço, se ela quiser.',
        ]),
        WARN(
          'Quando buscar ajuda profissional',
          'Perda de controle, uso por vários dias seguidos, sintomas de abstinência, ideias de se machucar ou situações de violência pedem contato com um serviço de saúde. Em sofrimento emocional intenso, o CVV atende pelo 188.',
        ),
        LK(['ajuda', 'reducao']),
        USER_NOTE,
      ],
      sources: [SRC.fcAjuda, SRC.euda],
    },
    'health-professional': {
      safetyLevel: 'normal',
      blocks: [
        S(
          'O acolhimento em chemsex deve ser sigiloso, livre de julgamento e orientado por redução de danos. A revelação de uso costuma ser parcial na primeira consulta; o vínculo aumenta a adesão.',
        ),
        H('Avaliação de risco estruturada'),
        L([
          'Padrão de uso: substâncias, vias (incluindo injetável), frequência, duração das sessões e policonsumo.',
          'GHB/GBL: doses em intervalos, episódios de perda de consciência, uso diurno.',
          'Saúde sexual: práticas, parcerias, uso de PrEP/PEP e histórico de ISTs.',
          'Saúde mental: ansiedade, depressão, sintomas psicóticos, ideação suicida.',
          'Contexto: consentimento, violência, rede de apoio, trabalho e relações.',
        ]),
        H('Encaminhamento na rede'),
        L([
          'Atenção Primária: seguimento longitudinal e vacinação.',
          'SAE/CTA: PrEP, PEP, testagem e tratamento de ISTs.',
          'CAPS AD: uso problemático e projeto terapêutico singular.',
          'Urgência (UPA ou SAMU 192): intoxicação, abstinência grave de GHB, risco suicida.',
        ]),
        WARN(
          'Atenção',
          'A abstinência de GHB pode evoluir rapidamente para delirium e convulsões. Evite orientar interrupção abrupta sem suporte médico.',
        ),
        PRO_NOTE,
      ],
      sources: [SRC.euda, SRC.busardo, SRC.fcAjuda],
    },
  },
  combinacoes: {
    user: {
      safetyLevel: 'attention',
      blocks: [
        S(
          'As combinações mais arriscadas costumam juntar duas substâncias que diminuem a respiração, ou estimulantes entre si. Misturar também torna os efeitos menos previsíveis.',
        ),
        H('Combinações de maior risco'),
        L([
          'GHB/GBL com álcool: risco alto de apagar e de parar de respirar.',
          'GHB/GBL com calmantes (benzodiazepínicos) ou opioides: o mesmo tipo de risco, somado.',
          'Estimulantes entre si (metanfetamina, cocaína, mefedrona): sobrecarga do coração e superaquecimento do corpo.',
          'Poppers com remédios para ereção (sildenafila, tadalafila): queda forte da pressão, desmaio e risco para o coração.',
        ]),
        P(
          'Alguns remédios para HIV podem aumentar o efeito de substâncias. Vale conversar com a equipe que acompanha seu tratamento.',
        ),
        WARN(
          'Redução de danos',
          'Evitar misturas é uma das formas mais eficazes de reduzir riscos. Ter alguém de confiança por perto também ajuda.',
        ),
        LK(['interacoes', 'reducao']),
        USER_NOTE,
      ],
      sources: [SRC.fcInter, SRC.euda],
    },
    'health-professional': {
      safetyLevel: 'attention',
      blocks: [
        S(
          'As interações de maior risco em chemsex envolvem depressores do SNC associados (sinergismo respiratório), simpatomiméticos combinados e nitritos com inibidores da PDE-5.',
        ),
        H('Principais interações'),
        L([
          'GHB/GBL + etanol, benzodiazepínicos ou opioides: depressão respiratória e coma.',
          'Metanfetamina ou catinonas + cocaína: toxicidade cardiovascular e hipertermia.',
          'Nitritos de alquila (poppers) + inibidores da PDE-5: hipotensão grave.',
          'MDMA + ISRS, IMAO ou tramadol: síndrome serotoninérgica.',
          'Inibidores de CYP3A4 (ritonavir, cobicistate) + GHB, MDMA, metanfetamina ou cetamina: aumento de exposição.',
        ]),
        H('Na prática clínica'),
        STEPS([
          'Revisar a lista completa de medicamentos, incluindo TARV e PrEP.',
          'Orientar redução de danos específica para cada combinação relatada.',
          'Registrar o padrão de uso para acompanhar a evolução.',
        ]),
        PRO_NOTE,
      ],
      sources: [SRC.euda, SRC.busardo, SRC.fcInter],
    },
  },
  reducao: {
    user: {
      safetyLevel: 'normal',
      blocks: [
        S(
          'Reduzir riscos é planejar antes, cuidar durante e se observar depois. Não existe uso sem risco, mas algumas escolhas diminuem bastante a chance de algo dar errado.',
        ),
        H('Antes'),
        L([
          'Combine com alguém de confiança quem vai ficar atento e o que fazer se alguém passar mal.',
          'Deixe camisinha, gel lubrificante, água e algo para comer por perto.',
          'Se você usa PrEP ou outro medicamento, mantenha o horário das doses.',
        ]),
        H('Durante'),
        STEPS([
          'Evite misturar substâncias, principalmente G com álcool ou calmantes.',
          'Anote horário e quantidade de cada dose para não repetir cedo demais.',
          'Beba água aos poucos e faça pausas para descansar e se alimentar.',
          'Use seus próprios materiais (canudos, seringas) e não compartilhe.',
        ]),
        H('Depois'),
        P(
          'Dormir, comer e se hidratar ajudam na recuperação. Se houve exposição sexual de risco, a PEP pode ser iniciada em até 72 horas.',
        ),
        LK(['reducao', 'prevencao', 'ajuda']),
        USER_NOTE,
      ],
      sources: [SRC.fcReducao, SRC.fcInter, SRC.euda],
    },
    'health-professional': {
      safetyLevel: 'normal',
      blocks: [
        S(
          'A orientação de redução de danos para sessões de chemsex deve ser pragmática, individualizada e pactuada com a pessoa, priorizando os riscos de maior gravidade relatados.',
        ),
        H('Eixos de orientação'),
        L([
          'Depressores: evitar associação de GHB/GBL com etanol, benzodiazepínicos e opioides; registro de horário e dose; intervalos mínimos entre doses.',
          'Estimulantes: hidratação sem excesso, pausas, sinais de hipertermia e de toxicidade cardiovascular.',
          'Uso injetável: material estéril individual, técnica segura e oferta de testagem para HIV e hepatites.',
          'Saúde sexual: PrEP, PEP em até 72 h, preservativos e lubrificante acessíveis.',
          'Plano de segurança: pessoa de referência na sessão e acionamento do SAMU 192 diante de sinais graves.',
        ]),
        WARN(
          'Atenção',
          'Interações com antirretrovirais potencializados (ritonavir, cobicistate) e com psicofármacos devem ser revisadas em toda consulta.',
        ),
        PRO_NOTE,
      ],
      sources: [SRC.euda, SRC.fcReducao, SRC.busardo],
    },
  },
  encaminhamento: {
    user: {
      safetyLevel: 'attention',
      blocks: [
        S('Alguns sinais mostram que a pessoa precisa de atendimento médico agora, e não depois.'),
        URG('ligue 192 (SAMU) se a pessoa', [
          'não acorda ou não responde',
          'respira muito devagar ou com pausas',
          'tem convulsão',
          'está com lábios ou pele azulados',
          'sente dor forte no peito, está muito quente ou muito confusa',
        ]),
        H('Procure um serviço de saúde em breve se'),
        L([
          'houve exposição sexual de risco nas últimas 72 horas (avaliação para PEP);',
          'você sente que perdeu o controle do uso ou tem sintomas quando para;',
          'há sofrimento emocional intenso. O CVV atende pelo 188, 24 horas.',
        ]),
        LK(['ajuda']),
        USER_NOTE,
      ],
      sources: [SRC.fcAjuda, SRC.ceatox],
    },
    'health-professional': {
      safetyLevel: 'attention',
      blocks: [
        S(
          'Indicam encaminhamento imediato os sinais de instabilidade clínica, intoxicação grave, abstinência complicada e risco à vida.',
        ),
        H('Critérios de encaminhamento imediato'),
        L([
          'Rebaixamento do nível de consciência, depressão respiratória ou hipoxemia.',
          'Convulsões, dor torácica, arritmias ou hipertermia.',
          'Agitação grave, sintomas psicóticos agudos ou risco de auto ou heteroagressão.',
          'Abstinência de GHB/GBL com tremor, agitação, insônia intensa ou alterações sensoperceptivas.',
          'Ideação suicida com plano ou intenção.',
        ]),
        H('Fluxo sugerido'),
        STEPS([
          'Acionar SAMU 192 ou transferir para sala de emergência.',
          'Contatar o CEATOX (0800 722 6001) para apoio toxicológico.',
          'Após estabilização, articular seguimento com CAPS AD e SAE/CTA.',
        ]),
        PRO_NOTE,
      ],
      sources: [SRC.euda, SRC.ceatox, SRC.busardo],
    },
  },
  geral: {
    user: {
      safetyLevel: 'normal',
      blocks: [
        S(
          'Posso ajudar com informações sobre substâncias, interações, redução de danos, prevenção de ISTs e onde buscar atendimento.',
        ),
        P(
          'Nesta demonstração, as respostas são simuladas e cobrem alguns temas principais. Você pode perguntar, por exemplo:',
        ),
        L([
          'Misturar álcool com GHB é perigoso?',
          'Como reconhecer sinais de uma overdose?',
          'Como funciona a prevenção combinada?',
          'Como reduzir riscos em uma sessão?',
        ]),
        LK(['substancias', 'reducao']),
      ],
      sources: [],
    },
    'health-professional': {
      safetyLevel: 'normal',
      blocks: [
        S(
          'Posso apoiar com sínteses sobre farmacologia, interações, avaliação de risco, prevenção combinada e encaminhamento na rede de saúde.',
        ),
        P('Nesta demonstração, as respostas são simuladas. Alguns temas disponíveis:'),
        L([
          'Intoxicação por GHB/GBL e coingestão com etanol',
          'Avaliação de risco em pessoas que relatam policonsumo',
          'Indicações de PrEP e PEP',
          'Sinais que indicam encaminhamento imediato',
        ]),
        PRO_NOTE,
      ],
      sources: [],
    },
  },
};

/** Bloco inserido no topo quando a triagem local detecta possível urgência. */
export const URGENT_PREFIX_BLOCKS: Record<'medical' | 'emotional', ContentBlock> = {
  medical: URG(
    'se isso está acontecendo agora, ligue 192',
    [],
    'Não espere a resposta completa. Acione o SAMU, fique com a pessoa e, se ela respira, deite-a de lado.',
  ),
  emotional: URG(
    'você não precisa passar por isso sozinho',
    [],
    'Se você corre risco agora, ligue 192 (SAMU). Para conversar com alguém a qualquer hora, o CVV atende gratuitamente pelo 188.',
  ),
};

/** Palavras-chave que forçam um erro simulado, para demonstrar o estado de erro. */
export const MOCK_ERROR_TRIGGER = /\[?simular erro\]?/i;
