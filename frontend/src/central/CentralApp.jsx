import { useEffect, useState } from 'react'
import { api } from '../api.js'
import Painel from './Painel.jsx'
import './central.css'

const CHAVE = 'central.sessao'

export default function CentralApp() {
  const [sessao, setSessao] = useState(() => JSON.parse(localStorage.getItem(CHAVE) || 'null'))

  useEffect(() => {
    document.title = 'Central SOS — Atendimento'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#0f172a')
    document.querySelector('link[rel=manifest]')?.remove()
  }, [])

  function entrar(s) {
    localStorage.setItem(CHAVE, JSON.stringify(s))
    setSessao(s)
  }
  function sair() {
    localStorage.removeItem(CHAVE)
    setSessao(null)
  }

  return sessao ? <Painel sessao={sessao} aoSair={sair} /> : <Login aoEntrar={entrar} />
}

function Login({ aoEntrar }) {
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setCarregando(true)
    setErro('')
    try {
      aoEntrar(await api('/central/login', { metodo: 'POST', corpo: { usuario, senha } }))
    } catch (err) {
      setErro(err.message)
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="login">
      <form className="login-cartao" onSubmit={enviar}>
        <div className="marca">
          <span className="marca-icone">SOS</span>
          <div>
            <strong>Central de Atendimento</strong>
            <small>Calculadora SOS</small>
          </div>
        </div>
        <label>
          Usuário
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoFocus autoComplete="username" />
        </label>
        <label>
          Senha
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <button className="botao primario" disabled={carregando}>
          {carregando ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="dica">Acesso restrito a operadores da rede de proteção.</p>
      </form>
    </div>
  )
}
