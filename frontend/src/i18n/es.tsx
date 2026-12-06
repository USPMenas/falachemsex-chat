import type { Messages } from './pt';
import { pipelineEs } from './pipeline.es';

/**
 * Textos de la interfaz en español, traducidos por el equipo de desarrollo a partir de pt.tsx. El
 * equipo clínico revisó solo los textos en portugués (docs/HANDOVER.md, "Open clinical reviews").
 *
 * El servicio funciona en Brasil: los números de teléfono y los nombres de los servicios
 * brasileños se mantienen, con una explicación corta de qué es cada uno.
 */
export const es: Messages = {
  locale: 'es',

  language: {
    menuLabel: 'Idioma',
    trigger: (name) => `Idioma: ${name}. Cambiar idioma`,
    note: 'Los botones, los avisos y las respuestas del chat siguen el idioma elegido.',
  },

  header: {
    openConversations: 'Abrir conversaciones',
    badge: 'Contenido educativo',
    urgent: 'Necesito ayuda urgente',
    urgentShort: 'Urgente',
    help: 'Cómo usar FalaChemsex Chat',
    helpTitle: 'Cómo usar',
    lightTheme: 'Activar tema claro',
    darkTheme: 'Activar tema oscuro',
  },

  accessibility: {
    trigger: 'Accesibilidad: tamaño del texto, tema y contraste',
    panel: 'Opciones de accesibilidad',
    fontSize: 'Tamaño del texto',
    smaller: 'Reducir texto',
    larger: 'Aumentar texto',
    theme: 'Tema',
    themes: { system: 'Sistema', light: 'Claro', dark: 'Oscuro' },
    highContrast: 'Alto contraste',
    reset: 'Restablecer',
  },

  sidebar: {
    label: 'Conversaciones y navegación',
    closeDrawer: 'Cerrar el menú de conversaciones',
    newConversation: 'Nueva conversación',
    conversations: 'Conversaciones',
    empty: 'Todavía no hay conversaciones guardadas. Tus preguntas aparecerán aquí.',
    site: 'Ir al sitio de FalaChemsex (en portugués)',
    privacy: 'Privacidad y anonimato',
    disclaimer: 'Nota aclaratoria',
    deleteAll: 'Borrar todas las conversaciones',
    persistent: 'Tus conversaciones quedan solo en este navegador.',
    notPersistent:
      'Este navegador no permite guardar: las conversaciones desaparecen al recargar la página.',
    confirmDelete: {
      title: '¿Eliminar esta conversación?',
      description: (title) =>
        `La conversación “${title}” se eliminará de este navegador. No se puede deshacer.`,
      confirm: 'Eliminar',
    },
    confirmDeleteAll: {
      title: '¿Borrar todas las conversaciones?',
      description:
        'Se eliminará todo el historial guardado en este navegador. No se puede deshacer.',
      confirm: 'Borrar todo',
    },
  },

  conversation: {
    renameLabel: 'Nuevo nombre de la conversación',
    current: '(conversación actual)',
    options: (title) => `Opciones de la conversación ${title}`,
    actions: (title) => `Acciones de la conversación ${title}`,
    rename: 'Cambiar nombre',
    delete: 'Eliminar',
  },

  shell: {
    skipLink: 'Saltar al campo de mensaje',
    drawer: 'Conversaciones',
  },

  chat: {
    emptyTitle: '¿Cómo podemos ayudarte?',
    emptyLead:
      'Encuentra información sobre chemsex, uso sexualizado de sustancias, efectos e interacciones de sustancias, reducción de daños, salud sexual, salud mental y prevención de infecciones de transmisión sexual.',
    emptyNote:
      'Este es un espacio de información y cuidado, sin juicios, que respeta la diversidad y tus decisiones. No necesitas dar tu nombre ni otros datos que permitan identificarte.',
    devBanner: (folder) =>
      `Modo de desarrollo: respuestas generadas por OpenAI a partir de la carpeta ${folder}. No uses datos personales reales.`,
    messagesLabel: 'Mensajes de la conversación',
    you: 'Tú: ',
    typing: 'Consultando la base de conocimiento…',
  },

  composer: {
    form: 'Enviar pregunta',
    input: 'Tu mensaje',
    placeholder: 'Pregunta sobre chemsex, sustancias, salud sexual o reducción de daños…',
    clear: 'Borrar texto',
    stop: 'Detener',
    stopLabel: 'Detener la respuesta',
    send: 'Enviar mensaje',
    overLimit: (max) =>
      `Tu mensaje superó el límite de ${max} caracteres. Acórtalo para poder enviarlo.`,
    nearLimit: (max) => `Estás cerca del límite de ${max} caracteres.`,
    disclaimer:
      'FalaChemsex Chat puede cometer errores. En situaciones de riesgo, busca atención profesional.',
    hintSend: 'envía',
    hintNewLine: 'nueva línea',
  },

  profile: {
    question: '¿Cómo te gustaría conversar?',
    options: {
      user: {
        label: 'Público general',
        description: 'Explicaciones claras, directas y sin términos complicados.',
      },
      'health-professional': {
        label: 'Profesional de la salud',
        description: 'Lenguaje técnico, síntesis clínica y referencias.',
      },
    },
  },

  privacyNotice: {
    label: 'Aviso de privacidad',
    text: 'No necesitas identificarte. Tus conversaciones se guardan solo en este navegador y puedes borrarlas cuando quieras.',
    learnMore: 'Saber más',
    ok: 'Entendido',
  },

  answer: {
    label: 'Respuesta de FalaChemsex Chat',
    profileChip: (profile) => `Lenguaje: ${profile}`,
    urgentTitle: 'si alguien está en riesgo ahora, llama al 192',
    urgentText:
      'No esperes la respuesta completa. Llama al SAMU (el servicio de ambulancias de emergencia) y quédate con la persona.',
    errorTitle: 'No se pudo responder ahora',
    errorFallback: 'Inténtalo de nuevo en unos instantes.',
    errorRisk:
      'En una urgencia, como dificultad para respirar, dolor en el pecho, convulsiones o pérdida de conciencia, llama al 192 (SAMU, el servicio de ambulancias de emergencia de Brasil).',
    retry: 'Intentar de nuevo',
    stopped: 'Respuesta detenida. Puedes volver a preguntar cuando quieras.',
    educational: 'Información educativa',
    reviewed: (date) => `Última revisión del contenido: ${date}`,
    noSources: 'Sin fuentes vinculadas a esta respuesta',
    showSources: (n) => `Ver fuentes (${n})`,
    hideSources: 'Ocultar fuentes',
    showSteps: 'Ver etapas',
    hideSteps: 'Ocultar etapas',
    copy: 'Copiar respuesta',
    copied: 'Copiado',
    feedbackQuestion: '¿Te fue útil esta respuesta?',
    feedbackThanks: 'Gracias por tu opinión',
    yes: 'Sí',
    yesLabel: 'Sí, fue útil',
    no: 'No',
    noLabel: 'No fue útil',
  },

  sources: {
    title: 'Fuentes consultadas',
    illustrative: 'Referencias ilustrativas (demostración)',
    showExcerpt: 'Ver fragmento',
    hideExcerpt: 'Ocultar fragmento',
    excerpt: (title) => `Fragmento: ${title}`,
    languageNote: 'El material de FalaChemsex está escrito en portugués.',
  },

  alerts: {
    prefix: { info: 'Información', attention: 'Atención', urgent: 'Urgencia' },
    markdownTitles: { info: 'Información', attention: 'Atención', urgent: 'busca ayuda ahora' },
    call: 'Llamar al SAMU (ambulancia) · 192',
  },

  blocks: {
    summary: 'Resumen',
    clinicalSummary: 'Síntesis clínica',
    step: (n) => `Paso ${n}: `,
    readMore: 'Lee más en FalaChemsex (en portugués)',
  },

  emergency: {
    dialogTitle: '¿Necesitas ayuda ahora?',
    dialogLead:
      'Llama de inmediato al SAMU (192, el servicio de ambulancias de emergencia) si tú u otra persona presentan:',
    dialogSigns: [
      'Pérdida de conciencia o dificultad para despertar;',
      'Respiración lenta, irregular o dificultad para respirar;',
      'Convulsiones;',
      'Dolor intenso en el pecho;',
      'Labios o piel de color azulado o grisáceo;',
      'Temperatura corporal muy alta, confusión o agitación intensa;',
      'Sospecha de intoxicación grave o sobredosis;',
      'Riesgo inmediato de suicidio o autolesión.',
    ],
    dialogDontWait:
      'No esperes a que los síntomas desaparezcan ni a recibir una respuesta del chat para buscar ayuda.',
    disclaimer:
      'FalaChemsex Chat ofrece información educativa, pero no brinda atención de emergencia, no monitorea tu estado de salud y no activa automáticamente los servicios de socorro.',
    calloutTitle: 'Atención: esta situación puede necesitar atención inmediata',
    calloutText:
      'Si hay pérdida de conciencia, dificultad para respirar, convulsiones, dolor en el pecho u otra señal grave, llama ahora al SAMU (192, el servicio de ambulancias de emergencia). No esperes la respuesta del chat para buscar atención.',
    calloutFine:
      'Informa a los profesionales de salud qué sustancias se usaron, cuándo y en qué circunstancias, si lo sabes. Tienes derecho a recibir cuidado sin juicios ni discriminación.',
    listLabel: 'Contactos de emergencia (Brasil)',
    groups: {
      emergency: 'Emergencias y seguridad inmediata',
      support: 'Orientación y apoyo especializado',
    },
    call: (name, description, number) => `${name}, ${description}: llamar al ${number}`,
    contacts: {
      samu: {
        name: 'SAMU',
        description:
          'Emergencias médicas, intoxicaciones graves y riesgo inmediato para la vida (ambulancia)',
      },
      policia: {
        name: 'Polícia Militar (Policía)',
        description: 'Amenazas, violencia en curso y peligro inmediato',
      },
      bombeiros: {
        name: 'Corpo de Bombeiros (Bomberos)',
        description: 'Accidentes y situaciones que requieren rescate',
      },
      ciatox: {
        name: 'Disque-Intoxicação — CIATox',
        description: 'Orientación especializada sobre intoxicaciones',
      },
      cvv: {
        name: 'CVV (Centro de Valorização da Vida)',
        description: 'Apoyo emocional gratuito, 24 horas',
      },
      direitosHumanos: {
        name: 'Disque Direitos Humanos',
        description: 'Información y denuncias de violaciones de derechos humanos',
      },
      mulher: {
        name: 'Central de Atendimento à Mulher',
        description: 'Orientación y apoyo a mujeres en situación de violencia',
      },
    },
  },

  help: {
    title: 'Cómo usar FalaChemsex Chat',
    intro:
      'Este chatbot ofrece información educativa sobre chemsex, sustancias, interacciones, reducción de daños y prevención. No reemplaza la evaluación ni la atención profesional y no es un servicio de emergencias.',
    chooseTitle: 'Elige cómo quieres conversar.',
    chooseAfter: (
      <>
        El perfil vale para toda la conversación. Para cambiarlo, empieza una{' '}
        <strong>Nueva conversación</strong>.
      </>
    ),
    ask: (
      <>
        <strong>Escribe tu pregunta</strong> en el campo de abajo y presiona Enter (Shift + Enter
        agrega una línea). No necesitas identificarte.
      </>
    ),
    read: (
      <>
        <strong>Lee la respuesta.</strong> En cada respuesta puedes ver las fuentes consultadas,
        copiar el texto y decir si te fue útil. Usa <strong>Detener</strong> para interrumpir una
        respuesta en curso.
      </>
    ),
    history: (
      <>
        <strong>Vuelve a tus conversaciones</strong> desde la barra lateral (en el celular, desde el
        menú ☰). Allí también puedes cambiarles el nombre o eliminarlas.
      </>
    ),
    adjust: (
      <>
        <strong>Ajusta la lectura</strong> con el botón Aa: tamaño del texto, tema claro u oscuro y
        alto contraste. El idioma (el botón de al lado, marcado ES) cambia los textos y las
        respuestas.
      </>
    ),
    danger: (
      <>
        En una situación de riesgo, usa el botón <strong>Necesito ayuda urgente</strong> o llama al
        192 (SAMU, el servicio de ambulancias de emergencia).
      </>
    ),
    privacy: 'Privacidad',
    emergency: 'Contactos de urgencia',
    ok: 'Entendido',
  },

  disclaimer: {
    title: 'Nota aclaratoria',
    paragraphs: [
      'Esta plataforma tiene un carácter exclusivamente educativo e informativo, fundamentado en evidencias científicas y en las políticas públicas de salud vigentes. Su objetivo es apoyar acciones de reducción de daños, prevención y educación permanente en salud, especialmente en el contexto del chemsex — uso sexualizado de sustancias.',
      'El contenido aquí presentado está destinado a profesionales y estudiantes de la salud, así como a usuarios interesados en prácticas más seguras, y no debe interpretarse como un incentivo al uso de sustancias.',
      'La información proporcionada no sustituye la evaluación clínica individualizada ni las orientaciones de profesionales de la salud.',
      'El material presentado no pretende abarcar todas las sustancias existentes, ni todas las posibles combinaciones, síntomas o respuestas fisiológicas. Se abordan las sustancias más comunes y sus principales efectos, con foco en la orientación en salud y en el fortalecimiento de la práctica profesional.',
      'La información podrá actualizarse periódicamente, a medida que surjan nuevas evidencias científicas.',
    ],
    emergency: (
      <>
        En caso de emergencia, acuda de inmediato a un servicio de salud de urgencias, o llame al
        SAMU (ambulancias) <a href="tel:192">192</a> o a Rescate de los bomberos{' '}
        <a href="tel:193">193</a>.
      </>
    ),
    support: (
      <>
        Para apoyo emocional, comuníquese con el Centro de Valorização da Vida (CVV) al{' '}
        <a href="tel:188">188</a>.
      </>
    ),
    legal: {
      title: 'Base legal.',
      text: 'Las acciones de reducción de daños en Brasil están reguladas por la Portaria nº 1.028, del 1 de julio de 2005, del Ministerio de Salud. Define la reducción de daños y prevé información, educación y orientación, asistencia social y de salud, y la entrega de insumos de protección, preservando siempre la identidad y la libertad de decisión de quien usa sustancias.',
      link: 'Leer la Portaria nº 1.028/2005 (en portugués)',
    },
    ok: 'Leído y entendido',
  },

  privacy: {
    title: 'Privacidad y anonimato',
    noAccount: 'No necesitas crear una cuenta.',
    noData: 'No pedimos nombre, correo ni ningún dato que te identifique.',
    persistent: 'El historial se guarda solo en este navegador, en este dispositivo.',
    notPersistent:
      'Este navegador no permite guardar datos: el historial se perderá al cerrar o recargar la página.',
    delete: 'Puedes eliminar una conversación o todas cuando quieras.',
    clearing:
      'Borrar los datos del navegador, cambiar de dispositivo o usar una ventana privada elimina el historial.',
    sending: {
      mock: 'En esta versión de demostración, ninguna pregunta se envía a un servidor. Las respuestas se simulan en el propio navegador.',
      api: 'Tus preguntas, el perfil y el idioma elegidos y una parte reciente de la conversación se envían al servidor de FalaChemsex Chat y, desde él, al proveedor de modelos de lenguaje (OpenAI) para generar la respuesta.',
      direct:
        'Modo de desarrollo local: tus preguntas, el perfil elegido y una parte reciente de la conversación se envían directamente a la API de OpenAI para generar la respuesta.',
    },
    retention: {
      mock: 'Cuando el chat se conecte al sistema de respuestas (RAG), las preguntas se enviarán a la API para su procesamiento. Esta página informará con transparencia qué datos se envían, por cuánto tiempo se guardan y con qué finalidad.',
      api: 'El servidor no guarda las conversaciones. Solo registra datos técnicos de funcionamiento (tiempo de respuesta, nivel de seguridad, idioma, fragmentos del material consultados), sin el texto de los mensajes, sin el identificador de la conversación y sin dirección IP. La solicitud al proveedor de modelos se hace con la opción de no guardar la conversación; el proveedor sigue su propia política de uso. Los registros técnicos existen solo para la demostración del proyecto y se borrarán después de ella.',
      direct:
        'Este modo es solo para pruebas del equipo. Los datos siguen la política de uso de la API de OpenAI. No uses información personal real.',
    },
    ok: 'Entendido',
  },

  dialog: {
    close: 'Cerrar',
    cancel: 'Cancelar',
  },

  common: {
    opensInNewTab: '(se abre en una pestaña nueva)',
  },

  errors: {
    aborted: 'Respuesta detenida.',
    timeout: 'La respuesta tardó más de lo esperado. Inténtalo de nuevo en unos instantes.',
    network: 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.',
    client: 'No se pudo procesar esta pregunta. Intenta reformularla y enviarla de nuevo.',
    'rate-limit': 'Demasiadas preguntas en poco tiempo. Espera un momento e inténtalo de nuevo.',
    server: 'Tenemos una dificultad técnica en este momento. Inténtalo de nuevo en unos instantes.',
    'invalid-response': 'Recibimos una respuesta inesperada. Inténtalo de nuevo en unos instantes.',
    config:
      'El servicio de respuestas no está bien configurado (revisa la clave o la dirección configurada).',
  },

  pipeline: pipelineEs,

  status: {
    generating: 'Generando respuesta…',
    ready: 'Respuesta lista.',
    readyUrgent: 'Respuesta lista. Contiene orientación de urgencia.',
    failed: 'No se pudo generar la respuesta.',
    stopped: 'Respuesta detenida.',
    urgent:
      'Posible situación de urgencia. Si alguien está en riesgo ahora, llama al 192, el SAMU (servicio de ambulancias de emergencia).',
    copied: 'Respuesta copiada.',
    deleted: 'Conversación eliminada.',
    deletedAll: 'Se borraron todas las conversaciones de este navegador.',
    storageQuota:
      'No hay espacio para guardar el historial en este navegador. Borra conversaciones antiguas.',
    storageFailed: 'No se pudo guardar el historial en este navegador.',
    languageChanged: 'Idioma cambiado a español.',
  },
};
