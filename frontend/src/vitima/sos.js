// Acionamento silencioso: fila de envio (funciona mesmo com internet instável),
// rastreamento de GPS e consulta do andamento na central.
import { api } from '../api.js'
import { gravarAtivo, gravarFila, lerAtivo, lerConfig, lerFila, novoId } from './armazenamento.js'

const ouvintes = new Set()
let ultimaPosicao = null // { latitude, longitude, precisao, em }
let ultimaEnviada = null // { latitude, longitude, em }
let idRastreio = null
let timerFila = null
let timerStatus = null
let enviandoFila = false

export function observar(fn) {
  ouvintes.add(fn)
  fn(situacao())
  return () => ouvintes.delete(fn)
}

function avisar() {
  const s = situacao()
  ouvintes.forEach((fn) => fn(s))
}

/** 'nenhum' | 'pendente' (na fila) | 'enviado' | 'recebido' (central confirmou) | 'encerrado' */
export function situacao() {
  const ativo = lerAtivo()
  if (lerFila().length) return { estado: 'pendente', ativo }
  if (!ativo) return { estado: 'nenhum', ativo: null }
  if (ativo.status && !ativo.status.ativo) return { estado: 'encerrado', ativo }
  const recebido = ativo.status?.etapas?.find((e) => e.chave === 'recebido')?.concluida
  return { estado: recebido ? 'recebido' : 'enviado', ativo }
}

const cabecalho = () => ({ 'X-Dispositivo': lerConfig()?.token })

function posicaoRecente() {
  if (ultimaPosicao && Date.now() - ultimaPosicao.em < 2 * 60 * 1000) {
    const { latitude, longitude, precisao } = ultimaPosicao
    return { latitude, longitude, precisao }
  }
  return null
}

function distanciaMetros(a, b) {
  const R = 6371000
  const rad = (g) => (g * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Chamado quando a usuária digita o código e aperta "=". Não espera nada: tudo em segundo plano. */
export function acionarSOS() {
  const fila = lerFila()
  fila.push({ id_local: novoId(), acionado_em: new Date().toISOString(), posicao: posicaoRecente() })
  gravarFila(fila)
  avisar()
  iniciarRastreamento()
  processarFila()
}

export async function processarFila() {
  if (enviandoFila) return
  enviandoFila = true
  clearTimeout(timerFila)
  try {
    let fila = lerFila()
    while (fila.length) {
      const item = fila[0]
      if (!item.posicao) item.posicao = posicaoRecente()
      const status = await api('/sos', { metodo: 'POST', corpo: item, headers: cabecalho() })
      gravarAtivo({ id: status.id, protocolo: status.protocolo, status })
      fila = lerFila().slice(1)
      gravarFila(fila)
      avisar()
      if (ultimaPosicao && !item.posicao) enviarPosicao(true)
    }
    iniciarConsultaStatus()
  } catch {
    // Sem internet ou servidor fora: tenta de novo em alguns segundos.
    timerFila = setTimeout(processarFila, 4000)
  } finally {
    enviandoFila = false
  }
}

async function enviarPosicao(forcar = false) {
  const ativo = lerAtivo()
  if (!ativo || !ultimaPosicao || ativo.status?.ativo === false) return
  const agora = Date.now()
  if (!forcar && ultimaEnviada) {
    const tempo = agora - ultimaEnviada.em
    const moveu = distanciaMetros(ultimaEnviada, ultimaPosicao)
    if (tempo < 10000 || (moveu < 15 && tempo < 30000)) return
  }
  const { latitude, longitude, precisao } = ultimaPosicao
  ultimaEnviada = { latitude, longitude, em: agora }
  try {
    const status = await api(`/sos/${ativo.id}/localizacao`, {
      metodo: 'POST',
      corpo: { latitude, longitude, precisao },
      headers: cabecalho(),
    })
    gravarAtivo({ ...ativo, status })
    avisar()
    if (!status.ativo) pararRastreamento()
  } catch {
    ultimaEnviada = null
  }
}

export function iniciarRastreamento() {
  if (idRastreio !== null || !navigator.geolocation) return
  idRastreio = navigator.geolocation.watchPosition(
    (p) => {
      ultimaPosicao = {
        latitude: p.coords.latitude,
        longitude: p.coords.longitude,
        precisao: p.coords.accuracy,
        em: Date.now(),
      }
      enviarPosicao()
    },
    () => {},
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
  )
}

function pararRastreamento() {
  if (idRastreio !== null) navigator.geolocation.clearWatch(idRastreio)
  idRastreio = null
}

async function consultarStatus() {
  const ativo = lerAtivo()
  if (!ativo) return
  try {
    const status = await api(`/sos/${ativo.id}`, { headers: cabecalho() })
    gravarAtivo({ ...ativo, status })
    avisar()
    if (!status.ativo) {
      pararRastreamento()
      clearInterval(timerStatus)
      timerStatus = null
    }
  } catch {
    /* tenta na próxima */
  }
}

function iniciarConsultaStatus() {
  if (timerStatus) return
  consultarStatus()
  timerStatus = setInterval(consultarStatus, 6000)
}

/** Ao abrir o app: retoma envios pendentes e o acompanhamento de um SOS em andamento. */
let retomado = false
export function retomar() {
  if (retomado) return
  retomado = true
  if (lerFila().length) {
    iniciarRastreamento()
    processarFila()
  }
  const ativo = lerAtivo()
  if (ativo && ativo.status?.ativo !== false) {
    iniciarRastreamento()
    iniciarConsultaStatus()
  }
  window.addEventListener('online', processarFila)
}

export function esquecerUltimo() {
  const s = situacao()
  if (s.estado === 'encerrado') {
    gravarAtivo(null)
    avisar()
  }
}

/** Pede a permissão de localização com antecedência (no cadastro), não na hora do perigo. */
export function pedirPermissaoLocalizacao() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve('indisponivel')
    navigator.geolocation.getCurrentPosition(
      () => resolve('permitida'),
      (erro) => resolve(erro.code === 1 ? 'negada' : 'erro'),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  })
}
