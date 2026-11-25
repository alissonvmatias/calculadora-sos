"""Testa a jornada completa: cadastro → SOS → central recebe → atende → usuária vê o status."""
import os
import sys
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite:///./teste_sos.db"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if Path("teste_sos.db").exists():
    Path("teste_sos.db").unlink()

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

cliente = TestClient(app)


def _cadastrar():
    r = cliente.post(
        "/api/usuarias",
        json={
            "nome": "Maria Teste",
            "telefone": "(81) 99999-0000",
            "endereco": "Rua das Flores, 100 - Recife/PE",
            "contato_nome": "Ana",
            "contato_telefone": "(81) 98888-0000",
        },
    )
    assert r.status_code == 201, r.text
    return {"X-Dispositivo": r.json()["token_dispositivo"]}


def _login():
    r = cliente.post("/api/central/login", json={"usuario": "admin", "senha": "admin123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_jornada_completa():
    vitima = _cadastrar()
    central = _login()

    # Acionamento com GPS
    r = cliente.post(
        "/api/sos",
        headers=vitima,
        json={"id_local": "abc-1", "posicao": {"latitude": -8.05, "longitude": -34.9, "precisao": 12}},
    )
    assert r.status_code == 201, r.text
    sos = r.json()
    assert sos["protocolo"].startswith("SOS-")
    assert sos["ativo"] is True

    # Reenvio (internet instável) não duplica
    r2 = cliente.post("/api/sos", headers=vitima, json={"id_local": "abc-1"})
    assert r2.json()["id"] == sos["id"]

    # Central vê o alerta
    lista = cliente.get("/api/central/ocorrencias", headers=central).json()
    assert any(o["id"] == sos["id"] and o["status"] == "novo" for o in lista)

    # Nova posição (trajeto)
    cliente.post(f"/api/sos/{sos['id']}/localizacao", headers=vitima, json={"latitude": -8.051, "longitude": -34.901})

    # Central atende
    r = cliente.patch(
        f"/api/central/ocorrencias/{sos['id']}",
        headers=central,
        json={"status": "viatura_enviada", "observacao": "Viatura 12 despachada"},
    )
    assert r.status_code == 200, r.text
    det = r.json()
    assert len(det["localizacoes"]) == 2
    assert det["usuaria"]["contato_nome"] == "Ana"

    # Usuária vê o andamento de forma discreta
    status = cliente.get(f"/api/sos/{sos['id']}", headers=vitima).json()
    feitas = {e["chave"] for e in status["etapas"] if e["concluida"]}
    assert {"acionado", "dados", "localizacao", "recebido", "em_atendimento", "viatura_enviada"} <= feitas

    est = cliente.get("/api/central/estatisticas", headers=central).json()
    assert est["ativas"] >= 1


def test_protecoes():
    assert cliente.get("/api/central/ocorrencias").status_code == 401
    assert cliente.post("/api/central/login", json={"usuario": "admin", "senha": "errada"}).status_code == 401
    assert cliente.post("/api/sos", json={}).status_code == 401
    # Uma usuária não consegue ver o alerta de outra
    a, b = _cadastrar(), _cadastrar()
    sos = cliente.post("/api/sos", headers=a, json={}).json()
    assert cliente.get(f"/api/sos/{sos['id']}", headers=b).status_code == 404
