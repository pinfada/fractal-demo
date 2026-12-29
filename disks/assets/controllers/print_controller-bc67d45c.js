import { Controller } from "@hotwired/stimulus"

// The slug seeds the same drawing in the index, on the note and in related links.
export default class extends Controller {
  static values = { key: String }

  connect() {
    this.observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      this.observer.disconnect()
      this.paint()
    }, { rootMargin: "160px" })
    this.observer.observe(this.element)
  }

  disconnect() { this.observer.disconnect() }

  paint() {
    const canvas = this.element.querySelector("canvas")
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    let seed = 5381
    for (const c of this.keyValue) seed = Math.imul(33, seed) ^ c.charCodeAt(0)
    const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const frequency = 2 + Math.floor(random() * 4)
    const shift = random() * 6
    const palette = [["#ff6234","#678aff"],["#62eedb","#477afa"],["#bb86ff","#ef5476"],["#ffbd64","#ff5d43"],["#508dff","#92d8ff"]]
    const inks = palette[Math.floor(random() * palette.length)]
    ctx.resetTransform()
    ctx.clearRect(0,0,600,320)
    ctx.translate(300,160)
    ctx.rotate((random()-0.5)*0.84)
    ctx.scale(1.38,1)
    ctx.globalCompositeOperation = "lighter"
    for (let side = 0; side < 2; side++) {
      ctx.strokeStyle = inks[side]
      for (let j = 0; j < 104; j++) {
        const u = j/103 - 0.5
        ctx.globalAlpha = 0.13 + random()*0.22
        ctx.lineWidth = 0.75
        ctx.beginPath()
        for (let i = 0; i <= 192; i++) {
          const t = Math.PI * i/96
          const a = t*frequency + u*2 + shift + side*1.6
          const radius = 85 + 24*Math.sin(a) + 54*u*Math.cos(t*2+shift)
          ctx.lineTo(Math.cos(t)*radius + side*40-20, Math.sin(t)*radius + 18*Math.cos(a+t))
        }
        ctx.closePath()
        ctx.stroke()
      }
    }
    canvas.hidden = false
  }
}
