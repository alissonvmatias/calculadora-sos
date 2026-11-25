"""Tabelas do sistema."""
from datetime import datetime

from sqlalchemy import Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base, UTCDateTime, agora

STATUS = {
    "novo": "Novo alerta",
    "recebido": "Recebido pela central",
    "em_atendimento": "Em atendimento",
    "viatura_enviada": "Viatura a caminho",
    "encerrado": "Encerrado",
    "falso_alarme": "Falso alarme",
}
STATUS_ATIVOS = ("novo", "recebido", "em_atendimento", "viatura_enviada")
STATUS_FINAIS = ("encerrado", "falso_alarme")


class Usuaria(Base):
    __tablename__ = "usuarias"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(120))
    telefone: Mapped[str] = mapped_column(String(30))
    endereco: Mapped[str] = mapped_column(String(255))
    contato_nome: Mapped[str | None] = mapped_column(String(120), nullable=True)
    contato_telefone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    token_dispositivo: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    criado_em: Mapped[datetime] = mapped_column(UTCDateTime, default=agora)

    ocorrencias: Mapped[list["Ocorrencia"]] = relationship(back_populates="usuaria")


class Ocorrencia(Base):
    __tablename__ = "ocorrencias"
    __table_args__ = (UniqueConstraint("usuaria_id", "id_local", name="uq_ocorrencia_id_local"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    protocolo: Mapped[str | None] = mapped_column(String(30), unique=True, nullable=True)
    usuaria_id: Mapped[int] = mapped_column(ForeignKey("usuarias.id"), index=True)
    # Identificador gerado no celular: evita alerta duplicado quando o envio é repetido.
    id_local: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="novo", index=True)
    endereco_cadastrado: Mapped[str] = mapped_column(String(255))
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    precisao: Mapped[float | None] = mapped_column(Float, nullable=True)
    operador: Mapped[str | None] = mapped_column(String(120), nullable=True)
    acionado_em: Mapped[datetime] = mapped_column(UTCDateTime, default=agora)
    recebido_servidor_em: Mapped[datetime] = mapped_column(UTCDateTime, default=agora)
    recebido_em: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    encerrado_em: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    atualizado_em: Mapped[datetime] = mapped_column(UTCDateTime, default=agora, onupdate=agora)

    usuaria: Mapped[Usuaria] = relationship(back_populates="ocorrencias")
    localizacoes: Mapped[list["Localizacao"]] = relationship(
        back_populates="ocorrencia", order_by="Localizacao.registrado_em", cascade="all, delete-orphan"
    )
    eventos: Mapped[list["Evento"]] = relationship(
        back_populates="ocorrencia", order_by="Evento.criado_em", cascade="all, delete-orphan"
    )


class Localizacao(Base):
    """Cada posição enviada pelo celular depois do acionamento (trajeto)."""

    __tablename__ = "localizacoes"

    id: Mapped[int] = mapped_column(primary_key=True)
    ocorrencia_id: Mapped[int] = mapped_column(ForeignKey("ocorrencias.id"), index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    precisao: Mapped[float | None] = mapped_column(Float, nullable=True)
    registrado_em: Mapped[datetime] = mapped_column(UTCDateTime, default=agora)

    ocorrencia: Mapped[Ocorrencia] = relationship(back_populates="localizacoes")


class Evento(Base):
    """Histórico da ocorrência (acionamento, mudanças de status, observações)."""

    __tablename__ = "eventos"

    id: Mapped[int] = mapped_column(primary_key=True)
    ocorrencia_id: Mapped[int] = mapped_column(ForeignKey("ocorrencias.id"), index=True)
    tipo: Mapped[str] = mapped_column(String(40))
    descricao: Mapped[str] = mapped_column(Text)
    autor: Mapped[str] = mapped_column(String(120))
    criado_em: Mapped[datetime] = mapped_column(UTCDateTime, default=agora)

    ocorrencia: Mapped[Ocorrencia] = relationship(back_populates="eventos")


class Operador(Base):
    """Pessoa da central de atendimento que recebe os alertas."""

    __tablename__ = "operadores"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(120))
    usuario: Mapped[str] = mapped_column(String(60), unique=True)
    senha_hash: Mapped[str] = mapped_column(String(255))
