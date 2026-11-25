"""Central de atendimento: quem recebe e acompanha os alertas."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..database import agora, get_db
from ..models import STATUS_ATIVOS, STATUS_FINAIS, Ocorrencia, Operador
from ..schemas import AtualizarOcorrencia, Estatisticas, Login, OcorrenciaDetalhe, OcorrenciaResumo, Sessao
from ..security import criar_token, operador_atual, verificar_senha
from ..servicos import detalhe, mudar_status, registrar_evento

router = APIRouter(prefix="/api/central", tags=["Central de atendimento"])

_PRIORIDADE = {"novo": 0, "recebido": 1, "em_atendimento": 2, "viatura_enviada": 3}


@router.post("/login", response_model=Sessao)
def login(dados: Login, db: Session = Depends(get_db)):
    operador = db.query(Operador).filter(Operador.usuario == dados.usuario.strip()).first()
    if not operador or not verificar_senha(dados.senha, operador.senha_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Usuário ou senha incorretos")
    return Sessao(token=criar_token(operador.id), nome=operador.nome)


@router.get("/ocorrencias", response_model=list[OcorrenciaResumo])
def listar(
    filtro: str = Query("ativas", pattern="^(ativas|encerradas|todas)$"),
    _: Operador = Depends(operador_atual),
    db: Session = Depends(get_db),
):
    q = db.query(Ocorrencia)
    if filtro == "ativas":
        q = q.filter(Ocorrencia.status.in_(STATUS_ATIVOS))
    elif filtro == "encerradas":
        q = q.filter(Ocorrencia.status.in_(STATUS_FINAIS))
    ocorrencias = q.order_by(Ocorrencia.acionado_em.desc()).limit(300).all()
    if filtro == "ativas":
        # Alertas ainda não atendidos primeiro; dentro de cada grupo, os mais antigos primeiro.
        ocorrencias.sort(key=lambda o: (_PRIORIDADE.get(o.status, 9), o.acionado_em))
    return [OcorrenciaResumo.de(o) for o in ocorrencias]


@router.get("/ocorrencias/{ocorrencia_id}", response_model=OcorrenciaDetalhe)
def ver(ocorrencia_id: int, _: Operador = Depends(operador_atual), db: Session = Depends(get_db)):
    o = db.get(Ocorrencia, ocorrencia_id)
    if not o:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ocorrência não encontrada")
    return detalhe(db, o)


@router.patch("/ocorrencias/{ocorrencia_id}", response_model=OcorrenciaDetalhe)
def atualizar(
    ocorrencia_id: int,
    dados: AtualizarOcorrencia,
    operador: Operador = Depends(operador_atual),
    db: Session = Depends(get_db),
):
    o = db.get(Ocorrencia, ocorrencia_id)
    if not o:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ocorrência não encontrada")
    if dados.status:
        mudar_status(db, o, dados.status, operador.nome)
    if dados.observacao:
        registrar_evento(db, o, "observacao", dados.observacao, operador.nome)
    db.commit()
    db.refresh(o)
    return detalhe(db, o)


@router.get("/estatisticas", response_model=Estatisticas)
def estatisticas(_: Operador = Depends(operador_atual), db: Session = Depends(get_db)):
    desde = agora() - timedelta(hours=24)
    ativas = db.query(Ocorrencia).filter(Ocorrencia.status.in_(STATUS_ATIVOS)).count()
    novas = db.query(Ocorrencia).filter(Ocorrencia.status == "novo").count()
    recentes = db.query(Ocorrencia).filter(Ocorrencia.acionado_em >= desde).all()
    respostas = [
        (o.recebido_em - o.recebido_servidor_em).total_seconds() for o in recentes if o.recebido_em is not None
    ]
    return Estatisticas(
        ativas=ativas,
        novas=novas,
        ultimas_24h=len(recentes),
        encerradas_24h=sum(1 for o in recentes if o.status in STATUS_FINAIS),
        tempo_medio_resposta_seg=sum(respostas) / len(respostas) if respostas else None,
    )

