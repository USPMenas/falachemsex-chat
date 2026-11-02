# FalaChemsex Chat — frontend

Interface web do **FalaChemsex Chat**, um chatbot educativo sobre chemsex, substâncias, interações, redução de danos, prevenção combinada de ISTs e reconhecimento de situações de urgência. Iniciativa ligada à Universidade de São Paulo (EERP e Escola Politécnica). Site institucional: <https://falachemsexusp.web.app/>.

> O chat **não** incentiva o consumo de substâncias, **não** faz diagnóstico, **não** substitui profissionais da saúde e **não** é um serviço de emergência. Em uma emergência: **SAMU 192**.

Nesta etapa, as respostas são **simuladas** no próprio navegador (`MockChatService`). A interface já está pronta para o backend RAG (`ApiChatService`). Veja [docs/INTEGRACAO_RAG.md](../docs/INTEGRACAO_RAG.md).

## Requisitos

- Node.js 20.19+ ou 22.12+ (testado com Node 24) e npm.
- Para os testes end-to-end: Microsoft Edge instalado (padrão no Windows) ou Chromium do Playwright.

## Como executar

```bash
npm install
npm run dev          # http://localhost:5173
```

| Script             | O que faz                                                    |
| ------------------ | ------------------------------------------------------------ |
| `npm run dev`      | Servidor de desenvolvimento (Vite) com recarga automática    |
| `npm run build`    | Checagem de tipos (`tsc -b`) + build de produção em `dist/`  |
| `npm run preview`  | Serve o build de produção localmente                         |
| `npm run lint`     | ESLint (TypeScript, React Hooks, jsx-a11y)                   |
| `npm run format`   | Prettier                                                     |
| `npm test`         | Testes unitários e de componentes (Vitest + Testing Library) |
| `npm run test:e2e` | Testes end-to-end (Playwright) contra o build de produção    |

Para usar o Chromium do Playwright em vez do Edge: `npx playwright install chromium` e `PW_CHANNEL=chromium npm run test:e2e`.

### Variáveis de ambiente

Copie `.env.example` para `.env.local`. Tudo com prefixo `VITE_` é **público** (vai para o navegador):

| Variável                      | Efeito                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`           | URL do backend RAG (produção). Tem prioridade sobre tudo.                                 |
| `OPENAI_API_KEY`              | **Só `npm run dev`.** Liga o RAG local com a OpenAI. Fica no servidor de desenvolvimento. |
| `VITE_OPENAI_MODEL`           | Modelo de geração do RAG local (padrão `gpt-6-luna`).                                     |
| `VITE_OPENAI_EMBEDDING_MODEL` | Modelo de embeddings do RAG local (padrão `text-embedding-3-small`, 512 dimensões).       |

Sem nenhuma delas, o chat usa as respostas simuladas e nada é enviado pela rede.

**Nunca** use `VITE_OPENAI_API_KEY`: com o prefixo `VITE_` a chave iria para o navegador. O `vite.config.ts` recusa iniciar se ela existir.

### RAG local com a OpenAI (desenvolvimento)

Para testar respostas reais sem backend separado:

1. Crie `interface/.env.local` com `OPENAI_API_KEY=sk-...` (o arquivo está no `.gitignore`).
2. Rode `npm run dev`. Aparece a faixa “Modo de desenvolvimento” acima do campo de mensagem.
3. Pergunte. Na primeira pergunta, os documentos de [`knowledge/`](knowledge/README.md) são divididos em trechos e transformados em embeddings (fica em cache no navegador).

Como funciona: o navegador faz a busca vetorial e monta o pedido, mas chama `/openai-dev/...`, um **proxy do próprio `npm run dev`** que acrescenta a chave e repassa à OpenAI. A chave nunca chega ao navegador, e o build de produção não contém esse modo (o código e o proxy só existem em desenvolvimento). Detalhes em [docs/INTEGRACAO_RAG.md](../docs/INTEGRACAO_RAG.md#rag-local-em-desenvolvimento).

Este modo é para testes da equipe: não use dados pessoais reais, e a base atual em `knowledge/` não tem validação clínica.

### Demonstração das respostas simuladas

| Pergunta de exemplo                                                    | Tema simulado               |
| ---------------------------------------------------------------------- | --------------------------- |
| Misturar álcool com GHB é perigoso?                                    | GHB + álcool                |
| Quais são os sinais de uma overdose?                                   | Overdose                    |
| Como funciona a prevenção combinada?                                   | PrEP, PEP, prevenção        |
| O que devo investigar no acolhimento de uma pessoa que relata chemsex? | Acolhimento e policonsumo   |
| Quais combinações de substâncias oferecem maior risco?                 | Interações                  |
| Como reduzir riscos em uma sessão?                                     | Redução de danos            |
| Quais sinais indicam encaminhamento imediato?                          | Encaminhamento              |
| Meu amigo não está respondendo. O que faço?                            | **Possível urgência**       |
| Qualquer outra pergunta                                                | Resposta geral (sem fontes) |
| Uma mensagem contendo `simular erro`                                   | Erro do serviço             |

Cada tema tem versão para **Usuário comum** e para **Profissional da saúde**.

## Arquitetura

```
src/
  app/                  App, ids compartilhados e providers (injeção de serviços e estado)
  components/
    layout/             AppShell, Sidebar, ConversationItem, Header, MobileDrawer
    chat/               ChatView, EmptyState, ProfileSelector, MessageList, UserMessage,
                        AssistantMessage, ContentBlocks, MarkdownContent, Alert, SourceList,
                        EmergencyCallout, MessageComposer, PrivacyNotice, TypingIndicator
    dialogs/            EmergencyDialog, PrivacyDialog, ConfirmationDialog, EmergencyContactList
    accessibility/      AccessibilityMenu (tamanho do texto, tema, alto contraste)
    common/             Dialog (focus trap), Logo, LiveRegions, estilos de botão
  hooks/                useConversations (reducer + persistência), useChat (envio, abort,
                        retry), usePreferences, useFocusTrap, useDismiss, useMediaQuery
  services/
    chat/               ChatService: MockChatService, ApiChatService, validação da resposta,
                        histórico limitado, erros amigáveis, conversão de blocos
    storage/            storageDriver (localStorage com fallback), conversationStorage,
                        preferenceStorage (chaves versionadas e migração do protótipo)
    safety/             urgencyDetection (triagem local provisória)
  data/                 contatos de emergência, links do site, perfis/sugestões, respostas simuladas
  types/                chat.ts (domínio) e api.ts (contrato da API)
  styles/               tokens.css (design tokens e temas) e globals.css
  test/                 setup e testes de fluxo da aplicação
e2e/                    Playwright
```

Princípios:

- **UI desacoplada do provedor.** Componentes só conhecem `ChatService` (`sendMessage(request, { signal })`). A implementação é escolhida por `createChatService()` a partir de `VITE_API_BASE_URL`.
- **Estado em camadas.** `useConversations` é um reducer puro (testável) + gravação; `useChat` orquestra envio, revelação progressiva, interrupção (`AbortController`) e nova tentativa.
- **Armazenamento substituível.** Tudo passa por `KeyValueStore`; trocar `localStorage` por IndexedDB não afeta a UI.
- **Estilo.** CSS Modules por componente + tokens globais em CSS variables. Sem biblioteca visual; ícones Lucide; fonte Nunito **auto-hospedada** (`@fontsource/nunito`), sem chamadas a serviços de fontes de terceiros. Se a fonte não carregar, a pilha de fallback (`ui-rounded`, `Segoe UI`, `system-ui`…) mantém a interface utilizável.
- **Sem roteador.** A aplicação tem uma única tela; React Router não foi necessário.

### Modelo de dados

Definido em [`src/types/chat.ts`](src/types/chat.ts). Uma `Message` do assistente tem `content` (Markdown sem HTML, usado para copiar e para o histórico) e, opcionalmente, `blocks` estruturados (`summary`, `paragraph`, `heading`, `list`, `steps`, `alert` com nível `info|attention|urgent`, `details`, `links`). Quando há blocos, eles são exibidos; caso contrário, o Markdown é renderizado com `react-markdown` (HTML bruto ignorado, URLs filtradas, imagens removidas, alertas `> [!WARNING]` suportados).

### Armazenamento local

| Chave                          | Conteúdo                                                                |
| ------------------------------ | ----------------------------------------------------------------------- |
| `falachemsex:v1:conversations` | `{ version, activeConversationId, conversations[] }`                    |
| `falachemsex:v1:preferences`   | perfil, tema (`system`/`light`/`dark`), escala de fonte, alto contraste |
| `falachemsex:v1:privacy-ack`   | data do aceite do aviso de privacidade                                  |

Tratados: JSON inválido, versões futuras (ignoradas, sem sobrescrever a interpretação), dados do protótipo (`fcx.*`, migrados uma vez e removidos), armazenamento indisponível (fallback em memória, com aviso na interface), quota excedida (aviso), conversa ativa excluída, resposta que estava sendo gerada quando a página foi fechada (volta como “interrompida”). Rascunhos ficam só em memória. Nada é registrado no console.

## Funcionalidades

- Barra lateral fixa (desktop) e drawer acessível (≤ 900 px): nova conversa, histórico ordenado por atualização, conversa ativa destacada (cor + barra + texto oculto “conversa atual”), renomear, excluir, apagar tudo com confirmação, link para o site, privacidade.
- Cabeçalho com selo “Conteúdo educativo”, botão persistente **Preciso de ajuda urgente** (vira “Urgente” no celular), menu **Aa** (texto 100–137 %, tema sistema/claro/escuro, alto contraste, restaurar), alternância de tema. O acesso ao site FalaChemsex fica num único lugar: “Ir para o site FalaChemsex”, no rodapé da barra lateral.
- Seletor de perfil como `radiogroup` (setas, Home, End), persistido. Aparece só antes da primeira pergunta: depois some, e a conversa inteira usa o mesmo perfil (indicado em cada resposta). Para outro perfil, inicia-se uma nova conversa.
- Estado inicial só com o título “Como podemos ajudar?” e a descrição, centralizados. O seletor de perfil fica acima, compacto (Usuário comum / Profissional da saúde).
- Botão **?** no cabeçalho abre “Como usar o FalaChemsex Chat”: o que o chat é e não é, perfis, como perguntar, fontes, histórico, ajustes de leitura, urgência e privacidade.
- Mensagens com resumo, títulos, listas, passos numerados, alertas (informação, atenção, urgência com botão `tel:192`), detalhes expansíveis, links, fontes (marcadas como ilustrativas no mock), data de revisão, copiar resposta, “Esta resposta foi útil?”, indicador de carregamento, erro amigável, resposta interrompida e **Tentar novamente**.
- Campo de mensagem com crescimento automático, Enter envia, Shift+Enter quebra linha, proteção para IME, limpar, **Parar** durante a geração, limite de 2000 caracteres com aviso acessível.
- **Urgência:** diálogo com SAMU 192, Bombeiros 193, CEATOX 0800 722 6001 e CVV 188 (links `tel:`). A triagem local mostra um painel de contatos **imediatamente** abaixo da mensagem, antes da resposta da API.
- **Privacidade:** aviso discreto na primeira visita (Entendi / Saiba mais) e diálogo “Privacidade e anonimato” cujo texto muda conforme o modo (mock ou API).
- **Acessibilidade:** HTML semântico, link “Pular para o campo de mensagem”, foco visível, focus trap e devolução de foco em diálogos e drawer, regiões `aria-live` (gerando, pronta, interrompida, copiada, urgência), alvos ≥ 44 px, `prefers-color-scheme`, `prefers-reduced-motion` (sem animação e sem revelação gradual), alto contraste, contraste AA conferido nos pares de cores principais.

## Testes

- `npm test`: 108 testes em 9 arquivos — fluxos completos da aplicação (envio, título, sugestões, perfil por teclado, seletor oculto após a primeira pergunta e perfil fixo por conversa, tema, menu Aa, renomear, excluir, apagar tudo, diálogos de urgência e privacidade, focus trap, interrupção, erro e nova tentativa, restauração após recarregar, cópia, painel de urgência imediato) e unidades (reducer, armazenamento e migração, `ApiChatService` com timeout/4xx/5xx/retry/abort/resposta inválida, validação do contrato, mock por perfil, triagem de urgência, Markdown seguro, URLs seguras).
- `npm run test:e2e`: fluxo principal, painel de urgência e ausência de rolagem horizontal em desktop (1280×720) e celular (375×812), contra o build de produção com CSP, falhando se houver erro ou aviso no console.

## Segurança

Resumo em [docs/SEGURANCA.md](../docs/SEGURANCA.md): sem segredos no bundle, CSP injetada no build, nenhuma injeção de HTML, URLs filtradas, links externos com `noopener noreferrer`, validação da resposta da API, mensagens de erro sem detalhes internos, nenhum analytics.

## Limitações atuais

- As respostas e as fontes são **simuladas** e o conteúdo **não passou por revisão clínica**.
- A triagem de urgência é uma lista local de padrões; terá falsos positivos e negativos.
- Os links para seções do site apontam todos para a página inicial (os caminhos reais não foram informados).
- O “Esta resposta foi útil?” é guardado só no navegador; não há envio para o backend.
- Histórico só no navegador atual; não há sincronização entre dispositivos (por desenho).
- Streaming (SSE/`ReadableStream`) ainda não implementado; a revelação gradual atual é visual.
- Testes com leitores de tela reais (NVDA, VoiceOver, TalkBack) e com usuários ainda não foram feitos.

## Decisões pendentes (equipe clínica e responsáveis pelo projeto)

1. Revisão e aprovação clínica de todo o conteúdo simulado, dos textos de alerta e dos critérios de urgência.
2. Lista definitiva de padrões de triagem local e a classificação de segurança do backend.
3. Política de privacidade e de retenção de dados da API (o que é guardado, por quanto tempo, para quê); revisão do texto do diálogo de privacidade.
4. Documentos e fontes aprovados para o RAG, com versão e data de revisão.
5. Confirmação periódica dos contatos de emergência e eventual inclusão de serviços regionais (CAPS AD, SAE/CTA).
6. URLs reais das seções do site FalaChemsex.
7. Se haverá coleta de feedback e analytics (só com consentimento e definição na política de privacidade).
8. Hospedagem, domínio e cabeçalhos HTTP de produção (CSP, `frame-ancestors`).
9. Revisão de acessibilidade com usuários e com tecnologias assistivas.
10. Se as conversas de demonstração do protótipo (pré-carregadas) devem existir: nesta versão a lista começa vazia.
