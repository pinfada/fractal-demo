import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["art", "number", "name"]

  connect() {
    this.element.querySelector("button").disabled = false
    this.scene = 0
    this.draw()
  }

  next() {
    this.scene = (this.scene + 1) % 4
    this.draw()
  }

  draw() {
    const n = this.scene
    this.numberTarget.textContent = "0" + (n + 1)
    const names = document.documentElement.lang === "fr"
      ? ["Résonance", "Marée", "Orbite", "Éclosion"]
      : ["Resonance", "Tidal fold", "Orbit", "Bloom"]
    this.nameTarget.textContent = names[n]
    const ctx = this.artTarget.getContext("2d")
    const { sin, cos, PI } = Math
    ctx.clearRect(0, 0, 900, 800)
    ctx.save()
    ctx.translate(450, 395)
    ctx.rotate(-0.49)
    ctx.globalCompositeOperation = "lighter"
    for (let j = 0; j < 172; j++) {
      const t = j / 172 * 2 * PI
      ctx.beginPath()
      for (let k = 0; k <= 220; k++) {
        const a = k / 220 * 2 * PI
        const r = 225 + 114 * cos(a) + 32 * sin((n + 2) * t + 2 * a)
        const z = 132 * sin(a) + 82 * sin((n + 2) * t + 0.6)
        const x = r * cos(t)
        const y = r * sin(t) * 0.72 + z * 0.69
        ctx.lineTo(x * 1.09, y)
      }
      const grad = ctx.createLinearGradient(-260, -200, 230, 290)
      grad.addColorStop(0, "rgba(146,255,203,.71)")
      grad.addColorStop(.55, "rgba(71,195,182,.47)")
      grad.addColorStop(1, "rgba(107,128,255,.55)")
      ctx.strokeStyle = grad
      ctx.lineWidth = 1.15
      ctx.stroke()
    }
    ctx.restore()
  }
}
