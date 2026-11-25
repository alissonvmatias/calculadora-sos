// Motor da calculadora: funciona de verdade, sem eval().
// `bruto` guarda exatamente os dígitos digitados (inclusive zeros à esquerda),
// usado para reconhecer o código SOS ao apertar "=".

export const OPERADORES = ['+', '−', '×', '÷']
const MAX_DIGITOS = 15

export const estadoInicial = {
  tokens: [], // ex.: ['12', '+', '3']
  atual: '0', // número sendo digitado (formato JS: "-12.5")
  expressao: '', // linha de cima do visor
  avaliado: false,
  erro: false,
  bruto: '',
}

const ehOperador = (t) => OPERADORES.includes(t)

function arredondar(n) {
  return Number.isFinite(n) ? Number(n.toPrecision(12)) : n
}

export function avaliar(tokens) {
  if (!tokens.length) return 0
  // 1ª passada: × e ÷
  const pilha = [Number(tokens[0])]
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]
    const n = Number(tokens[i + 1])
    if (op === '×') pilha[pilha.length - 1] *= n
    else if (op === '÷') pilha[pilha.length - 1] = n === 0 ? NaN : pilha[pilha.length - 1] / n
    else pilha.push(op, n)
  }
  // 2ª passada: + e −
  let total = pilha[0]
  for (let i = 1; i < pilha.length; i += 2) {
    total = pilha[i] === '+' ? total + pilha[i + 1] : total - pilha[i + 1]
  }
  return arredondar(total)
}

export function formatarNumero(n) {
  if (!Number.isFinite(n)) return 'Erro'
  const abs = Math.abs(n)
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
    return n.toExponential(6).replace('.', ',').replace('e+', 'e')
  }
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 10 })
}

export function formatarEntrada(atual) {
  if (atual === '' || atual === '-') return atual || '0'
  const negativo = atual.startsWith('-')
  const [int, dec] = (negativo ? atual.slice(1) : atual).split('.')
  const intFmt = Number(int || '0').toLocaleString('pt-BR', { maximumFractionDigits: 0 })
  return (negativo ? '-' : '') + intFmt + (dec !== undefined ? ',' + dec : '')
}

function textoExpressao(tokens) {
  return tokens.map((t) => (ehOperador(t) ? ` ${t} ` : formatarNumero(Number(t)))).join('')
}

function base(e) {
  return e.erro ? estadoInicial : e
}

export function digito(e, d) {
  e = base(e)
  if (e.avaliado) return { ...estadoInicial, atual: d, bruto: d }
  const digitos = e.atual.replace(/[-.]/g, '').length
  if (e.atual !== '' && digitos >= MAX_DIGITOS) return e
  const atual = e.atual === '0' ? d : e.atual === '-0' ? '-' + d : e.atual + d
  return { ...e, atual, bruto: e.bruto === null ? null : e.bruto + d }
}

export function virgula(e) {
  e = base(e)
  if (e.avaliado) return { ...estadoInicial, atual: '0.', bruto: null }
  if (e.atual.includes('.')) return e
  return { ...e, atual: (e.atual === '' ? '0' : e.atual) + '.', bruto: null }
}

export function operador(e, op) {
  e = base(e)
  if (e.atual === '' && e.tokens.length) {
    // trocou de ideia: substitui o último operador
    return { ...e, tokens: [...e.tokens.slice(0, -1), op], expressao: textoExpressao([...e.tokens.slice(0, -1), op]) }
  }
  const tokens = [...(e.avaliado ? [] : e.tokens), String(Number(e.atual || '0')), op]
  return { ...e, tokens, atual: '', avaliado: false, expressao: textoExpressao(tokens), bruto: '' }
}

/** Retorna { estado, sequencia } — `sequencia` é o que foi digitado, se for só dígitos. */
export function igual(e) {
  e = base(e)
  const sequencia = !e.tokens.length && e.bruto && /^\d+$/.test(e.bruto) ? e.bruto : null
  let tokens = [...e.tokens]
  if (e.atual !== '') tokens.push(String(Number(e.atual)))
  if (ehOperador(tokens[tokens.length - 1])) tokens = tokens.slice(0, -1)
  if (!tokens.length) return { estado: e, sequencia }

  const resultado = avaliar(tokens)
  const conta = textoExpressao(tokens)
  if (!Number.isFinite(resultado)) {
    return { estado: { ...estadoInicial, erro: true, expressao: conta + ' =' }, sequencia, conta: null }
  }
  return {
    estado: { ...estadoInicial, atual: String(resultado), expressao: conta + ' =', avaliado: true, bruto: null },
    sequencia,
    conta: tokens.length > 1 ? { conta, resultado: formatarNumero(resultado) } : null,
  }
}

export function limpar(e) {
  if (!e.erro && e.atual !== '' && e.atual !== '0' && !e.avaliado) {
    return { ...e, atual: e.tokens.length ? '' : '0', bruto: '' } // C: só o número atual
  }
  return estadoInicial // AC
}

export function apagar(e) {
  e = base(e)
  if (e.avaliado) return e
  if (e.atual === '' || e.atual === '0') return e
  const atual = e.atual.slice(0, -1)
  const fim = atual === '' || atual === '-' ? (e.tokens.length ? '' : '0') : atual
  return { ...e, atual: fim, bruto: e.bruto ? e.bruto.slice(0, -1) : e.bruto }
}

export function inverterSinal(e) {
  e = base(e)
  if (e.atual === '' || e.atual === '0') return e
  const atual = e.atual.startsWith('-') ? e.atual.slice(1) : '-' + e.atual
  return { ...e, atual, avaliado: false, tokens: e.avaliado ? [] : e.tokens, expressao: e.avaliado ? '' : e.expressao, bruto: null }
}

export function porcentagem(e) {
  e = base(e)
  if (e.atual === '') return e
  const n = Number(e.atual)
  // Como nas calculadoras de celular: 200 + 10% = 200 + 20
  const anterior = e.tokens.length >= 2 ? Number(e.tokens[e.tokens.length - 2]) : null
  const op = e.tokens[e.tokens.length - 1]
  const valor = anterior !== null && (op === '+' || op === '−') ? (anterior * n) / 100 : n / 100
  return { ...e, atual: String(arredondar(valor)), avaliado: false, bruto: null }
}

export function textoLimpar(e) {
  return !e.erro && e.atual !== '' && e.atual !== '0' && !e.avaliado ? 'C' : 'AC'
}
