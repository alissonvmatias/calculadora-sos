import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import Mapa from './Mapa.jsx'
import { Alarme } from './alarme.js'

const INTERVALO = 3000 // consulta a API a cada 3 s (na Vercel não há WebSocket)

export const ROTULOS = {
  novo: 'Novo alerta',
  recebido: 'Recebido',
  em_atendimento: 'Em atendimento',
  viatura_enviada: 'Viatura a caminho',
  encerrado: 'Encerrado',
  falso_alarme: 'Falso alarme',
}

const PROXIMO = {
  novo: { status: 'recebido', texto: 'Confirmar recebimento' },
  recebido: { status: 'em_atendimento', texto: 'Iniciar atendimento' },
  em_atendimento: { status: 'viatura_enviada', texto: 'Despachar viatura' },
  viatura_enviada: { status: 'encerrado', texto: 'Encerrar ocorrência' },
}

export function tempoDesde(iso, agora = Date.now()) {
  const s = Math.max(0, Math.floor((agora - new Date(iso)) / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}min ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, '0')}min`
  return `${Math.floor(h / 24)}d`
}

const dataHora = (iso) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })

function useRelogio() {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return agora
}

export default function Painel({ sessao, aoSair }) {
  const [filtro, setFiltro] = useState('ativas')
  const [lista, setLista] = useState([])
  const [estat, setEstat] = useState(null)
  const [selecionada, setSelecionada] = useState(null)
  const [detalhe, setDetalhe] = useState(null)
  const [conexao, setConexao] = useState('ok')
  const [somAtivo, setSomAtivo] = useState(false)
  const conhecidas = useRef(null)
  const alarme = useRef(null)
  const agora = useRelogio()

  const cab = { Authorization: `Bearer ${sessao.token}` }

  const tratarErro = useCallback(
    (e) => {
      if (e.status === 401) aoSair()
      else setConexao('erro')
    },
    [aoSair],
  )

  // Lista + estatísticas
  useEffect(() => {
    let vivo = true
    async function carregar() {
      try {
        const [ocorrencias, est, novas] = await Promise.all([
          api(`/central/ocorrencias?filtro=${filtro}`, { headers: cab }),
          api('/central/estatisticas', { headers: cab }),
          filtro === 'ativas' ? null : api('/central/ocorrencias?filtro=ativas', { headers: cab }),
        ])
        if (!vivo) return
        setLista(ocorrencias)
        setEstat(est)
        setConexao('ok')

        // Detecta alertas que acabaram de chegar
        const ativas = novas || ocorrencias
        const ids = new Set(ativas.map((o) => o.id))
        if (conhecidas.current) {
          const chegaram = ativas.filter((o) => !conhecidas.current.has(o.id) && o.status === 'novo')
          if (chegaram.length) {
            alarme.current?.tocar()
            if (window.Notification?.permission === 'granted') {
              chegaram.forEach((o) => new Notification('NOVO SOS', { body: `${o.usuaria_nome} — ${o.endereco_cadastrado}` }))
            }
            setSelecionada((atual) => atual ?? chegaram[0].id)
          }
        }
        conhecidas.current = ids
        // Repete o alarme enquanto houver alerta sem confirmação
        alarme.current?.manter(ativas.some((o) => o.status === 'novo'))
        document.title = est.novas ? `(${est.novas}) NOVO SOS — Central` : 'Central SOS — Atendimento'
      } catch (e) {
        if (vivo) tratarErro(e)
      }
    }
    carregar()
    const t = setInterval(carregar, INTERVALO)
    return () => {
      vivo = false
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro, sessao.token])

  // Detalhe da ocorrência selecionada
  const carregarDetalhe = useCallback(async () => {
    if (!selecionada) return setDetalhe(null)
    try {
      setDetalhe(await api(`/central/ocorrencias/${selecionada}`, { headers: { Authorization: `Bearer ${sessao.token}` } }))
    } catch (e) {
      tratarErro(e)
    }
  }, [selecionada, sessao.token, tratarErro])

  useEffect(() => {
    carregarDetalhe()
    const t = setInterval(carregarDetalhe, INTERVALO)
    return () => clearInterval(t)
  }, [carregarDetalhe])

  useEffect(() => () => alarme.current?.parar(), [])

  function ativarSom() {
    alarme.current = alarme.current || new Alarme()
    alarme.current.ativar()
    setSomAtivo(true)
    if (window.Notification && Notification.permission === 'default') Notification.requestPermission()
  }

  async function atualizar(corpo) {
    try {
      const d = await api(`/central/ocorrencias/${detalhe.id}`, { metodo: 'PATCH', corpo, headers: cab })
      setDetalhe(d)
      setLista((l) => l.map((o) => (o.id === d.id ? { ...o, status: d.status, status_rotulo: d.status_rotulo } : o)))
    } catch (e) {
      tratarErro(e)
    }
  }

  return (
    <div className="central">
      <header className="topo">
        <div className="marca">
          <span className="marca-icone">SOS</span>
          <div>
            <strong>Central de Atendimento</strong>
            <small>Calculadora SOS</small>
          </div>
        </div>
        <div className="indicadores">
          <Indicador rotulo="Novos" valor={estat?.novas} destaque={estat?.novas > 0} />
          <Indicador rotulo="Em aberto" valor={estat?.ativas} />
          <Indicador rotulo="Últimas 24h" valor={estat?.ultimas_24h} />
          <Indicador
            rotulo="Resposta média"
            valor={estat?.tempo_medio_resposta_seg != null ? tempoDesde(0, estat.tempo_medio_resposta_seg * 1000) : '—'}
          />
        </div>
        <div className="topo-acoes">
          <span className={`conexao ${conexao}`}>{conexao === 'ok' ? 'Ao vivo' : 'Sem conexão'}</span>
          {!somAtivo && (
            <button className="botao alerta" onClick={ativarSom}>
              Ativar som de alerta
            </button>
          )}
          <span className="operador">{sessao.nome}</span>
          <button className="botao fantasma" onClick={aoSair}>
            Sair
          </button>
        </div>
      </header>

      <main className="layout">
        <aside className="lista">
          <div className="filtros">
            {['ativas', 'encerradas', 'todas'].map((f) => (
              <button key={f} className={filtro === f ? 'ativo' : ''} onClick={() => setFiltro(f)}>
                {{ ativas: 'Em aberto', encerradas: 'Encerradas', todas: 'Todas' }[f]}
              </button>
            ))}
          </div>
          {lista.length === 0 && (
            <div className="vazio">
              <p>Nenhuma ocorrência {filtro === 'ativas' ? 'em aberto' : ''}.</p>
              <small>Novos alertas aparecem aqui automaticamente.</small>
            </div>
          )}
          <ul>
            {lista.map((o) => (
              <li key={o.id}>
                <button
                  className={`item ${o.status} ${selecionada === o.id ? 'selecionado' : ''}`}
                  onClick={() => setSelecionada(o.id)}
                >
                  <div className="item-linha">
                    <span className={`selo ${o.status}`}>{ROTULOS[o.status]}</span>
                    <span className="tempo">{tempoDesde(o.acionado_em, agora)}</span>
                  </div>
                  <strong>{o.usuaria_nome}</strong>
                  <span className="endereco">{o.endereco_cadastrado}</span>
                  <span className="protocolo">
                    {o.protocolo} {o.latitude == null && '· sem GPS'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="mapa-area">
          <Mapa ocorrencias={lista} detalhe={detalhe} selecionada={selecionada} aoSelecionar={setSelecionada} />
        </section>

        <aside className={`detalhe ${detalhe ? 'aberto' : ''}`}>
          {detalhe ? (
            <Detalhe d={detalhe} agora={agora} aoAtualizar={atualizar} aoFechar={() => setSelecionada(null)} />
          ) : (
            <div className="vazio">
              <p>Selecione uma ocorrência</p>
              <small>Os dados da vítima, a localização e o histórico aparecem aqui.</small>
            </div>
          )}
        </aside>
      </main>
    </div>
  )
}

function Indicador({ rotulo, valor, destaque }) {
  return (
    <div className={`indicador ${destaque ? 'destaque' : ''}`}>
      <span>{valor ?? '—'}</span>
      <small>{rotulo}</small>
    </div>
  )
}

function Detalhe({ d, agora, aoAtualizar, aoFechar }) {
  const [obs, setObs] = useState('')
  const proximo = PROXIMO[d.status]
  const temGps = d.latitude != null
  const ultima = d.localizacoes.at(-1)
  const mapsUrl = temGps ? `https://www.google.com/maps?q=${d.latitude},${d.longitude}` : null
  const rotaUrl = temGps
    ? `https://www.google.com/maps/dir/?api=1&destination=${d.latitude},${d.longitude}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(d.endereco_cadastrado)}`

  return (
    <div className="detalhe-conteudo">
      <div className="detalhe-cabeca">
        <div>
          <span className={`selo ${d.status}`}>{ROTULOS[d.status]}</span>
          <h2>{d.protocolo}</h2>
          <p className="sub">
            Acionado em {dataHora(d.acionado_em)} · há {tempoDesde(d.acionado_em, agora)}
          </p>
        </div>
        <button className="fechar" onClick={aoFechar} aria-label="Fechar">
          ×
        </button>
      </div>

      {proximo && (
        <div className="acoes">
          <button className="botao primario grande" onClick={() => aoAtualizar({ status: proximo.status })}>
            {proximo.texto}
          </button>
          <button className="botao fantasma" onClick={() => aoAtualizar({ status: 'falso_alarme' })}>
            Falso alarme
          </button>
        </div>
      )}
      {!proximo && (
        <div className="acoes">
          <button className="botao fantasma" onClick={() => aoAtualizar({ status: 'em_atendimento' })}>
            Reabrir ocorrência
          </button>
        </div>
      )}

      <section className="bloco">
        <h3>Vítima</h3>
        <dl>
          <dt>Nome</dt>
          <dd>{d.usuaria.nome}</dd>
          <dt>Telefone</dt>
          <dd>
            <a href={`tel:${d.usuaria.telefone.replace(/\D/g, '')}`}>{d.usuaria.telefone}</a>
            <small> — não ligue sem avaliar o risco: o agressor pode estar perto.</small>
          </dd>
          <dt>Endereço cadastrado</dt>
          <dd>{d.endereco_cadastrado}</dd>
          {d.usuaria.contato_nome && (
            <>
              <dt>Contato de confiança</dt>
              <dd>
                {d.usuaria.contato_nome}
                {d.usuaria.contato_telefone && (
                  <>
                    {' · '}
                    <a href={`tel:${d.usuaria.contato_telefone.replace(/\D/g, '')}`}>{d.usuaria.contato_telefone}</a>
                  </>
                )}
              </dd>
            </>
          )}
          <dt>Acionamentos</dt>
          <dd>
            {d.total_acionamentos_usuaria === 1
              ? 'Primeiro acionamento'
              : `${d.total_acionamentos_usuaria} acionamentos registrados (reincidência)`}
          </dd>
        </dl>
      </section>

      <section className="bloco">
        <h3>Localização</h3>
        {temGps ? (
          <dl>
            <dt>GPS</dt>
            <dd className="mono">
              {d.latitude.toFixed(6)}, {d.longitude.toFixed(6)}
              {d.precisao != null && <small> (±{Math.round(d.precisao)} m)</small>}
            </dd>
            <dt>Última atualização</dt>
            <dd>
              há {tempoDesde(ultima.registrado_em, agora)} · {d.localizacoes.length} posição(ões)
            </dd>
          </dl>
        ) : (
          <p className="aviso">GPS ainda não recebido. Use o endereço cadastrado.</p>
        )}
        <div className="links">
          {mapsUrl && (
            <a className="botao fantasma" href={mapsUrl} target="_blank" rel="noreferrer">
              Abrir no Google Maps
            </a>
          )}
          <a className="botao fantasma" href={rotaUrl} target="_blank" rel="noreferrer">
            Traçar rota
          </a>
        </div>
      </section>

      <section className="bloco">
        <h3>Histórico</h3>
        <ol className="linha-tempo">
          {d.eventos
            .slice()
            .reverse()
            .map((ev) => (
              <li key={ev.id} className={ev.tipo.split(':')[0]}>
                <time>{dataHora(ev.criado_em)}</time>
                <p>{ev.descricao}</p>
                <small>{ev.autor}</small>
              </li>
            ))}
        </ol>
        <form
          className="obs"
          onSubmit={(e) => {
            e.preventDefault()
            if (!obs.trim()) return
            aoAtualizar({ observacao: obs })
            setObs('')
          }}
        >
          <textarea
            rows={2}
            placeholder="Registrar observação (ex.: viatura 12 a caminho, previsão 8 min)"
            value={obs}
            onChange={(e) => setObs(e.target.value)}
          />
          <button className="botao">Registrar</button>
        </form>
      </section>
    </div>
  )
}
