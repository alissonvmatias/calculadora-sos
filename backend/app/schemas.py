"""Formatos de entrada e saída da API."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .models import STATUS, Ocorrencia


def _limpar(v):
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


# ---------- Usuária ----------
class UsuariaDados(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    telefone: str = Field(min_length=8, max_length=30)
    endereco: str = Field(min_length=5, max_length=255)
    contato_nome: str | None = Field(default=None, max_length=120)
    contato_telefone: str | None = Field(default=None, max_length=30)

    _limpa = field_validator("*", mode="before")(_limpar)


class UsuariaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    telefone: str
    endereco: str
    contato_nome: str | None
    contato_telefone: str | None
    criado_em: datetime


class UsuariaCriada(BaseModel):
    usuaria: UsuariaOut
    token_dispositivo: str


# ---------- Acionamento ----------
class Posicao(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    precisao: float | None = Field(default=None, ge=0)


class SOSCriar(BaseModel):
    id_local: str | None = Field(default=None, max_length=64)
    acionado_em: datetime | None = None
    posicao: Posicao | None = None


class Etapa(BaseModel):
    chave: str
    rotulo: str
    concluida: bool
    em: datetime | None = None


class StatusParaUsuaria(BaseModel):
    """O que o celular da usuária recebe: só o necessário para a confirmação discreta."""

    id: int
    protocolo: str
    status: str
    ativo: bool
    etapas: list[Etapa]


# ---------- Central ----------
class Login(BaseModel):
    usuario: str
    senha: str


class Sessao(BaseModel):
    token: str
    nome: str


class LocalizacaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    latitude: float
    longitude: float
    precisao: float | None
    registrado_em: datetime


class EventoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tipo: str
    descricao: str
    autor: str
    criado_em: datetime


class OcorrenciaResumo(BaseModel):
    id: int
    protocolo: str
    status: str
    status_rotulo: str
    usuaria_nome: str
    usuaria_telefone: str
    endereco_cadastrado: str
    latitude: float | None
    longitude: float | None
    precisao: float | None
    operador: str | None
    acionado_em: datetime
    atualizado_em: datetime

    @classmethod
    def de(cls, o: Ocorrencia) -> "OcorrenciaResumo":
        return cls(
            id=o.id,
            protocolo=o.protocolo or "",
            status=o.status,
            status_rotulo=STATUS[o.status],
            usuaria_nome=o.usuaria.nome,
            usuaria_telefone=o.usuaria.telefone,
            endereco_cadastrado=o.endereco_cadastrado,
            latitude=o.latitude,
            longitude=o.longitude,
            precisao=o.precisao,
            operador=o.operador,
            acionado_em=o.acionado_em,
            atualizado_em=o.atualizado_em,
        )


class OcorrenciaDetalhe(OcorrenciaResumo):
    usuaria: UsuariaOut
    total_acionamentos_usuaria: int
    localizacoes: list[LocalizacaoOut]
    eventos: list[EventoOut]


class AtualizarOcorrencia(BaseModel):
    status: Literal["recebido", "em_atendimento", "viatura_enviada", "encerrado", "falso_alarme"] | None = None
    observacao: str | None = Field(default=None, max_length=2000)

    _limpa = field_validator("observacao", mode="before")(_limpar)


class Estatisticas(BaseModel):
    ativas: int
    novas: int
    ultimas_24h: int
    encerradas_24h: int
    tempo_medio_resposta_seg: float | None
