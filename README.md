# Fala Chemsex — chat

Monorepo do projeto.

## Rodando tudo (banco + API + frontend)

Precisa de Docker e de uma chave da OpenAI. O material já processado (trechos e embeddings) vem
no repositório e é carregado no banco na primeira vez que ele sobe.

```bash
cp backend/.env.example backend/.env   # coloque sua OPENAI_API_KEY nesse arquivo
docker compose up --build -d
```

Depois abra http://localhost:5173. Detalhes em [backend/README.md](backend/README.md).

| Pasta        | Conteúdo                                                        |
| ------------ | --------------------------------------------------------------- |
| `frontend/`  | Interface web (Vite + React). Ver [frontend/README.md](frontend/README.md). |
| `backend/`   | API (FastAPI + PostgreSQL/pgvector). Ver [backend/README.md](backend/README.md). |
| `docs/`      | Documentação do projeto: [handover](docs/HANDOVER.md) (deploy, como alterar textos e material, pendências), [privacidade](docs/PRIVACY.md), [comparação de modelos](docs/MODEL_COMPARISON.md), [integração com o RAG](docs/INTEGRACAO_RAG.md) (contrato da API) e [segurança](docs/SEGURANCA.md). |

## Rodando o frontend

```bash
cd frontend
npm install
npm run dev
```
