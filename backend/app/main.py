import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .retailer.api import router
from .retailer.shop import shop

app = FastAPI(title="ResolveNet API")
app.include_router(router)
shop.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("RESOLVE_ORIGINS", "http://localhost:3000").split(",")[0].strip()],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type"],
)
app.mount("/api/shop", shop)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
