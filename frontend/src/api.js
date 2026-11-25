// Cliente HTTP simples para a API FastAPI.
export class ErroApi extends Error {
  constructor(mensagem, status) {
    super(mensagem)
    this.status = status
  }
}

export async function api(caminho, { metodo = 'GET', corpo, headers = {} } = {}) {
  let resposta
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  } catch {
    throw new ErroApi('Sem conexão com o servidor', 0)
  }
  const texto = await resposta.text()
  const dados = texto ? JSON.parse(texto) : null
  if (!resposta.ok) {
    let msg = dados?.detail
    if (Array.isArray(msg)) msg = 'Confira os campos preenchidos'
    throw new ErroApi(msg || `Erro ${resposta.status}`, resposta.status)
  }
  return dados
}
