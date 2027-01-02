"""One Vercel ASGI entry point. The public host selects the partner application."""
import os
import sys
import tempfile
from functools import lru_cache
from pathlib import Path
from threading import Lock

from fastapi import FastAPI
from starlette.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from deployment import SERVICES, origins

default_origins = ",".join(f"https://rn045-{name}-a71c.vercel.app" for name in SERVICES)
urls = origins(os.environ.setdefault("RESOLVE_ORIGINS", default_origins))
# Public Google web client ID, restricted to the seven production origins.
if urls == default_origins.split(","):
    os.environ.setdefault("GOOGLE_CLIENT_ID", "101885340921-7lrfe4e425h5ul8g9h73nu4a4j5fkile.apps.googleusercontent.com")
hosts = dict(zip([u[8:] for u in urls], SERVICES))
os.environ["RESOLVE_POSTGRES"] = "1"
# Only immutable fictional purchase and warranty fixtures are recreated locally.
fixtures = tempfile.TemporaryDirectory()
os.environ["RESOLVE_FIXTURES"] = fixtures.name
lock = Lock()


@lru_cache(maxsize=7)
def service(name):
    if name == 'retailer':
        from app.main import app
        from app.retailer.seed import seed
        from app.retailer.shop import initialize_store
        from app.cloud_db import CloudStore
        from contextlib import closing
        seed()
        with closing(CloudStore('retailer')) as db:
            initialize_store(db)
        return app
    if name == 'manufacturer':
        from app.manufacturer.service import app, seed
        seed()
        return app
    from app.providers import create
    return create(name, cloud=True)


def ready(name):
    with lock:
        return service(name)


class Gateway(FastAPI):
    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await super().__call__(scope, receive, send)
        host = dict(scope['headers']).get(b'host', b'').decode().lower().split(':')[0]
        name = hosts.get(host)
        if not name:
            handler = JSONResponse({'detail':'Unknown service'}, status_code=404)
        elif scope['path'] == '/health':
            handler = JSONResponse({'status':'ok'})
        elif name == 'resolvenet':
            handler = JSONResponse({'detail':'Unknown endpoint'}, status_code=404)
        else:
            handler = await run_in_threadpool(ready, name)
        await handler(scope, receive, send)


app = Gateway(docs_url=None, redoc_url=None, openapi_url=None)
