import type { ContentLink, LinkTone } from '../types/chat';

export const SITE_URL = 'https://falachemsexusp.web.app/';

// Páginas do site (as mesmas de backend/ingest/rules/site.py). Usadas só pelas respostas de
// demonstração (mockResponses.ts); o site não tem página própria por substância.
export const SITE_SECTIONS = {
  ghb: { label: 'GHB/GBL', href: `${SITE_URL}reducao-riscos`, tone: 'sky' },
  interacoes: {
    label: 'Interações entre substâncias',
    href: `${SITE_URL}profissionais#interacoes-entre-substancias`,
    tone: 'lilac',
  },
  reducao: { label: 'Redução de danos', href: `${SITE_URL}reducao-riscos`, tone: 'lilac' },
  prevencao: { label: 'Prevenção combinada', href: `${SITE_URL}faq`, tone: 'sun' },
  ajuda: { label: 'Onde buscar ajuda', href: `${SITE_URL}urgencia-emergencia`, tone: 'rose' },
  substancias: { label: 'Substâncias', href: `${SITE_URL}reducao-riscos`, tone: 'sky' },
} satisfies Record<string, ContentLink & { tone: LinkTone }>;

export type SiteSectionKey = keyof typeof SITE_SECTIONS;
