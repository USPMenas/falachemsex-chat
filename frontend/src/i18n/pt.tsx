import type { ChatErrorKind, ChatService } from '../types/api';
import type { UserProfile } from '../types/chat';
import type { EmergencyContact } from '../data/emergencyContacts';
import { pipelinePt } from './pipeline.pt';

/**
 * Textos da interface em português do Brasil: a referência. Os outros idiomas (en.tsx) têm o
 * tipo `Messages`, então o TypeScript acusa qualquer texto faltando.
 *
 * As respostas simuladas (modo mock, só para demonstração) ficam só em português.
 */
export const pt = {
  /** Para datas (Intl) e o atributo lang do <html>. */
  locale: 'pt-BR',

  language: {
    menuLabel: 'Idioma',
    trigger: (name: string) => `Idioma: ${name}. Trocar idioma`,
    note: 'Os botões, os avisos e as respostas do chat seguem o idioma escolhido.',
  },

  header: {
    openConversations: 'Abrir conversas',
    badge: 'Conteúdo educativo',
    urgent: 'Preciso de ajuda urgente',
    urgentShort: 'Urgente',
    help: 'Como usar o FalaChemsex Chat',
    helpTitle: 'Como usar',
    lightTheme: 'Ativar tema claro',
    darkTheme: 'Ativar tema escuro',
  },

  accessibility: {
    trigger: 'Acessibilidade: tamanho do texto, tema e contraste',
    panel: 'Opções de acessibilidade',
    fontSize: 'Tamanho do texto',
    smaller: 'Diminuir texto',
    larger: 'Aumentar texto',
    theme: 'Tema',
    themes: { system: 'Sistema', light: 'Claro', dark: 'Escuro' },
    highContrast: 'Alto contraste',
    reset: 'Restaurar padrão',
  },

  sidebar: {
    label: 'Conversas e navegação',
    closeDrawer: 'Fechar menu de conversas',
    newConversation: 'Nova conversa',
    conversations: 'Conversas',
    empty: 'Nenhuma conversa salva ainda. Suas perguntas aparecerão aqui.',
    site: 'Ir para o site FalaChemsex',
    privacy: 'Privacidade e anonimato',
    disclaimer: 'Nota de esclarecimento',
    deleteAll: 'Apagar todas as conversas',
    persistent: 'Suas conversas ficam somente neste navegador.',
    notPersistent: 'Este navegador não permite salvar: as conversas somem ao recarregar a página.',
    confirmDelete: {
      title: 'Excluir esta conversa?',
      description: (title: string) =>
        `A conversa “${title}” será removida deste navegador. Essa ação não pode ser desfeita.`,
      confirm: 'Excluir',
    },
    confirmDeleteAll: {
      title: 'Apagar todas as conversas?',
      description:
        'Todo o histórico salvo neste navegador será removido. Essa ação não pode ser desfeita.',
      confirm: 'Apagar tudo',
    },
  },

  conversation: {
    renameLabel: 'Novo nome da conversa',
    current: '(conversa atual)',
    options: (title: string) => `Opções da conversa ${title}`,
    actions: (title: string) => `Ações da conversa ${title}`,
    rename: 'Renomear',
    delete: 'Excluir',
  },

  shell: {
    skipLink: 'Pular para o campo de mensagem',
    drawer: 'Conversas',
  },

  chat: {
    emptyTitle: 'Como podemos ajudar?',
    emptyLead:
      'Converse de forma anônima sobre substâncias, interações, redução de danos, prevenção e cuidados relacionados ao chemsex.',
    devBanner: (folder: string) =>
      `Modo de desenvolvimento: respostas geradas pela OpenAI a partir da pasta ${folder}. Não use dados pessoais reais.`,
    messagesLabel: 'Mensagens da conversa',
    you: 'Você: ',
    typing: 'Consultando a base de conhecimento…',
  },

  composer: {
    form: 'Enviar pergunta',
    input: 'Sua mensagem',
    placeholder: 'Pergunte sobre substâncias, interações, prevenção ou redução de danos…',
    clear: 'Limpar texto',
    stop: 'Parar',
    stopLabel: 'Interromper resposta',
    send: 'Enviar mensagem',
    overLimit: (max: number) =>
      `Sua mensagem passou do limite de ${max} caracteres. Encurte o texto para enviar.`,
    nearLimit: (max: number) => `Você está perto do limite de ${max} caracteres.`,
    disclaimer:
      'O FalaChemsex Chat pode cometer erros. Em situações de risco, procure atendimento profissional.',
    hintSend: 'envia',
    hintNewLine: 'nova linha',
  },

  profile: {
    question: 'Como você gostaria de conversar?',
    options: {
      user: {
        label: 'Público geral',
        description: 'Explicações claras, diretas e sem termos complicados.',
      },
      'health-professional': {
        label: 'Profissional da saúde',
        description: 'Linguagem técnica, síntese clínica e referências.',
      },
    } satisfies Record<UserProfile, { label: string; description: string }>,
  },

  privacyNotice: {
    label: 'Aviso de privacidade',
    text: 'Você não precisa se identificar. Suas conversas ficam salvas apenas neste navegador e podem ser apagadas quando quiser.',
    learnMore: 'Saiba mais',
    ok: 'Entendi',
  },

  answer: {
    label: 'Resposta do FalaChemsex Chat',
    profileChip: (profile: string) => `Linguagem: ${profile}`,
    urgentTitle: 'se alguém corre risco agora, ligue 192',
    urgentText: 'Não espere a resposta completa. Acione o SAMU e fique com a pessoa.',
    errorTitle: 'Não foi possível responder agora',
    errorFallback: 'Tente novamente em instantes.',
    errorRisk: 'Em situações de risco, procure atendimento profissional ou ligue 192.',
    retry: 'Tentar novamente',
    stopped: 'Resposta interrompida. Você pode perguntar novamente quando quiser.',
    educational: 'Informação educativa',
    reviewed: (date: string) => `Última revisão do conteúdo: ${date}`,
    noSources: 'Sem fontes vinculadas a esta resposta',
    showSources: (n: number) => `Ver fontes (${n})`,
    hideSources: 'Ocultar fontes',
    showSteps: 'Ver etapas',
    hideSteps: 'Ocultar etapas',
    copy: 'Copiar resposta',
    copied: 'Copiado',
    feedbackQuestion: 'Esta resposta foi útil?',
    feedbackThanks: 'Obrigado pelo retorno',
    yes: 'Sim',
    yesLabel: 'Sim, foi útil',
    no: 'Não',
    noLabel: 'Não foi útil',
  },

  sources: {
    title: 'Fontes consultadas',
    illustrative: 'Referências ilustrativas (demonstração)',
    showExcerpt: 'Ver trecho',
    hideExcerpt: 'Ocultar trecho',
    excerpt: (title: string) => `Trecho: ${title}`,
    // O material do FalaChemsex é escrito em português.
    languageNote: null as string | null,
  },

  alerts: {
    prefix: { info: 'Informação', attention: 'Atenção', urgent: 'Urgência' },
    // O alerta urgente já escreve "Urgência: " antes do título.
    markdownTitles: { info: 'Informação', attention: 'Atenção', urgent: 'procure ajuda agora' },
    call: 'Ligar para o SAMU · 192',
  },

  blocks: {
    summary: 'Resumo',
    clinicalSummary: 'Síntese clínica',
    step: (n: number) => `Passo ${n}: `,
    readMore: 'Leia mais no FalaChemsex',
  },

  emergency: {
    dialogTitle: 'Precisa de ajuda agora?',
    calloutTitle: 'Se alguém corre risco agora, ligue 192',
    mainMessage:
      'Se alguém estiver inconsciente, com dificuldade para respirar, convulsão, dor no peito, coloração azulada ou outro sinal grave, acione imediatamente o SAMU pelo 192.',
    disclaimer:
      'O FalaChemsex Chat é um serviço educativo. Ele não é um serviço de emergência, não acompanha conversas em tempo real e não conhece o estado de saúde de ninguém.',
    calloutFine:
      'Este chat é educativo: ele não acompanha a situação em tempo real e não substitui o atendimento do SAMU.',
    listLabel: 'Contatos de emergência',
    call: (name: string, description: string, number: string) =>
      `${name}, ${description}: ligar para ${number}`,
    // Os números são do Brasil; os nomes dos serviços ficam no original.
    contacts: {
      samu: { name: 'SAMU', description: 'Urgência médica' },
      bombeiros: { name: 'Bombeiros / Resgate', description: 'Acidentes e resgate' },
      ceatox: { name: 'Disque Intoxicação / CEATOX', description: 'Orientação sobre intoxicações' },
      cvv: { name: 'CVV', description: 'Apoio emocional, 24 horas' },
    } satisfies Record<EmergencyContact['id'], { name: string; description: string }>,
  },

  help: {
    title: 'Como usar o FalaChemsex Chat',
    intro:
      'Este chatbot oferece informação educativa sobre chemsex, substâncias, interações, redução de danos e prevenção. Ele não substitui avaliação ou atendimento profissional e não é um serviço de emergência.',
    chooseTitle: 'Escolha como quer conversar.',
    chooseAfter: (
      <>
        O perfil vale para a conversa inteira. Para trocar, comece uma{' '}
        <strong>Nova conversa</strong>.
      </>
    ),
    ask: (
      <>
        <strong>Escreva sua pergunta</strong> no campo da parte de baixo e pressione Enter (Shift +
        Enter quebra a linha). Você não precisa se identificar.
      </>
    ),
    read: (
      <>
        <strong>Leia a resposta.</strong> Em cada resposta você pode ver as fontes consultadas,
        copiar o texto e dizer se ela foi útil. Use <strong>Parar</strong> para interromper uma
        resposta em andamento.
      </>
    ),
    history: (
      <>
        <strong>Volte às suas conversas</strong> pela barra lateral (no celular, pelo menu ☰). Lá
        você também pode renomear ou excluir conversas.
      </>
    ),
    adjust: (
      <>
        <strong>Ajuste a leitura</strong> no botão Aa: tamanho do texto, tema claro ou escuro e alto
        contraste. O idioma (botão ao lado, com a sigla PT) muda os textos e as respostas.
      </>
    ),
    danger: (
      <>
        Em uma situação de risco, use o botão <strong>Preciso de ajuda urgente</strong> ou ligue 192
        (SAMU).
      </>
    ),
    privacy: 'Privacidade',
    emergency: 'Contatos de urgência',
    ok: 'Entendi',
  },

  disclaimer: {
    title: 'Nota de esclarecimento',
    paragraphs: [
      'Esta plataforma tem caráter exclusivamente educativo e informativo, fundamentado em evidências científicas e nas políticas públicas de saúde vigentes. Seu objetivo é apoiar ações de redução de danos, prevenção e educação permanente em saúde, especialmente no contexto do chemsex — uso sexualizado de substâncias.',
      'O conteúdo aqui apresentado destina-se a profissionais e estudantes da saúde, assim como a usuários interessados em práticas mais seguras, e não deve ser interpretado como incentivo ao uso de substâncias.',
      'As informações fornecidas não substituem a avaliação clínica individualizada nem as orientações de profissionais de saúde.',
      'O material apresentado não tem a intenção de esgotar todas as substâncias existentes, nem todas as possíveis combinações, sintomas ou respostas fisiológicas. São abordadas as substâncias mais comuns e os principais efeitos, com foco na orientação em saúde e no fortalecimento da prática profissional.',
      'As informações poderão ser atualizadas periodicamente, conforme novas evidências científicas se tornem disponíveis.',
    ],
    emergency: (
      <>
        Em caso de emergência, procure imediatamente um serviço de saúde de pronto atendimento,
        ligue SAMU <a href="tel:192">192</a> ou Resgate <a href="tel:193">193</a>.
      </>
    ),
    support: (
      <>
        Para suporte emocional, entre em contato com o Centro de Valorização da Vida (CVV) pelo
        telefone <a href="tel:188">188</a>.
      </>
    ),
    legal: {
      title: 'Base legal.',
      text: 'As ações de redução de danos no Brasil são reguladas pela Portaria nº 1.028, de 1º de julho de 2005, do Ministério da Saúde. Ela define a redução de danos e prevê informação, educação e aconselhamento, assistência social e à saúde e a oferta de insumos de proteção, sempre preservando a identidade e a liberdade de decisão de quem usa substâncias.',
      link: 'Ler a Portaria nº 1.028/2005',
    },
    ok: 'Li e entendi',
  },

  privacy: {
    title: 'Privacidade e anonimato',
    noAccount: 'Não é necessário criar conta.',
    noData: 'Não pedimos nome, e-mail ou qualquer dado de identificação.',
    persistent: 'O histórico fica salvo somente neste navegador, neste dispositivo.',
    notPersistent:
      'Este navegador não permite salvar dados: o histórico será perdido ao fechar ou recarregar a página.',
    delete: 'Você pode excluir uma conversa ou todas elas a qualquer momento.',
    clearing:
      'Limpar os dados do navegador, trocar de dispositivo ou usar uma janela anônima remove o histórico.',
    sending: {
      mock: 'Nesta versão de demonstração, nenhuma pergunta é enviada a um servidor. As respostas são simuladas no próprio navegador.',
      api: 'Suas perguntas, o perfil e o idioma escolhidos e um trecho recente da conversa são enviados ao servidor do FalaChemsex Chat e, a partir dele, ao provedor de modelos de linguagem (OpenAI) para gerar a resposta.',
      direct:
        'Modo de desenvolvimento local: suas perguntas, o perfil escolhido e um trecho recente da conversa são enviados diretamente à API da OpenAI para gerar a resposta.',
    } satisfies Record<ChatService['mode'], string>,
    retention: {
      mock: 'Quando o chat for integrado ao sistema de respostas (RAG), as perguntas passarão a ser enviadas à API para processamento. Esta página vai informar com transparência quais dados são enviados, por quanto tempo são mantidos e com qual finalidade.',
      api: 'O servidor não guarda as conversas. Ele registra apenas dados técnicos de funcionamento (tempo de resposta, nível de segurança, idioma, trechos do material consultados), sem o texto das mensagens, sem o identificador da conversa e sem endereço IP. O pedido ao provedor de modelos é feito com a opção de não armazenar a conversa; o provedor segue a sua própria política de uso. Os registros técnicos existem só para a demonstração do projeto e serão apagados depois dela.',
      direct:
        'Este modo é apenas para testes da equipe. Os dados seguem a política de uso da API da OpenAI. Não use informações pessoais reais.',
    } satisfies Record<ChatService['mode'], string>,
    ok: 'Entendi',
  },

  dialog: {
    close: 'Fechar',
    cancel: 'Cancelar',
  },

  common: {
    opensInNewTab: '(abre em nova aba)',
  },

  /** Mensagens exibidas à pessoa. Nunca expõem detalhes internos (status, stack, corpo da resposta). */
  errors: {
    aborted: 'Resposta interrompida.',
    timeout: 'A resposta demorou mais do que o esperado. Tente novamente em instantes.',
    network: 'Não foi possível conectar. Verifique sua conexão e tente novamente.',
    client: 'Não foi possível processar esta pergunta. Tente reformular e enviar novamente.',
    'rate-limit': 'Muitas perguntas em pouco tempo. Aguarde um instante e tente novamente.',
    server: 'O serviço está indisponível no momento. Tente novamente em instantes.',
    'invalid-response': 'Recebemos uma resposta inesperada. Tente novamente em instantes.',
    config:
      'O serviço de respostas não está configurado corretamente (confira a chave ou o endereço configurado).',
  } satisfies Record<ChatErrorKind, string>,

  /** Painel "Ver etapas" e modo apresentação. */
  pipeline: pipelinePt,

  /** Anúncios para leitores de tela e avisos rápidos (toasts). */
  status: {
    generating: 'Gerando resposta…',
    ready: 'Resposta pronta.',
    readyUrgent: 'Resposta pronta. Contém orientação de urgência.',
    failed: 'Não foi possível gerar a resposta.',
    stopped: 'Resposta interrompida.',
    urgent: 'Possível situação de urgência. Se alguém corre risco agora, ligue 192 para o SAMU.',
    copied: 'Resposta copiada.',
    deleted: 'Conversa excluída.',
    deletedAll: 'Todas as conversas foram apagadas deste navegador.',
    storageQuota:
      'Não há espaço para salvar o histórico neste navegador. Apague conversas antigas.',
    storageFailed: 'Não foi possível salvar o histórico neste navegador.',
    languageChanged: 'Idioma alterado para português.',
  },
};

export type Messages = typeof pt;
