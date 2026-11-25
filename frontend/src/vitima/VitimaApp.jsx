import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { apagarTudo, lerConfig } from './armazenamento.js'
import { retomar } from './sos.js'
import Cadastro from './Cadastro.jsx'
import Calculadora from './Calculadora.jsx'
import './vitima.css'

export default function VitimaApp() {
  const [config, setConfig] = useState(lerConfig)

  useEffect(() => {
    document.title = 'Calculadora'
    if (!config) return
    retomar()
    // Se o cadastro deixou de existir no servidor (ex.: banco reiniciado), refaz a configuração.
    api('/usuarias/eu', { headers: { 'X-Dispositivo': config.token } }).catch((e) => {
      if (e.status === 401) {
        apagarTudo()
        setConfig(null)
      }
    })
  }, [config])

  if (!config) return <Cadastro aoConcluir={setConfig} />
  return <Calculadora config={config} aoAlterarConfig={setConfig} />
}
