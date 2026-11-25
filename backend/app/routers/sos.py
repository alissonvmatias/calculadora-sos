"""Acionamento do SOS a partir da calculadora."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import agora, get_db
from ..models import STATUS_FINAIS, Localizacao, Ocorrencia, Usuaria
from ..schemas import Posicao, SOSCriar, StatusParaUsuaria
from ..security import usuaria_atual
from ..servicos import registrar_evento, status_para_usuaria

router = APIRouter(prefix="/api/sos", tags=["Acionamento SOS"])


def _adicionar_posicao(db: Session, o: Ocorrencia, p: Posicao) -> bool:
    """Guarda a posição e diz se foi a primeira desta ocorrência."""
    primeira = o.latitude is None
    o.latitude, o.longitude, o.precisao = p.latitude, p.longitude, p.precisao
    db.add(Localizacao(ocorrencia=o, latitude=p.latitude, longitude=p.longitude, precisao=p.precisao))
    if primeira:
        precisao = f" (precisão ~{round(p.precisao)} m)" if p.precisao else ""
        registrar_evento(db, o, "localizacao", f"Localização GPS identificada{precisao}", "Sistema")
    return primeira


def _buscar(db: Session, ocorrencia_id: int, usuaria: Usuaria) -> Ocorrencia:
    o = db.get(Ocorrencia, ocorrencia_id)
    if not o or o.usuaria_id != usuaria.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Não encontrado")
    return o


@router.post("", response_model=StatusParaUsuaria, status_code=status.HTTP_201_CREATED)
def acionar(
    dados: SOSCriar,
    usuaria: Usuaria = Depends(usuaria_atual),
    db: Session = Depends(get_db),
):
    # Reenvio do mesmo acionamento (ex.: internet caiu no meio): devolve o que já existe.
    if dados.id_local:
        existente = (
            db.query(Ocorrencia)
            .filter(Ocorrencia.usuaria_id == usuaria.id, Ocorrencia.id_local == dados.id_local)
            .first()
        )
        if existente:
            return status_para_usuaria(existente)

    agora_ = agora()
    acionado_em = dados.acionado_em
    # Aceita o horário do celular (útil quando o alerta ficou na fila sem internet),
    # mas só se for plausível.
    if acionado_em is None or acionado_em.tzinfo is None or not (
        agora_ - timedelta(hours=24) <= acionado_em <= agora_ + timedelta(minutes=5)
    ):
        acionado_em = agora_

    o = Ocorrencia(
        usuaria=usuaria,
        id_local=dados.id_local,
        endereco_cadastrado=usuaria.endereco,
        acionado_em=acionado_em,
        recebido_servidor_em=agora_,
        status="novo",
    )
    db.add(o)
    db.flush()
    o.protocolo = f"SOS-{acionado_em:%Y%m%d}-{o.id:05d}"
    registrar_evento(db, o, "acionamento", "SOS acionado pela calculadora", usuaria.nome)
    if dados.posicao:
        _adicionar_posicao(db, o, dados.posicao)
    db.commit()
    db.refresh(o)

    return status_para_usuaria(o)


@router.post("/{ocorrencia_id}/localizacao", response_model=StatusParaUsuaria)
def atualizar_localizacao(
    ocorrencia_id: int,
    posicao: Posicao,
    usuaria: Usuaria = Depends(usuaria_atual),
    db: Session = Depends(get_db),
):
    o = _buscar(db, ocorrencia_id, usuaria)
    if o.status not in STATUS_FINAIS:
        _adicionar_posicao(db, o, posicao)
        db.commit()
        db.refresh(o)
    return status_para_usuaria(o)


@router.get("/{ocorrencia_id}", response_model=StatusParaUsuaria)
def consultar(ocorrencia_id: int, usuaria: Usuaria = Depends(usuaria_atual), db: Session = Depends(get_db)):
    return status_para_usuaria(_buscar(db, ocorrencia_id, usuaria))
