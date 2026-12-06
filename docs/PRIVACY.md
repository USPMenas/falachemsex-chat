# FalaChemsex Chat — what is kept and what is not

Status: December 2026, at the handover to the FalaChemsex team (EERP-USP). This describes the
code in this repository. Whoever deploys the chat must check that their hosting keeps to it
(see [Deployment checklist](#deployment-checklist)).

## Summary

| Where | What is kept | For how long |
| --- | --- | --- |
| The person's browser | Their conversations, preferences, the privacy notice acceptance, their "was this useful?" votes | Until they delete them (in the chat, or by clearing the browser's data) |
| The chat's server | No message text, no answers, no conversation IDs, no IP addresses. Optionally, one line of technical data per question | Request log: until whoever runs the server deletes it (no automatic deletion) |
| The database | Only the reference material (documents, excerpts, embeddings) | Permanent; holds nothing about the people using the chat |
| The model provider (OpenAI) | Requests are sent with "don't store"; OpenAI's abuse-monitoring logs may hold the request content | Up to 30 days (OpenAI's policy, see below) |

The chat asks for no account, name, e-mail or other identifying data, and the AI instructions
tell the model not to ask for any (`backend/config/prompts/base.md`, rule 7).

## The person's browser

Saved in the browser's `localStorage` (`frontend/src/services/storage/`):

| Key | Content |
| --- | --- |
| `falachemsex:v1:conversations` | Every conversation: questions, answers, sources, the "was this useful?" vote |
| `falachemsex:v1:preferences` | Profile, theme, font size, high contrast |
| `falachemsex:v1:privacy-ack` | The date the privacy notice was accepted |

- Nothing is sent anywhere else: no analytics, no cookies, no third-party scripts (the Content
  Security Policy only allows the chat's own server, see [SEGURANCA.md](SEGURANCA.md)).
- The person can delete one conversation or all of them in the sidebar. Clearing the browser's
  data, using a private window or another device also removes them.
- Anyone with access to the same browser profile can read the history. The privacy dialog says
  so ("O histórico fica salvo somente neste navegador, neste dispositivo").

## What is sent to the server

Each question sends (`POST /api/v1/chat`, see [INTEGRACAO_RAG.md](INTEGRACAO_RAG.md)):

- the question;
- the profile (`user` or `health-professional`) and the interface language;
- the last 5 exchanges of the conversation (at most 10 messages, ~8000 characters; each answer
  cut to 1200 characters);
- a random conversation ID created by the browser (used only for the request, never logged).

The server holds all of this in memory only while it answers, then discards it.

## The chat's server

**Request log** (`backend/app/logging.py`, `LOG_FILE` in `backend/.env`; empty = off). One JSON
line per question, with an allowlist of fields:

- kept: time, profile, language, the route chosen by the classifier and a code for the reason
  (from a closed list), the urgency flags, the safety level, which material excerpts were used
  (their IDs), model names, token counts, timings, error type;
- never kept: the message, the history, the answer, the rewritten search query, the judge's
  quotes, the conversation ID, the IP address, the User-Agent.

A unit test (`backend/tests/unit/test_logging.py`) fails if any of the never-kept values reaches
the log. The server's access log is off (`--no-access-log` in `backend/Dockerfile`), because it
would record IP addresses and User-Agents.

The log has **no automatic deletion**. The interface's privacy text currently says these records
"exist only for the project's demonstration and will be deleted after it". If the team keeps the
log in production, it must decide how long to keep it, set up its deletion, and update that text
(`privacy.retention.api` in `frontend/src/i18n/pt.tsx`, `en.tsx`, `es.tsx`).

**Debug data.** With `APP_ENV=dev`, each answer carries a `debug` object (the pipeline's steps,
including the rewritten query and the judge's quotes) that the browser shows under "Ver etapas".
The browser keeps it in `sessionStorage` (`falachemsex:v1:debug-traces`), which is cleared when
the tab closes. **Production must run with `APP_ENV=prod`**, which removes it.

**Database.** Only the reference material. No table holds anything about the people using the
chat.

## The model provider (OpenAI)

Each question makes up to four calls to the OpenAI API, with the question and the recent
history: the classifier, the embedding of the search query, the answer generation, and the
safety judge (up to twice each for generation and judge, when an answer is regenerated).

- Chat calls are sent with `store: false` (`backend/app/llm/litellm_client.py`), so OpenAI keeps
  no application state for them.
- OpenAI does not use API data to train its models unless the account opts in ("As of March 1,
  2023, data sent to the OpenAI API is not used to train or improve OpenAI models (unless you
  explicitly opt in…)").
- OpenAI keeps **abuse-monitoring logs**, which may contain prompts and responses, "for up to 30
  days" by default, longer only if required by law. Accounts can ask OpenAI for "Modified Abuse
  Monitoring" or "Zero Data Retention", subject to OpenAI's approval.
- The account's data-sharing settings must stay off (OpenAI platform, organization settings).

Sources, checked on 2026-12-06: [Data controls in the OpenAI platform](https://developers.openai.com/api/docs/guides/your-data),
[Enterprise privacy at OpenAI](https://openai.com/enterprise-privacy/). OpenAI can change these
terms: check them again before deploying, and whenever the provider or the model changes.

Other providers (Anthropic, Google) appear only in the model-comparison script
(`backend/tests/evals/compare_models.py`), which sends the synthetic eval questions, never real
users' messages. If production moves to another provider, this section must be rewritten for
that provider's terms.

### Free tiers: never in production

Free (unpaid) tiers of model APIs usually pay with the data: the provider may keep the requests
and use them to improve its products, sometimes with human reviewers reading them. For example,
Google's Gemini API terms say that on unpaid services human reviewers may read, annotate and
process the input and output (disconnected from the account), and ask users not to send
sensitive or personal information; on paid services, Google logs prompts and responses only for
a limited period, to detect abuse. Google's pricing page marks, per model, whether the data is
"Used to improve our products" (Yes on the free tier, No on the paid tier).
Sources, checked on 2026-12-06: [Gemini API Additional Terms of Service](https://ai.google.dev/gemini-api/terms),
[Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing).

So:

- **Production must use a paid account** (for Gemini, a Google Cloud project with active
  billing), whatever the provider. The chat's messages are about drug use, sexual practices and
  health: exactly the sensitive data these terms ask not to send.
- A free key is acceptable only for tests with synthetic questions, like the evals in
  `backend/tests/evals/`. Never paste a real conversation into a test run with a free key.
- Before switching provider or plan, read that provider's current data terms (training use,
  human review, retention) and update this document.

## Deployment checklist

- [ ] `APP_ENV=prod` (no debug data in answers, no Swagger UI).
- [ ] The access log of the server and of any proxy in front of it is off, or doesn't record IP
      addresses and User-Agents.
- [ ] `LOG_FILE` is empty, or there is a defined retention period and a job that deletes old lines.
- [ ] The interface's privacy text matches the decision above.
- [ ] The OpenAI organization has data sharing for training turned off.
- [ ] OpenAI's retention terms were checked again (links above).
- [ ] Every model provider in `backend/.env` is used through a paid account, not a free tier.
- [ ] `backend/.env` and the API key are only on the server, never in the repository or in the
      frontend (no `VITE_OPENAI_API_KEY`).

## Not decided (for the FalaChemsex team)

- Whether to keep the request log in production, and for how long.
- Whether to ask OpenAI for Zero Data Retention.
- Sending "was this useful?" votes or problem reports to the team: today they stay in the
  browser. Doing it means storing questions and answers, which needs a privacy decision, a
  consent text and a server run by the team (see [HANDOVER.md](HANDOVER.md), "Future work").
- Use of any data for research: depends on approval by the ethics committee (CEP) and a terms
  of use text.
