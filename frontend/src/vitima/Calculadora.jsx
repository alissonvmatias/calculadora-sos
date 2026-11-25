import { useEffect, useRef, useState } from 'react'
import * as calc from './calculo.js'
import { codigoConfere, gravarHistorico, lerHistorico } from './armazenamento.js'
import { acionarSOS, observar } from './sos.js'
import Painel from './Painel.jsx'

const TECLAS = [
  ['limpar', '±', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['⌫', '0', ',', '='],
]

export default function Calculadora({ config, aoAlterarConfig }) {
  const [estado, setEstado] = useState(calc.estadoInicial)
  const [historico, setHistorico] = useState(lerHistorico)
  const [situacao, setSituacao] = useState({ estado: 'nenhum' })
  const [painelAberto, setPainelAberto] = useState(false)
  const pressionar = useRef(null)

  useEffect(() => observar(setSituacao), [])

  async function apertar(tecla) {
    if (/^\d$/.test(tecla)) return setEstado((e) => calc.digito(e, tecla))
    if (calc.OPERADORES.includes(tecla)) return setEstado((e) => calc.operador(e, tecla))
    if (tecla === ',') return setEstado(calc.virgula)
    if (tecla === '±') return setEstado(calc.inverterSinal)
    if (tecla === '%') return setEstado(calc.porcentagem)
    if (tecla === '⌫') return setEstado(calc.apagar)
    if (tecla === 'limpar') return setEstado(calc.limpar)
    if (tecla === '=') {
      const { estado: novo, sequencia, conta } = calc.igual(estado)
      setEstado(novo)
      if (conta) {
        const h = [{ ...conta, em: Date.now() }, ...historico]
        setHistorico(h)
        gravarHistorico(h)
      }
      // O visor se comporta como uma conta normal; o SOS acontece em segundo plano.
      if (sequencia && (await codigoConfere(sequencia, config))) acionarSOS()
    }
  }

  // Teclado físico (útil para demonstrar no computador)
  useEffect(() => {
    const mapa = { '*': '×', x: '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'limpar', ',': ',', '.': ',', '%': '%' }
    const aoTeclar = (ev) => {
      if (painelAberto) return
      const t = /^\d$/.test(ev.key) ? ev.key : mapa[ev.key]
      if (t) {
        ev.preventDefault()
        apertar(t)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  })

  // Segurar o dedo no visor abre o histórico (e, com o código, a área protegida).
  const iniciarToque = () => {
    pressionar.current = setTimeout(() => setPainelAberto(true), 700)
  }
  const cancelarToque = () => clearTimeout(pressionar.current)

  const texto = estado.erro ? 'Erro' : estado.atual === '' ? calc.formatarEntrada(estado.tokens.at(-2) ?? '0') : calc.formatarEntrada(estado.atual)
  const tamanho = texto.length > 12 ? 'pequeno' : texto.length > 8 ? 'medio' : ''

  return (
    <div className="calc">
      <div
        className="calc-visor"
        onPointerDown={iniciarToque}
        onPointerUp={cancelarToque}
        onPointerLeave={cancelarToque}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className={`calc-ponto ${situacao.estado}`} aria-hidden="true" />
        <div className="calc-expressao">{estado.expressao || ' '}</div>
        <div className={`calc-numero ${tamanho}`}>{texto}</div>
      </div>

      <div className="calc-teclado">
        {TECLAS.flat().map((t) => {
          const classe = calc.OPERADORES.includes(t) || t === '=' ? 'op' : ['limpar', '±', '%'].includes(t) ? 'fn' : ''
          const ativo = calc.OPERADORES.includes(t) && estado.atual === '' && estado.tokens.at(-1) === t
          return (
            <button
              key={t}
              className={`calc-tecla ${classe} ${ativo ? 'ativo' : ''}`}
              onClick={() => apertar(t)}
              aria-label={t === 'limpar' ? 'Limpar' : t === '⌫' ? 'Apagar' : t}
            >
              {t === 'limpar' ? calc.textoLimpar(estado) : t}
            </button>
          )
        })}
      </div>

      {painelAberto && (
        <Painel
          config={config}
          historico={historico}
          situacao={situacao}
          aoLimparHistorico={() => {
            setHistorico([])
            gravarHistorico([])
          }}
          aoAlterarConfig={aoAlterarConfig}
          aoFechar={() => setPainelAberto(false)}
        />
      )}
    </div>
  )
}
