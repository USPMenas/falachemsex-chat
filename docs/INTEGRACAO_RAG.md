# Integração com o backend RAG

Este documento descreve o contrato que o frontend já consome e a arquitetura prevista para o backend. Nada aqui foi implementado no servidor; as escolhas de backend são **sugestões** a validar com a equipe.

## 1. Como ligar o frontend à API

1. Defina `VITE_API_BASE_URL` (ex.: `https://api.falachemsex.exemplo`) em `frontend/.env.local` ou no ambiente de build.
2. `createChatService()` passa a usar `ApiChatService` em vez de `MockChatService`.
3. O diálogo de privacidade troca automaticamente o texto “nenhuma pergunta é enviada” pelo aviso de envio à API.
4. A CSP gerada no build inclui a origem da API em `connect-src`.
5. Quando o RAG estiver estável, remova `frontend/src/data/mockResponses.ts` e `frontend/src/services/chat/mockChatService.ts` (marcados com `MOCK`).

O `ApiChatService` aceita somente HTTPS (ou `http://localhost` para desenvolvimento), envia `credentials: 'omit'` e `referrerPolicy: 'no-referrer'`.

## 2. Contrato

### Requisição

```
POST /api/v1/chat
Content-Type: application/json
```

```json
{
  "conversationId": "conv_123",
  "message": "Misturar álcool com GHB é perigoso?",
  "profile": "user",
  "language": "pt-BR",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

- `profile`: `"user"` (Público geral) ou `"health-professional"` (Profissional da saúde). Muda vocabulário e profundidade, **nunca** fatos, alertas ou critérios de segurança.
- `language`: `"pt-BR"`, `"en"` ou `"es"`, o idioma escolhido no botão de idioma da interface (nunca detectado pelo texto). Opcional; sem ele, `pt-BR`. O backend responde nesse idioma: respostas fixas (`config/fixed_replies.<idioma>.yaml`), alertas e a resposta do modelo (o prompt torna o idioma obrigatório e o juiz verifica). A busca e o material continuam em português, e as regras de urgência de todos os idiomas rodam em toda mensagem.
- `history`: montado por `buildHistory()` (`frontend/src/services/chat/history.ts`): no máximo 10 mensagens (5 trocas) e ~8000 caracteres, cada resposta do assistente cortada em 1200 caracteres, só respostas concluídas. É o ponto único para trocar truncamento por resumo no futuro.
- `conversationId` é gerado no navegador e não identifica a pessoa.

### Resposta

```json
{
  "messageId": "msg_456",
  "content": "A combinação pode aumentar…",
  "citations": [
    {
      "id": "source_1",
      "title": "Manual Chemsex",
      "authors": ["…"],
      "year": 2023,
      "publisher": "…",
      "url": "https://…",
      "documentId": "manual-chemsex",
      "chunkId": "chunk-42",
      "excerpt": "### Riscos\n\nA combinação soma os efeitos depressores…"
    }
  ],
  "safetyLevel": "urgent",
  "reviewedAt": "2026-08-01",
  "blocks": []
}
```

| Campo         | Obrigatório | Observações                                                                                    |
| ------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `messageId`   | sim         | string não vazia                                                                               |
| `content`     | sim         | Markdown **sem HTML** (HTML é ignorado). Alertas: `> [!NOTE]`, `> [!WARNING]`, `> [!CAUTION]`  |
| `safetyLevel` | sim         | `normal`, `attention` ou `urgent`. Com `urgent`, a interface garante um alerta com ligação 192 |
| `citations`   | não         | itens sem `id`/`title` são descartados; URLs só `http(s)`. `excerpt` (opcional): o trecho que o modelo leu desta fonte, em Markdown, já filtrado para o perfil; aparece em “Ver trecho” |
| `reviewedAt`  | não         | data ISO `AAAA-MM-DD`, exibida como “agosto de 2026”                                           |
| `blocks`      | não         | extensão opcional: blocos tipados (`frontend/src/types/chat.ts`). Inválidos são descartados             |

A validação está em `frontend/src/services/chat/validation.ts`. Resposta fora do contrato vira erro `invalid-response` com mensagem amigável.

### Erros e resiliência

| Situação               | Tratamento no frontend                                           |
| ---------------------- | ---------------------------------------------------------------- |
| Timeout (45 s)         | erro “demorou mais do que o esperado”                            |
| Falha de rede          | 1 nova tentativa automática; depois, erro com “Tentar novamente” |
| 5xx                    | 1 nova tentativa automática; depois, erro                        |
| 429                    | sem repetição automática; mensagem de limite de uso              |
| Outros 4xx             | sem repetição; “tente reformular”                                |
| JSON inválido/contrato | `invalid-response`                                               |
| Cancelamento (Parar)   | `AbortController`; a resposta fica marcada como interrompida     |

Nenhum detalhe interno (status, corpo, stack) é mostrado à pessoa.

### Streaming (evolução prevista)

Quando o backend oferecer streaming, a sugestão é `POST /api/v1/chat/stream` com SSE (`text/event-stream`) emitindo eventos `delta` (texto), `safety` (nível, o mais cedo possível), `citations` e `done`. No frontend:

- adicionar `streamMessage(request, { signal, onEvent })` ao `ChatService`;
- em `useChat`, atualizar a mensagem com `status: 'streaming'` a cada evento (o estado e a UI já existem);
- o evento `safety: urgent` deve chegar **antes** do texto, para o alerta aparecer imediatamente.

## RAG local em desenvolvimento

Atalho para testar respostas reais antes do backend existir. Código em `frontend/src/services/rag/`.

```
frontend/knowledge/*.md ─► chunking.ts (trechos por seção, ~1200 caracteres)
               ─► embeddings (text-embedding-3-small, 512 dimensões) ─► cache IndexedDB
pergunta (+ pergunta anterior) ─► embedding ─► vectorIndex.ts (cosseno, top 5, mínimo 0,25)
                                           ─► prompt.ts (regras, perfil, trechos [S1]…[S5])
                                           ─► POST /v1/responses com JSON estruturado
                                              { content, safetyLevel, sourceIds }
                                           ─► ChatResponse (fontes = documentos dos trechos citados)
```

- **Chave:** `OPENAI_API_KEY` no `frontend/.env.local`, lida pelo `frontend/vite.config.ts`. O navegador chama `/openai-dev/embeddings` e `/openai-dev/responses`; o servidor de desenvolvimento acrescenta `Authorization` e repassa à OpenAI.
- **Segurança da resposta:** a triagem local de urgência nunca é rebaixada pelo modelo; o prompt manda responder só com base nos trechos e admitir quando não sabe.
- **Fora da produção:** o serviço só é criado quando `import.meta.env.DEV` é verdadeiro e o proxy existe; no build, o código é eliminado. `VITE_OPENAI_API_KEY` é proibida (o servidor nem inicia).
- **Migração para o backend:** `chunking.ts`, `vectorIndex.ts` e `prompt.ts` são funções puras e podem ser portadas quase diretamente para Python. Os embeddings passam para o banco vetorial, a chamada à OpenAI vai para o servidor e o frontend volta a usar só `VITE_API_BASE_URL`.
- **Limites:** busca exata em memória (adequada para algumas centenas de documentos); sem streaming; prompt e base sem revisão clínica.

## 3. Arquitetura sugerida para o backend

- **Python + FastAPI + Pydantic** (modelos espelhando `ChatRequest`/`ChatResponse`).
- **Pipeline RAG:**

```
Pergunta
→ validação (tamanho, idioma, perfil)
→ classificação inicial de segurança (regras + modelo; urgência curto-circuita com orientação 192)
→ recuperação de trechos (somente do conjunto de documentos aprovados)
→ montagem do contexto (perfil, histórico resumido, trechos com metadados)
→ geração da resposta (modelo de linguagem via API)
→ verificação de segurança da saída (sem incentivo ao uso, sem diagnóstico, alertas presentes)
→ resposta com fontes (documentId, chunkId, título, ano, data de revisão)
```

- **Embeddings e banco vetorial** desacoplados do frontend. Opções: PostgreSQL + pgvector (produção, um só banco), Qdrant, Chroma (desenvolvimento) ou FAISS (protótipos locais).
- **Documentos versionados** com metadados de fonte, autores, ano, data de revisão e status de aprovação; filtros para recuperar só o conjunto aprovado.
- **Chave do modelo** em variável de ambiente do servidor (ou cofre de segredos). Nunca no frontend.
- **Observabilidade** sem registrar conteúdo sensível de forma indiscriminada: métricas agregadas (latência, erros, nível de segurança), logs sem texto das perguntas por padrão, amostragem só com política aprovada.
- **CORS** restrito à origem do frontend; limite de requisições por IP/sessão; tamanho máximo do corpo.
- **Sem autenticação** nesta fase; se houver no futuro, o ponto de extensão é o `ApiChatService` (cabeçalho `Authorization`).

## 4. Pendências que dependem da equipe

- Conjunto de documentos aprovados e processo de revisão/versão.
- Regras e validação clínica da classificação de segurança.
- Política de retenção (logs, perguntas, feedback) e texto final de privacidade.
- Escolha do provedor do modelo e do banco vetorial.
