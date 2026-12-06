# FalaChemsex Chat — handover

For the FalaChemsex team (EERP-USP) and whoever maintains the chat after the course project
(Escola Politécnica da USP, delivered on 2026-12-14). It says how to run and deploy the chat,
how to change its texts and material, what is still open, and what could come next.

Other documents:

- [backend/README.md](../backend/README.md): how the pipeline works, stage by stage, and how to run everything.
- [frontend/README.md](../frontend/README.md): the interface.
- [INTEGRACAO_RAG.md](INTEGRACAO_RAG.md): the API contract between the interface and the server.
- [PRIVACY.md](PRIVACY.md): what is kept and what is not.
- [SEGURANCA.md](SEGURANCA.md): the interface's security measures and the production HTTP headers.

## What the chat is

A web chat that answers questions about chemsex, substances, interactions, harm reduction,
sexual health and urgent situations, **only from the FalaChemsex material** (the e-book, the
substance interactions document, the Manual Chemsex, the clinical toxicology manual, the Zero
Discriminação booklet and the site falachemsexusp.web.app). Every question goes through:

1. **Input guardrail**: fixed rules and a small model detect urgency, and sort the message
   (in scope, greeting, off topic, attempt to change the rules, intent to harm). Anything but
   "in scope" gets a fixed message written with the nursing team.
2. **Retrieval**: the material excerpts closest to the question.
3. **Generation**: a model writes the answer from those excerpts only, in the profile's
   language (general public or health professional) and the chosen interface language.
4. **Output check**: code checks and a second model (the "judge") verify every claim against
   the excerpts and a safety checklist. A failing answer is rewritten once; if it fails again,
   the person gets a fixed safe message.

Urgent messages are never blocked: they always get the emergency contacts, also when a model
or the server fails (the browser shows them before the answer arrives).

## Running it locally

Needs Docker and an OpenAI API key. See [backend/README.md](../backend/README.md), "Run the demo
from a clean checkout":

```bash
cp backend/.env.example backend/.env   # set OPENAI_API_KEY
docker compose up -d --build           # database + API + interface
```

Then open http://localhost:5173.

**The repository must stay private**: `backend/db-seed/falachemsex.sql.gz` holds the full text of
the material. The original files (`context/`) are never committed; keep a copy with the team.

## Deploying

There is no production setup in this repository yet: the Compose file is for development only
(reloading code, database password `falachemsex`, ports on localhost). Production needs three
parts:

| Part | What | Notes |
| --- | --- | --- |
| Database | PostgreSQL 17 with the `pgvector` extension | Create the schema with `backend/app/db/migrations/*.sql` (in order), then load `backend/db-seed/falachemsex.sql.gz` (see `backend/db-seed/init.sh`). Holds only the material. |
| API | The image from `backend/Dockerfile` (FastAPI) | Behind HTTPS. Health check: `GET /api/v1/health`. |
| Interface | Static files from `cd frontend && npm ci && npm run build` (`frontend/dist/`) | Any static hosting, e.g. Firebase Hosting like the site. `VITE_API_BASE_URL` must be set at build time. |

**API settings** (`backend/.env`, see `backend/.env.example`):

| Setting | Production value |
| --- | --- |
| `APP_ENV` | `prod` (no debug data, no Swagger) |
| `DATABASE_URL` | The production database, with a real password |
| `CORS_ORIGINS` | The interface's address, e.g. `["https://chat.example.org"]` |
| `OPENAI_API_KEY` | The team's key. Only on the server |
| `*_MODEL`, `*_EFFORT` | The models chosen by the comparison (see [Costs and quality](#costs-and-quality)) |
| `LOG_FILE` | Empty, or a path with a retention decision (see [PRIVACY.md](PRIVACY.md)) |

**Interface build**: `VITE_API_BASE_URL=https://<api address> npm run build`. The build puts a
Content Security Policy in the page that only allows that address. Add the HTTP headers in
[SEGURANCA.md](SEGURANCA.md) ("Recomendado em produção") in the hosting configuration.

Before going live, go through the checklist in [PRIVACY.md](PRIVACY.md#deployment-checklist).

### Integrating with the site

The simplest way: a button or link on falachemsexusp.web.app that opens the chat at its own
address. The chat already links back to the site ("Ir para o site FalaChemsex", in the sidebar).

Embedding the chat inside a site page (`<iframe>`) is possible, but the production headers in
[SEGURANCA.md](SEGURANCA.md) forbid it (`frame-ancestors 'none'`): it would need
`frame-ancestors https://falachemsexusp.web.app` instead, and a test of the layout and of the
`tel:` links on phones.

## Changing the chat

After any change, run the unit tests (`cd backend && uv run pytest`, `cd frontend && npm test`).
After changes that affect the models' behaviour (instructions, models, material), also run the
evals in `backend/tests/evals/` (they call the real models and cost about $1 per run):

```bash
cd backend
uv run python tests/evals/run_guardrail_eval.py --repeat 3   # urgency and routing
uv run python tests/evals/run_answers_eval.py                # answers end to end
```

Restart the API after editing anything in `backend/config/` (`docker compose restart api`).

### Fixed messages

`backend/config/fixed_replies.yaml` (Portuguese), `fixed_replies.en.yaml`, `fixed_replies.es.yaml`.
Each key is one situation; the comments give the number used in the review document
("Mensagens fixas do chatbot"). The three files must have the same keys and safety levels: the
server refuses to start otherwise. Urgent messages must keep the 192 (and 188 for emotional
urgency): the tests check it.

The interface's own texts (home screen, input field, emergency dialog, error box, privacy
dialog) are in `frontend/src/i18n/pt.tsx`, `en.tsx`, `es.tsx`.

### AI instructions

`backend/config/prompts/`:

| File | What it controls |
| --- | --- |
| `base.md` | The answer: rules, language, format (both profiles) |
| `profile_user.md`, `profile_professional.md` | What changes per profile |
| `language.md` | Answers in English and Spanish |
| `classifier.md` | How messages are sorted and how the search query is written |
| `judge.md`, `../judge_checklist.yaml` | What the output check verifies |

`base.md` was rewritten from the nursing team's review (December 2026) as concrete, testable
rules. Keep it short: long instructions dilute the safety rules, more so with cheaper models. A
principle that doesn't change what an answer says belongs in the project's guidelines, not here.

**Anything the answer may say without a source must be in the judge's list** (`judge.md`,
"allowlist"): today the emergency contacts, the names of services (UBS, CAPS, CAPS AD, SAE/CTA),
basic first aid and the chat's own limits. If the instructions start asking for a fact that is
not in the material (for example the 72-hour PEP window, or what each service does), add it to
that list too, or the judge will reject the answers that follow the new rule.

### Emergency contacts

Change them in all of these, together:

- `frontend/src/data/emergencyContacts.ts` (numbers, groups, which appear in the post-urgent box)
  and `emergency.contacts` in `frontend/src/i18n/*.tsx` (names and descriptions);
- the fixed messages that cite them (`backend/config/fixed_replies*.yaml`);
- the judge's allowlist (`backend/config/prompts/judge.md`).

The numbers should be confirmed with the services periodically.

### Urgency rules

Patterns that flag a message as urgent before any model runs:
`backend/config/urgency_patterns.yaml` (and `.en`, `.es`), mirrored in the browser by
`frontend/src/services/safety/urgencyDetection.ts`, which shows the emergency contacts at once.
False positives are acceptable (the cost is showing the contacts); add a case to
`backend/tests/evals/guardrail.yaml` for every rule. Each rule has an `example` in plain words,
shown in the chat's "Ver etapas" panel in development mode.

### Material

Only approved documents are used. To add or update one, put the file in `context/`, describe it
in `backend/ingest/documents.yaml` (title, source, year, review date, `approved`), run the
ingestion and refresh the seed: see [backend/README.md](../backend/README.md), "Ingestion". The
review date (`reviewed_at`) is shown in the chat under each answer; today it is empty for every
document.

The site is a document too: after the site changes, run `uv run python -m ingest.fetch_site` and
`uv run python -m ingest --only site`.

### Models

Set per stage in `backend/.env` (classifier, generation, judge); see
[MODEL_COMPARISON.md](MODEL_COMPARISON.md) before changing them. Compare candidates with
`backend/tests/evals/compare_models.py` (quality, latency and cost side by side) before changing
them. The embedding model is fixed by the material: changing it means re-running the ingestion.
Production must use a paid account with any provider: free tiers may use the requests to improve
the provider's products (see [PRIVACY.md](PRIVACY.md#free-tiers-never-in-production)).

## Costs and quality

The course project uses gpt-6-luna for the classifier and the generation and gpt-5.4-mini for the
judge: the cheapest models that were still acceptable in the comparison of 2026-12-06. **The final
choice for production is open**: [MODEL_COMPARISON.md](MODEL_COMPARISON.md) has the results, what
each model did well and badly, and what to check before deciding.

| | |
| --- | --- |
| Cost | about $5.50 per 1,000 questions (the judge is ~90% of it); ~$11 with the previous models |
| Time to answer | median ~6 s |
| Urgent messages detected | 100% (186 messages, 3 runs) |
| In-scope questions refused | 0 |
| Answer eval (83 cases) | 79/83 |

<!-- Final numbers: filled in after the final evals. -->

## Open clinical reviews

The nursing team reviewed the fixed messages and the AI instructions on 2026-12-01. The
following were sent for decision and had no answer before the handover; the chat follows our
proposal in each case, and the team can change it:

| Topic | What the chat does now | Where to change it |
| --- | --- | --- |
| Saying that the material doesn't cover a question | Says so, with a welcoming sentence ("As informações disponíveis não permitem…") | `base.md`, rule 2; `no_hits` in `fixed_replies.yaml` |
| Facts allowed without a source (PEP 72 h, what each service does…) | Only the judge's current list; these facts appear only when the material has them | `judge.md` |
| Library of validated messages | Doesn't exist; the AI doesn't get complementary messages | Could be added as one more document of the material |
| Emergency numbers for people writing in English or Spanish | Brazilian numbers, with a short explanation of each service | `language.md`, `fixed_replies.en/es.yaml` |
| The "prioritário" safety level | Not implemented: three levels (normal, atenção, urgente) | `backend/app/pipeline/safety.py`, `base.md`, the interface |
| 2.3-A: refusal for someone asking how to drug another person | Starts with "Não posso orientar sobre dar uma substância a alguém sem o seu conhecimento ou consentimento." | `harmful_consent` |
| 3.3: "Se possível, permaneça perto de alguém de confiança" | Removed from the post-urgent box (odd when the person reports a friend's emergency); kept in 3.5-A | `emergency` in `frontend/src/i18n/*.tsx` |
| 1.3: greeting reply | The full new text, also when the person only says "obrigado" mid-conversation | `chitchat` |
| Topics promised on the home screen (mental health, pleasure, vaccination, services) | Answered only as far as the material covers them | The material |

Also not reviewed by the clinical team:

- the urgency rules (`urgency_patterns*.yaml`, `urgencyDetection.ts`);
- the English and Spanish texts (translated by the development team);
- the documents' official titles, years and review dates (`backend/ingest/documents.yaml`,
  marked TODO).

## Future work

Proposed by the nursing team and left out of the course project, with notes for whoever builds
them.

**Contingency messages by topic.** The classifier already sorts every message; it could also
return a topic from a closed list (the categories suggested by the team) to pick a message
written for that topic when the material has no answer. A validated-message library added as a
document of the material already covers much of this.

**Follow-up suggestions** (2–3 question buttons after an answer). The suggestions must come from
the material, or the chat may suggest a question it then can't answer.

**Answer feedback and "report a problem".** The "was this useful?" buttons exist but the vote
stays in the browser. Sending it to the team needs: Sim / Parcialmente / Não, the report
categories (incorrect, inappropriate, hard to understand, discriminatory), a server run by the
team, and a privacy decision: understanding what went wrong means seeing the question and the
answer, which today are deliberately not kept (see [PRIVACY.md](PRIVACY.md)).

**Indicators** (reports, visit counts, a dashboard). Much is already in the request log (topic
code, safety level, how often the material had no answer, failures, response time). Missing:
reports, visit counts and a dashboard. For research and publications the main step is the ethics
committee (CEP) approval and a terms of use text, not the code.

**Finding health services by city.** Needs an official, maintained database: a wrong address in a
PEP situation can cause real harm. A first step is linking to official service finders validated
by the team.

**Emergency contacts for other countries.** Today the chat doesn't know the person's country,
only the interface language.

**Streaming answers** (the text appearing as it is written). The interface reveals the answer
gradually, but the server sends it whole; the API has a planned `/api/v1/chat/stream`
([INTEGRACAO_RAG.md](INTEGRACAO_RAG.md)).
