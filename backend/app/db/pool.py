from psycopg_pool import AsyncConnectionPool

from app.settings import Settings


def create_pool(settings: Settings) -> AsyncConnectionPool:
    # open=False: the app starts even if Postgres is down; /health reports it.
    return AsyncConnectionPool(
        settings.database_url,
        min_size=1,
        max_size=5,
        open=False,
        kwargs={"connect_timeout": int(settings.db_connect_timeout_s) or 1},
    )
