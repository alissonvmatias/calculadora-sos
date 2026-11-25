import { useState } from 'react'
import { api } from '../api.js'
import { gravarConfig, protegerCodigo } from './armazenamento.js'
import { pedirPermissaoLocalizacao } from './sos.js'

const vazio = { nome: '', telefone: '', endereco: '', contato_nome: '', contato_telefone: '' }

export function mascaraTelefone(v) {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function validarCodigo(codigo, confirmacao) {
  if (!/^\d{4,8}$/.test(codigo)) return 'O código deve ter de 4 a 8 números.'
  if (/^(\d)\1+$/.test(codigo)) return 'Evite números repetidos (ex.: 1111). Escolha algo que só você saiba.'
  if ('0123456789'.includes(codigo) || '9876543210'.includes(codigo))
    return 'Evite sequências (ex.: 1234). Alguém pode digitar por acaso.'
  if (codigo !== confirmacao) return 'Os dois códigos não são iguais.'
  return null
}

export function CamposDados({ dados, setDados, mostrarContato = true }) {
  const campo = (nome) => ({
    value: dados[nome],
    onChange: (e) =>
      setDados({ ...dados, [nome]: nome.includes('telefone') ? mascaraTelefone(e.target.value) : e.target.value }),
  })
  return (
    <>
      <label className="cad-campo">
        Nome completo
        <input autoComplete="name" {...campo('nome')} />
      </label>
      <label className="cad-campo">
        Telefone
        <input type="tel" inputMode="tel" autoComplete="tel" placeholder="(81) 99999-9999" {...campo('telefone')} />
      </label>
      <label className="cad-campo">
        Endereço
        <textarea rows={2} autoComplete="street-address" placeholder="Rua, número, bairro, cidade" {...campo('endereco')} />
      </label>
      {mostrarContato && (
        <>
          <p className="cad-sub">Contato de confiança (opcional)</p>
          <label className="cad-campo">
            Nome
            <input {...campo('contato_nome')} />
          </label>
          <label className="cad-campo">
            Telefone
            <input type="tel" inputMode="tel" {...campo('contato_telefone')} />
          </label>
        </>
      )}
    </>
  )
}

export default function Cadastro({ aoConcluir }) {
  const [passo, setPasso] = useState(0)
  const [dados, setDados] = useState(vazio)
  const [codigo, setCodigo] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [config, setConfig] = useState(null)
  const [permissao, setPermissao] = useState(null)

  function avancarDados(e) {
    e.preventDefault()
    if (dados.nome.trim().length < 2) return setErro('Informe seu nome.')
    if (dados.telefone.replace(/\D/g, '').length < 10) return setErro('Informe um telefone com DDD.')
    if (dados.endereco.trim().length < 5) return setErro('Informe seu endereço.')
    setErro('')
    setPasso(2)
  }

  async function concluirCodigo(e) {
    e.preventDefault()
    const problema = validarCodigo(codigo, confirmacao)
    if (problema) return setErro(problema)
    setErro('')
    setEnviando(true)
    try {
      const r = await api('/usuarias', { metodo: 'POST', corpo: dados })
      const nova = { token: r.token_dispositivo, usuariaId: r.usuaria.id, ...(await protegerCodigo(codigo)) }
      gravarConfig(nova)
      setConfig(nova)
      setPasso(3)
    } catch (err) {
      setErro(err.message)
    } finally {
      setEnviando(false)
    }
  }

  async function permitir() {
    setPermissao('pedindo')
    setPermissao(await pedirPermissaoLocalizacao())
  }

  return (
    <div className="cad">
      <div className="cad-progresso">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={i <= passo ? 'feito' : ''} />
        ))}
      </div>

      {passo === 0 && (
        <section className="cad-tela">
          <h1>Configuração inicial</h1>
          <p>
            Este aplicativo funciona como uma <strong>calculadora comum</strong>. Por trás dela existe um botão de
            emergência secreto.
          </p>
          <p>
            Ao digitar o seu <strong>código</strong> e apertar <strong>=</strong>, um pedido de ajuda é enviado em
            silêncio com seus dados e sua localização para a central de atendimento.
          </p>
          <p className="cad-nota">
            Esta configuração é feita só uma vez. Depois dela, o app mostra apenas a calculadora.
          </p>
          <button className="cad-botao" onClick={() => setPasso(1)}>
            Começar
          </button>
        </section>
      )}

      {passo === 1 && (
        <form className="cad-tela" onSubmit={avancarDados}>
          <h1>Seus dados</h1>
          <p className="cad-nota">Enviados automaticamente no pedido de ajuda, para você não precisar falar nada.</p>
          <CamposDados dados={dados} setDados={setDados} />
          {erro && <p className="cad-erro">{erro}</p>}
          <button className="cad-botao">Continuar</button>
        </form>
      )}

      {passo === 2 && (
        <form className="cad-tela" onSubmit={concluirCodigo}>
          <h1>Código de emergência</h1>
          <p>
            Escolha de 4 a 8 números. Na calculadora, digite esse número e aperte <strong>=</strong> para pedir ajuda.
          </p>
          <label className="cad-campo">
            Código
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label className="cad-campo">
            Repita o código
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          {erro && <p className="cad-erro">{erro}</p>}
          <button className="cad-botao" disabled={enviando}>
            {enviando ? 'Salvando…' : 'Salvar'}
          </button>
          <button type="button" className="cad-voltar" onClick={() => setPasso(1)}>
            Voltar
          </button>
        </form>
      )}

      {passo === 3 && (
        <section className="cad-tela">
          <h1>Localização</h1>
          <p>
            Para a ajuda chegar até você, o app precisa da sua localização <strong>no momento do pedido</strong>.
            Permita agora, assim nada aparece na tela na hora da emergência.
          </p>
          {permissao === 'permitida' && <p className="cad-ok">Localização permitida.</p>}
          {permissao === 'negada' && (
            <p className="cad-erro">
              Localização bloqueada. Libere nas configurações do navegador. Mesmo sem ela, o endereço cadastrado será
              enviado.
            </p>
          )}
          {(permissao === 'erro' || permissao === 'indisponivel') && (
            <p className="cad-erro">Não foi possível obter a localização agora. O endereço cadastrado será enviado.</p>
          )}
          {permissao !== 'permitida' && (
            <button className="cad-botao" onClick={permitir} disabled={permissao === 'pedindo'}>
              {permissao === 'pedindo' ? 'Aguardando…' : 'Permitir localização'}
            </button>
          )}
          <button className={permissao === 'permitida' ? 'cad-botao' : 'cad-voltar'} onClick={() => setPasso(4)}>
            Continuar
          </button>
        </section>
      )}

      {passo === 4 && (
        <section className="cad-tela">
          <h1>Tudo pronto</h1>
          <ol className="cad-lista">
            <li>
              Em perigo, abra a calculadora, digite seu código e aperte <strong>=</strong>. Nada muda na tela.
            </li>
            <li>
              Um <strong>pontinho discreto</strong> no canto do visor indica que o pedido foi enviado.
            </li>
            <li>
              Para ver o andamento ou mudar seus dados, <strong>segure o dedo no visor</strong> e toque em ⋯ (vai pedir
              o código).
            </li>
            <li>
              Dica: adicione este site à tela inicial. O ícone e o nome serão de <strong>Calculadora</strong>.
            </li>
          </ol>
          <button className="cad-botao" onClick={() => aoConcluir(config)}>
            Abrir calculadora
          </button>
        </section>
      )}
    </div>
  )
}
