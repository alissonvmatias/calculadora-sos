# Calculadora SOS

Aplicação para mulheres em situação de violência doméstica pedirem ajuda **em silêncio**.
Para quem olha, é só uma calculadora. Quando a usuária digita o seu código secreto e aperta **=**,
um alerta com os dados dela e a localização GPS chega na hora a uma **Central de Atendimento**.

> Projeto da equipe **Anonymous**, disciplina de Machine Learning, turma 4NA.
> Desafio: *Acesso das Mulheres aos Sistemas Informatizados para Denunciar Casos de Violência*.
> A documentação da AV1 está em [`docs/`](docs/).

## Os dois lados do sistema

| Endereço | Quem usa | O que faz |
|---|---|---|
| `/` | Vítima (celular) | Cadastro único, depois só a calculadora. Código + `=` aciona o SOS em silêncio. |
| `/central` | Operadora da rede de proteção | Recebe os alertas ao vivo: mapa, dados da vítima, trajeto GPS, alarme sonoro e controle do atendimento. |

### Jornada da vítima
1. **Cadastro rápido** (só uma vez): nome, telefone, endereço, contato de confiança (opcional).
2. **Código de emergência**: de 4 a 8 números (o sistema recusa `1111`, `1234` etc.). O código fica salvo no aparelho apenas como *hash*.
3. **Permissão de localização**, pedida já no cadastro para que nada apareça na tela na hora do perigo.
4. **Calculadora**: funciona de verdade (+ − × ÷, %, ±, vírgula, histórico, teclado físico).
5. **Acionamento silencioso**: código + `=`. O visor mostra o número como numa conta comum, sem som, vibração ou mudança de tela.
6. **Confirmação discreta**: um pontinho quase invisível no canto do visor (contorno = na fila, cinza = enviado, esverdeado = central recebeu).
7. **Andamento**: segure o dedo no visor para abrir o *Histórico*, toque em `⋯` e digite o código. Aparecem a linha do tempo do pedido, a edição de dados e a troca de código.

Sem internet, o alerta fica numa fila no aparelho e é enviado sozinho quando a conexão volta, sem duplicar.
Depois do acionamento, o GPS continua mandando a posição para a central mostrar o trajeto.

### Central de atendimento
- Lista de ocorrências por prioridade (alertas novos primeiro), com o tempo decorrido.
- Mapa (OpenStreetMap) com os alertas, círculo de precisão do GPS e trajeto.
- Dados da vítima, contato de confiança, quantidade de acionamentos anteriores (reincidência).
- Fluxo de atendimento: **Novo → Recebido → Em atendimento → Viatura a caminho → Encerrado** (ou *Falso alarme*).
  Cada mudança aparece no celular da vítima.
- Observações registradas no histórico, links para Google Maps e rota.
- Alarme sonoro repetido e notificação do navegador enquanto houver alerta sem confirmação.
- Indicadores: novos, em aberto, últimas 24h e tempo médio de resposta.

Login padrão da central: **admin / admin123** (troque pelas variáveis de ambiente).

## Arquitetura

```
Celular (React)  ──POST /api/sos──▶  API Python (FastAPI)  ──▶  Banco (SQLAlchemy)
   calculadora                         │                          SQLite local
   GPS (Geolocation API)               │                          Postgres na Vercel
                                       ▼
Central (React + Leaflet)  ◀── consulta a cada 3 s ── /api/central/...
```

| Camada | Tecnologia |
|---|---|
| Front-end | React 19 + Vite, Leaflet (mapa), Geolocation API |
| Back-end | Python, FastAPI, SQLAlchemy, Pydantic |
| Banco | SQLite (local) / PostgreSQL Neon (Vercel). MySQL também funciona: basta `DATABASE_URL=mysql+pymysql://...` e `pip install pymysql` |
| Hospedagem | Vercel (front estático + função serverless Python) |

> **Por que Postgres e não MySQL na Vercel?** A Vercel oferece Postgres (Neon) gratuito, integrado em 2 cliques.
> O código usa SQLAlchemy, então trocar de banco é só mudar a `DATABASE_URL`.
>
> **Por que a central consulta a cada 3 s em vez de WebSocket?** As funções serverless da Vercel não mantêm conexões abertas.
> Com o *polling* curto, o alerta aparece na central em até 3 segundos.

### Estrutura

```
api/index.py            entrada da função serverless na Vercel
backend/app/            API FastAPI (models, rotas, regras)
backend/tests/          testes automáticos da jornada completa
frontend/src/vitima/    calculadora, cadastro, fila de SOS, GPS
frontend/src/central/   painel da central, mapa, alarme
vercel.json             configuração de deploy
```

### Principais rotas da API (documentação interativa em `/api/docs`)

| Método | Rota | Uso |
|---|---|---|
| POST | `/api/usuarias` | Cadastro; devolve o token do aparelho |
| GET/PUT | `/api/usuarias/eu` | Ver ou editar os próprios dados |
| POST | `/api/sos` | Acionar SOS (idempotente via `id_local`) |
| POST | `/api/sos/{id}/localizacao` | Atualizar posição GPS |
| GET | `/api/sos/{id}` | Andamento para a vítima |
| POST | `/api/central/login` | Login da operadora |
| GET | `/api/central/ocorrencias` | Lista (`?filtro=ativas\|encerradas\|todas`) |
| GET/PATCH | `/api/central/ocorrencias/{id}` | Detalhe, mudança de status e observações |
| GET | `/api/central/estatisticas` | Indicadores do painel |

## Rodar no computador

Pré-requisitos: Python 3.11+ e Node 20+.

```bash
# 1) API
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows  (Linux/Mac: source .venv/bin/activate)
pip install -r requirements-dev.txt
uvicorn app.main:app --reload    # http://localhost:8000

# 2) Front-end (outro terminal)
cd frontend
npm install
npm run dev                      # http://localhost:5173  e  http://localhost:5173/central
```

Testes da API: `cd backend && pytest`

## Publicar na Vercel

1. Em [vercel.com/new](https://vercel.com/new), importe este repositório (as configurações já estão no `vercel.json`, não precisa mudar nada).
2. Depois do primeiro deploy, abra o projeto → aba **Storage** → **Create Database** → **Neon (Postgres)** → conecte ao projeto.
   Isso cria a variável `DATABASE_URL` sozinho.
3. Em **Settings → Environment Variables**, adicione:
   - `SECRET_KEY`: qualquer texto longo e aleatório
   - `CENTRAL_SENHA`: senha da central (opcional; o padrão é `admin123`)
4. Faça **Redeploy** para aplicar as variáveis.

Sem o banco do passo 2 o site até abre, mas os dados se perdem a cada poucos minutos.

## Roteiro para a apresentação

1. No notebook/projetor, abra `https://SEU-PROJETO.vercel.app/central`, entre com `admin / admin123` e clique em **Ativar som de alerta**.
2. No celular, abra `https://SEU-PROJETO.vercel.app`, faça o cadastro e permita a localização.
   (Opcional: "Adicionar à tela inicial". O ícone e o nome serão de *Calculadora*.)
3. Mostre que é uma calculadora comum: faça uma conta.
4. Digite o código e aperte `=`. Nada muda no celular, mas a central toca o alarme e o ponto aparece no mapa.
5. Na central: **Confirmar recebimento → Iniciar atendimento → Despachar viatura**.
6. No celular, segure o dedo no visor, toque em `⋯`, digite o código e mostre o andamento atualizado.

> A localização do celular só funciona em **HTTPS**. A Vercel já entrega HTTPS.
> Para testar no celular pela rede local, use a Vercel ou um túnel HTTPS.

## Segurança e privacidade (o que foi pensado)
- Nenhum elemento visual denuncia o app depois do cadastro: título, ícone e nome de instalação são "Calculadora".
- O código SOS nunca sai do aparelho e é guardado só como hash SHA-256 com sal.
- Cada aparelho tem um token próprio. Uma usuária não acessa os dados de outra.
- A área de andamento e ajustes exige o código.
- Senhas da central guardadas com PBKDF2. Sessão assinada com HMAC e expiração de 12h.
- Ao ver o telefone da vítima, a central recebe o aviso de não ligar sem avaliar o risco.

## Evolução futura
- Integração com sistemas oficiais (190, Delegacias da Mulher, Ligue 180).
- Envio de SMS/WhatsApp ao contato de confiança.
- Aplicativo nativo (acionamento até com a tela bloqueada) e gravação de áudio opcional.
- Modelo de *Machine Learning* para priorizar ocorrências (reincidência, horário, região).
