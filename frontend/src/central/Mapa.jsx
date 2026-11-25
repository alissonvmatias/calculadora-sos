import { useEffect } from 'react'
import { Circle, CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const CORES = {
  novo: '#dc2626',
  recebido: '#ea580c',
  em_atendimento: '#ca8a04',
  viatura_enviada: '#2563eb',
  encerrado: '#64748b',
  falso_alarme: '#94a3b8',
}

const CENTRO_BRASIL = [-14.235, -51.925]

function Enquadrar({ pontos, foco }) {
  const map = useMap()
  const chave = foco ? `f${foco[0]},${foco[1]}` : pontos.map((p) => p.join()).join('|')
  useEffect(() => {
    if (foco) map.flyTo(foco, Math.max(map.getZoom(), 16), { duration: 0.8 })
    else if (pontos.length === 1) map.setView(pontos[0], 15)
    else if (pontos.length > 1) map.fitBounds(pontos, { padding: [60, 60], maxZoom: 15 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  return null
}

export default function Mapa({ ocorrencias, detalhe, selecionada, aoSelecionar }) {
  const comGps = ocorrencias.filter((o) => o.latitude != null)
  const pontos = comGps.map((o) => [o.latitude, o.longitude])
  const trajeto = detalhe?.localizacoes?.map((l) => [l.latitude, l.longitude]) ?? []
  const foco = detalhe && detalhe.latitude != null ? [detalhe.latitude, detalhe.longitude] : null

  return (
    <MapContainer center={CENTRO_BRASIL} zoom={4} className="mapa" zoomControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Enquadrar pontos={pontos} foco={foco} />

      {trajeto.length > 1 && <Polyline positions={trajeto} pathOptions={{ color: '#7c3aed', weight: 4, dashArray: '6 8' }} />}
      {foco && detalhe.precisao && (
        <Circle center={foco} radius={detalhe.precisao} pathOptions={{ color: CORES[detalhe.status], weight: 1, fillOpacity: 0.12 }} />
      )}

      {comGps.map((o) => (
        <CircleMarker
          key={o.id}
          center={[o.latitude, o.longitude]}
          radius={o.id === selecionada ? 13 : 9}
          pathOptions={{
            color: '#fff',
            weight: 3,
            fillColor: CORES[o.status],
            fillOpacity: 1,
            className: o.status === 'novo' ? 'marcador-pulsa' : '',
          }}
          eventHandlers={{ click: () => aoSelecionar(o.id) }}
        >
          <Tooltip direction="top" offset={[0, -10]}>
            <strong>{o.usuaria_nome}</strong>
            <br />
            {o.protocolo}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
