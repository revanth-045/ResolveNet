from fastapi import FastAPI

from .retailer.api import router

app = FastAPI(title="ResolveNet API")
app.include_router(router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


