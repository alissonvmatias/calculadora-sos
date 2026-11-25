// Som de alerta da central (gerado na hora, sem arquivo de áudio).
// Navegadores só liberam som depois de um clique, por isso existe o botão "Ativar som".
export class Alarme {
  constructor() {
    this.ctx = null
    this.repetir = null
  }

  ativar() {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    this.ctx = this.ctx || new Ctx()
    this.ctx.resume()
  }

  tocar() {
    if (!this.ctx) return
    const t0 = this.ctx.currentTime
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator()
      const ganho = this.ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = i % 2 ? 660 : 880
      const inicio = t0 + i * 0.22
      ganho.gain.setValueAtTime(0.0001, inicio)
      ganho.gain.exponentialRampToValueAtTime(0.18, inicio + 0.02)
      ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.18)
      osc.connect(ganho).connect(this.ctx.destination)
      osc.start(inicio)
      osc.stop(inicio + 0.2)
    }
  }

  /** Mantém o alarme tocando a cada 6 s enquanto houver alerta não confirmado. */
  manter(ligado) {
    if (ligado && !this.repetir) {
      this.repetir = setInterval(() => this.tocar(), 6000)
    } else if (!ligado && this.repetir) {
      this.parar()
    }
  }

  parar() {
    clearInterval(this.repetir)
    this.repetir = null
  }
}
