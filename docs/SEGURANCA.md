# Segurança no frontend

## Medidas implementadas

| Tema                | Como está resolvido                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| Segredos            | Nenhum. Só `VITE_API_BASE_URL` (pública). Uma busca por padrões de chave no `dist/` não encontrou nada.       |
| Injeção de HTML     | Nenhum `innerHTML`/`dangerouslySetInnerHTML`. Blocos são texto; Markdown via `react-markdown` com `skipHtml`. |
| URLs perigosas      | `safeUrl()` aceita só `https:`, `http:`, `mailto:`, `tel:`; bloqueia `javascript:`, `data:`, `vbscript:`.     |
| Imagens remotas     | Removidas do Markdown (evitam rastreamento por pixel).                                                        |
| Links externos      | `target="_blank" rel="noopener noreferrer"` e aviso “abre em nova aba” para leitores de tela.                 |
| Resposta da API     | Validada campo a campo (`validation.ts`); blocos e citações inválidos descartados.                            |
| Erros               | Mensagens amigáveis e genéricas; status, corpo e stack nunca aparecem na interface.                           |
| Requisições         | Só HTTPS (exceto localhost), `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, timeout e cancelamento.  |
| Console e analytics | Nenhum conteúdo de conversa é registrado; não há analytics nem envio de prompts a terceiros.                  |
| Fontes              | Nunito auto-hospedada: nenhuma requisição a serviços de fontes externos.                                      |
| Dependências        | Mínimas: `react`, `react-dom`, `react-markdown`, `lucide-react`, `@fontsource/nunito`.                        |

## Content Security Policy

O build injeta (plugin em `frontend/vite.config.ts`, política em `frontend/csp.ts`):

```
default-src 'self';
script-src 'self';
style-src 'self';
font-src 'self';
img-src 'self' data:;
connect-src 'self' <origem de VITE_API_BASE_URL>;
object-src 'none';
base-uri 'self';
form-action 'self'
```

O servidor de desenvolvimento não recebe a CSP (o HMR do Vite usa scripts inline).

**Recomendado em produção** (cabeçalhos HTTP, que também permitem diretivas ignoradas em `<meta>`):

```
Content-Security-Policy: <a mesma política acima>; frame-ancestors 'none'; upgrade-insecure-requests
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

Exemplo para Firebase Hosting (`firebase.json`), se for a hospedagem escolhida:

```json
{
  "hosting": {
    "public": "dist",
    "headers": [
      {
        "source": "**",
        "headers": [
          {
            "key": "Content-Security-Policy",
            "value": "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://API; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
          },
          { "key": "X-Content-Type-Options", "value": "nosniff" },
          { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
        ]
      }
    ]
  }
}
```

## Futuro

- Analytics, se houver, deve ser opcional, sem conteúdo clínico, e definido junto à política de privacidade.
- Revisar dependências periodicamente (`npm audit`, `npm outdated`).
