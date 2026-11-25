"""Cadastro da usuária (feito uma única vez, antes de usar a calculadora)."""
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Usuaria
from ..schemas import UsuariaCriada, UsuariaDados, UsuariaOut
from ..security import novo_token_dispositivo, usuaria_atual

router = APIRouter(prefix="/api/usuarias", tags=["Usuária"])


@router.post("", response_model=UsuariaCriada, status_code=status.HTTP_201_CREATED)
def cadastrar(dados: UsuariaDados, db: Session = Depends(get_db)):
    usuaria = Usuaria(**dados.model_dump(), token_dispositivo=novo_token_dispositivo())
    db.add(usuaria)
    db.commit()
    return UsuariaCriada(usuaria=usuaria, token_dispositivo=usuaria.token_dispositivo)


@router.get("/eu", response_model=UsuariaOut)
def meus_dados(usuaria: Usuaria = Depends(usuaria_atual)):
    return usuaria


@router.put("/eu", response_model=UsuariaOut)
def atualizar(dados: UsuariaDados, usuaria: Usuaria = Depends(usuaria_atual), db: Session = Depends(get_db)):
    for campo, valor in dados.model_dump().items():
        setattr(usuaria, campo, valor)
    db.add(usuaria)
    db.commit()
    return usuaria
