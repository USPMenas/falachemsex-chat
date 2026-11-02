import type { ContentLink, LinkTone } from '../types/chat';

export const SITE_URL = 'https://falachemsexusp.web.app/';

// PENDÊNCIA: substituir pelos caminhos reais das seções do site FalaChemsex.
export const SITE_SECTIONS = {
  ghb: { label: 'GHB/GBL', href: SITE_URL, tone: 'sky' },
  interacoes: { label: 'Interações entre substâncias', href: SITE_URL, tone: 'lilac' },
  reducao: { label: 'Redução de danos', href: SITE_URL, tone: 'lilac' },
  prevencao: { label: 'Prevenção combinada', href: SITE_URL, tone: 'sun' },
  ajuda: { label: 'Onde buscar ajuda', href: SITE_URL, tone: 'rose' },
  substancias: { label: 'Substâncias', href: SITE_URL, tone: 'sky' },
} satisfies Record<string, ContentLink & { tone: LinkTone }>;

export type SiteSectionKey = keyof typeof SITE_SECTIONS;
