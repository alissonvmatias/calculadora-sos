"""Senhas dos operadores, tokens da central e identificação do aparelho da usuária."""
import hashlib
import hmac
import os
import secrets
import time

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .database import get_db
from .models import Operador, Usuaria

# Precisa ser fixa: na Vercel cada requisição pode cair numa instância diferente.
SECRET_KEY = os.getenv("SECRET_KEY", "calculadora-sos-chave-de-desenvolvimento")
TOKEN_HORAS = 12


def hash_senha(senha: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", senha.encode(), salt, 200_000)
    return f"pbkdf2${salt.hex()}${dk.hex()}"


def verificar_senha(senha: str, guardado: str) -> bool:
    try:
        _, salt_hex, dk_hex = guardado.split("$")
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", senha.encode(), bytes.fromhex(salt_hex), 200_000)
    return hmac.compare_digest(dk.hex(), dk_hex)


def _assinar(texto: str) -> str:
    return hmac.new(SECRET_KEY.encode(), texto.encode(), hashlib.sha256).hexdigest()


def criar_token(operador_id: int) -> str:
    expira = int(time.time()) + TOKEN_HORAS * 3600
    corpo = f"{operador_id}.{expira}"
    return f"{corpo}.{_assinar(corpo)}"


def ler_token(token: str) -> int | None:
    try:
        operador_id, expira, assinatura = token.split(".")
        if not hmac.compare_digest(_assinar(f"{operador_id}.{expira}"), assinatura):
            return None
        if int(expira) < time.time():
            return None
        return int(operador_id)
    except ValueError:
        return None


def novo_token_dispositivo() -> str:
    return secrets.token_urlsafe(32)


def operador_atual(
    authorization: str | None = Header(default=None), db: Session = Depends(get_db)
) -> Operador:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Login necessário")
    operador_id = ler_token(authorization[7:])
    operador = db.get(Operador, operador_id) if operador_id else None
    if not operador:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sessão inválida ou expirada")
    return operador


def usuaria_atual(
    x_dispositivo: str | None = Header(default=None), db: Session = Depends(get_db)
) -> Usuaria:
    if not x_dispositivo:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Aparelho não identificado")
    usuaria = db.query(Usuaria).filter(Usuaria.token_dispositivo == x_dispositivo).first()
    if not usuaria:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Aparelho não cadastrado")
    return usuaria
