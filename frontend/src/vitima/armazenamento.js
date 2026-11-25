// Dados guardados no próprio celular (localStorage).
// O código SOS nunca é guardado em texto puro: só o hash com "sal".

const CHAVES = {
  config: 'calc.cfg',
  fila: 'calc.fila',
  ativo: 'calc.atual',
  historico: 'calc.hist',
}

function ler(chave, padrao) {
  try {
    const v = localStorage.getItem(chave)
    return v ? JSON.parse(v) : padrao
  } catch {
    return padrao
  }
}

function gravar(chave, valor) {
  if (valor === null || valor === undefined) localStorage.removeItem(chave)
  else localStorage.setItem(chave, JSON.stringify(valor))
}

export const lerConfig = () => ler(CHAVES.config, null)
export const gravarConfig = (c) => gravar(CHAVES.config, c)
export const lerFila = () => ler(CHAVES.fila, [])
export const gravarFila = (f) => gravar(CHAVES.fila, f)
export const lerAtivo = () => ler(CHAVES.ativo, null)
export const gravarAtivo = (a) => gravar(CHAVES.ativo, a)
export const lerHistorico = () => ler(CHAVES.historico, [])
export const gravarHistorico = (h) => gravar(CHAVES.historico, h.slice(0, 50))

export function apagarTudo() {
  Object.values(CHAVES).forEach((k) => localStorage.removeItem(k))
}

export function novoId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

function hexAleatorio(bytes = 16) {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function hash(texto) {
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Fallback para http sem HTTPS (só em testes locais na rede): FNV-1a.
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return 'fnv' + h.toString(16)
}

export async function protegerCodigo(codigo) {
  const sal = hexAleatorio()
  return { sal, codigoHash: await hash(sal + codigo) }
}

export async function codigoConfere(codigo, config) {
  if (!config?.codigoHash) return false
  return (await hash(config.sal + codigo)) === config.codigoHash
}
