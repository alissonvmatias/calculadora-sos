"""Calculadora SOS — API (FastAPI).

No computador:  uvicorn app.main:app --reload   (dentro de backend/)
Na Vercel:      carregado por api/index.py
"""
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .database import Base, SessionLocal, engine
from .models import Operador
from .routers import central, sos, usuarias
from .security import hash_senha

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def _criar_operador_padrao() -> None:
    with SessionLocal() as db:
        if db.query(Operador).count() == 0:
            db.add(
                Operador(
                    nome=os.getenv("CENTRAL_NOME", "Operadora Plantão"),
                    usuario=os.getenv("CENTRAL_USUARIO", "admin"),
                    senha_hash=hash_senha(os.getenv("CENTRAL_SENHA", "admin123")),
                )
            )
            db.commit()


# Cria as tabelas e o operador padrão ao carregar (funciona igual local e na Vercel).
Base.metadata.create_all(bind=engine)
_criar_operador_padrao()


app = FastAPI(
    title="Calculadora SOS",
    description="API de acionamento silencioso de SOS e central de atendimento.",
    version="2.0.0",
    # Sob /api para funcionar também na Vercel (o resto do site é do front-end).
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(usuarias.router)
app.include_router(sos.router)
app.include_router(central.router)


@app.get("/api/saude", tags=["Sistema"])
def saude():
    return {"ok": True}


# Serve o front-end já compilado (npm run build), para rodar tudo com um único comando.
if FRONTEND_DIST.exists():

    @app.get("/{caminho:path}", include_in_schema=False)
    def spa(caminho: str):
        if caminho.startswith("api/"):
            raise HTTPException(404)
        arquivo = (FRONTEND_DIST / caminho).resolve()
        if caminho and arquivo.is_file() and FRONTEND_DIST.resolve() in arquivo.parents:
            return FileResponse(arquivo)
        return FileResponse(FRONTEND_DIST / "index.html")
