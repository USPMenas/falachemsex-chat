# Base de conhecimento (RAG local)

Cada arquivo `.md` desta pasta é um documento consultado pelo RAG no modo de desenvolvimento. Os arquivos atuais foram **gerados a partir das respostas simuladas do protótipo** e **não têm validação clínica**: servem só para testar o fluxo. Substitua-os pelos documentos aprovados pela equipe.

> Este `README.md` não é indexado (só os arquivos de conteúdo são lidos; ver abaixo).

## Formato

```markdown
---
title: Título do documento (aparece em "Fontes consultadas")
source: Instituição ou publicação
url: https://link-do-documento
year: 2024
reviewedAt: 2026-08-01
---

# Título

## Seção

Texto em parágrafos. Títulos `##` e `###` ajudam a dividir o documento em trechos.
```

- O texto é dividido em trechos de até ~1200 caracteres, sem quebrar parágrafos.
- Ao salvar/alterar um arquivo, o índice é recalculado automaticamente na próxima pergunta (fica em cache no navegador, no IndexedDB).
- PDFs: converta para texto/Markdown antes de colocar aqui.
