FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

WORKDIR /app
# The venv lives outside /app so the dev bind mount (./backend:/app) doesn't hide it.
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    PATH=/opt/venv/bin:$PATH

COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev

COPY app ./app
COPY config ./config

EXPOSE 8000
# Access log off: it would record client IPs and User-Agents.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
