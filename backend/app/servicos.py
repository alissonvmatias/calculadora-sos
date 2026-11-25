"""Regras de negócio compartilhadas entre as rotas."""
from sqlalchemy.orm import Session

from .database import agora
from .models import STATUS, STATUS_ATIVOS, STATUS_FINAIS, Evento, Ocorrencia
from .schemas import Etapa, OcorrenciaDetalhe, OcorrenciaResumo, StatusParaUsuaria

# Ordem em que a ocorrência avança; usada para marcar etapas concluídas.
_ORDEM = ["novo", "recebido", "em_atendimento", "viatura_enviada", "encerrado"]


def registrar_evento(db: Session, ocorrencia: Ocorrencia, tipo: str, descricao: str, autor: str) -> Evento:
    evento = Evento(ocorrencia=ocorrencia, tipo=tipo, descricao=descricao, autor=autor)
    db.add(evento)
    return evento


def mudar_status(db: Session, ocorrencia: Ocorrencia, novo: str, autor: str) -> None:
    if novo == ocorrencia.status:
        return
    momento = agora()
    if ocorrencia.recebido_em is None and novo != "novo":
        ocorrencia.recebido_em = momento
    if novo in STATUS_FINAIS:
        ocorrencia.encerrado_em = momento
    elif ocorrencia.status in STATUS_FINAIS:
        ocorrencia.encerrado_em = None  # reaberta
    anterior = ocorrencia.status
    ocorrencia.status = novo
    ocorrencia.operador = autor
    registrar_evento(db, ocorrencia, f"status:{novo}", f"{STATUS[anterior]} → {STATUS[novo]}", autor)


def status_para_usuaria(o: Ocorrencia) -> StatusParaUsuaria:
    """Monta a linha do tempo que aparece, de forma discreta, no celular da vítima."""
    momentos = {}
    for ev in o.eventos:
        if ev.tipo.startswith("status:"):
            momentos.setdefault(ev.tipo.split(":", 1)[1], ev.criado_em)
    primeira_posicao = o.localizacoes[0].registrado_em if o.localizacoes else None

    indice = _ORDEM.index(o.status) if o.status in _ORDEM else len(_ORDEM) - 1
    etapas = [
        Etapa(chave="acionado", rotulo="SOS acionado", concluida=True, em=o.acionado_em),
        Etapa(chave="dados", rotulo="Dados enviados", concluida=True, em=o.recebido_servidor_em),
        Etapa(
            chave="localizacao",
            rotulo="Localização identificada",
            concluida=primeira_posicao is not None,
            em=primeira_posicao,
        ),
        Etapa(chave="recebido", rotulo="Recebido pela central", concluida=indice >= 1, em=o.recebido_em),
        Etapa(
            chave="em_atendimento",
            rotulo="Em atendimento",
            concluida=indice >= 2,
            em=momentos.get("em_atendimento"),
        ),
        Etapa(
            chave="viatura_enviada",
            rotulo="Ajuda a caminho",
            concluida=indice >= 3,
            em=momentos.get("viatura_enviada"),
        ),
        Etapa(
            chave="encerrado",
            rotulo="Atendimento concluído",
            concluida=o.status in STATUS_FINAIS,
            em=o.encerrado_em,
        ),
    ]
    return StatusParaUsuaria(
        id=o.id,
        protocolo=o.protocolo or "",
        status=o.status,
        ativo=o.status in STATUS_ATIVOS,
        etapas=etapas,
    )


def detalhe(db: Session, o: Ocorrencia) -> OcorrenciaDetalhe:
    total = db.query(Ocorrencia).filter(Ocorrencia.usuaria_id == o.usuaria_id).count()
    base = OcorrenciaResumo.de(o).model_dump()
    return OcorrenciaDetalhe(
        **base,
        usuaria=o.usuaria,
        total_acionamentos_usuaria=total,
        localizacoes=o.localizacoes,
        eventos=o.eventos,
    )
