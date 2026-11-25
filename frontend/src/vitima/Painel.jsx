import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { apagarTudo, codigoConfere, gravarConfig, protegerCodigo } from './armazenamento.js'
import { esquecerUltimo } from './sos.js'
import { CamposDados, validarCodigo } from './Cadastro.jsx'

const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')

export default function Painel({ config, historico, situacao, aoLimparHistorico, aoAlterarConfig, aoFechar }) {
  const [tela, setTela] = useState('historico') // historico | codigo | protegido
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')

  async function desbloquear(e) {
    e.preventDefault()
    if (await codigoConfere(codigo, config)) {
      setTela('protegido')
      setErro('')
    } else {
      setErro('Código incorreto')
    }
    setCodigo('')
  }

  return (
    <div className="painel" role="dialog">
      <header className="painel-topo">
        <button className="painel-link" onClick={aoFechar}>
          Fechar
        </button>
        <strong>{tela === 'protegido' ? 'Proteção' : 'Histórico'}</strong>
        {tela === 'historico' ? (
          <button className="painel-link" onClick={() => setTela('codigo')} aria-label="Mais opções">
            ⋯
          </button>
        ) : (
          <button className="painel-link" onClick={() => setTela('historico')}>
            Voltar
          </button>
        )}
      </header>

      {tela === 'historico' && (
        <div className="painel-corpo">
          {historico.length === 0 && <p className="painel-vazio">Nenhum cálculo</p>}
          <ul className="hist">
            {historico.map((h) => (
              <li key={h.em}>
                <span>{h.conta} =</span>
                <strong>{h.resultado}</strong>
              </li>
            ))}
          </ul>
          {historico.length > 0 && (
            <button className="painel-link perigo" onClick={aoLimparHistorico}>
              Limpar histórico
            </button>
          )}
        </div>
      )}

      {tela === 'codigo' && (
        <form className="painel-corpo painel-centro" onSubmit={desbloquear}>
          <p>Digite o código</p>
          <input
            className="painel-pin"
            type="password"
            inputMode="numeric"
            autoFocus
            maxLength={8}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
          />
          {erro && <p className="painel-erro">{erro}</p>}
          <button className="painel-botao">OK</button>
        </form>
      )}

      {tela === 'protegido' && (
        <AreaProtegida config={config} situacao={situacao} aoAlterarConfig={aoAlterarConfig} aoFechar={aoFechar} />
      )}
    </div>
  )
}

function AreaProtegida({ config, situacao, aoAlterarConfig, aoFechar }) {
  const [aba, setAba] = useState('andamento')
  return (
    <div className="painel-corpo">
      <div className="abas">
        {['andamento', 'dados', 'codigo'].map((a) => (
          <button key={a} className={aba === a ? 'ativa' : ''} onClick={() => setAba(a)}>
            {{ andamento: 'Andamento', dados: 'Meus dados', codigo: 'Código' }[a]}
          </button>
        ))}
      </div>
      {aba === 'andamento' && <Andamento situacao={situacao} />}
      {aba === 'dados' && <EditarDados config={config} />}
      {aba === 'codigo' && <TrocarCodigo config={config} aoAlterarConfig={aoAlterarConfig} aoFechar={aoFechar} />}
    </div>
  )
}

function Andamento({ situacao }) {
  if (situacao.estado === 'nenhum') {
    return <p className="painel-vazio">Nenhum pedido de ajuda em andamento.</p>
  }
  if (situacao.estado === 'pendente') {
    return (
      <div className="andamento">
        <p className="aviso">Pedido registrado no aparelho. Enviando assim que houver internet…</p>
      </div>
    )
  }
  const status = situacao.ativo.status
  return (
    <div className="andamento">
      <p className="protocolo">Protocolo {situacao.ativo.protocolo}</p>
      <ol className="etapas">
        {status.etapas.map((e) => (
          <li key={e.chave} className={e.concluida ? 'feita' : ''}>
            <span className="bolinha" />
            <span>{e.rotulo}</span>
            <time>{e.concluida ? hora(e.em) : ''}</time>
          </li>
        ))}
      </ol>
      {status.status === 'falso_alarme' && <p className="aviso">A central encerrou este pedido.</p>}
      {situacao.estado === 'encerrado' && (
        <button className="painel-link" onClick={esquecerUltimo}>
          Limpar registro
        </button>
      )}
      <p className="painel-nota">Em perigo imediato, ligue 190. Violência contra a mulher: 180.</p>
    </div>
  )
}

function EditarDados({ config }) {
  const [dados, setDados] = useState(null)
  const [msg, setMsg] = useState('')
  const cab = { 'X-Dispositivo': config.token }

  useEffect(() => {
    api('/usuarias/eu', { headers: { 'X-Dispositivo': config.token } })
      .then((u) =>
        setDados({
          nome: u.nome,
          telefone: u.telefone,
          endereco: u.endereco,
          contato_nome: u.contato_nome || '',
          contato_telefone: u.contato_telefone || '',
        }),
      )
      .catch((e) => setMsg(e.message))
  }, [config.token])

  if (!dados) return <p className="painel-vazio">{msg || 'Carregando…'}</p>

  async function salvar(e) {
    e.preventDefault()
    try {
      await api('/usuarias/eu', { metodo: 'PUT', corpo: dados, headers: cab })
      setMsg('Dados atualizados.')
    } catch (err) {
      setMsg(err.message)
    }
  }

  return (
    <form className="form-painel" onSubmit={salvar}>
      <CamposDados dados={dados} setDados={setDados} />
      {msg && <p className="painel-nota">{msg}</p>}
      <button className="painel-botao">Salvar</button>
    </form>
  )
}

function TrocarCodigo({ config, aoAlterarConfig, aoFechar }) {
  const [codigo, setCodigo] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [msg, setMsg] = useState('')

  async function salvar(e) {
    e.preventDefault()
    const problema = validarCodigo(codigo, confirmacao)
    if (problema) return setMsg(problema)
    const nova = { ...config, ...(await protegerCodigo(codigo)) }
    gravarConfig(nova)
    aoAlterarConfig(nova)
    setCodigo('')
    setConfirmacao('')
    setMsg('Código alterado.')
  }

  function apagar() {
    if (!confirm('Apagar todos os dados deste aparelho? Será preciso configurar de novo.')) return
    apagarTudo()
    aoFechar()
    window.location.reload()
  }

  const props = (valor, set) => ({
    type: 'password',
    inputMode: 'numeric',
    maxLength: 8,
    value: valor,
    onChange: (e) => set(e.target.value.replace(/\D/g, '')),
  })

  return (
    <form className="form-painel" onSubmit={salvar}>
      <label className="cad-campo">
        Novo código
        <input {...props(codigo, setCodigo)} />
      </label>
      <label className="cad-campo">
        Repita o novo código
        <input {...props(confirmacao, setConfirmacao)} />
      </label>
      {msg && <p className="painel-nota">{msg}</p>}
      <button className="painel-botao">Trocar código</button>
      <button type="button" className="painel-link perigo" onClick={apagar}>
        Apagar dados deste aparelho
      </button>
    </form>
  )
}
