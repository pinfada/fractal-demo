import { Controller } from "@hotwired/stimulus"
import { gsap } from "gsap"

export default class extends Controller {
  static targets = ["panel", "controls", "number", "reel"]

  connect() {
    this.stage = this.element.querySelector(".stage")
    this.index = 0
    if (!this.hasControlsTarget) return
    this.controlsTarget.hidden = false
    this.reelTarget.hidden = false
    this.buttons = [...this.reelTarget.querySelectorAll("button")]
    this.meter = this.controlsTarget.querySelector(".meter i")
    this.meter.style.width = 100 / this.panelTargets.length + "%"
    this.touch = event => {
      const touch = event.changedTouches[0]
      if (event.type === "touchstart") this.start = event.target.closest("input,button") ? null : touch
      else if (this.start) {
        const dx = touch.clientX - this.start.clientX
        if (Math.abs(dx) > Math.max(60, Math.abs(touch.clientY - this.start.clientY) * 2)) this.move(dx > 0 ? -1 : 1)
        this.start = null
      }
    }
    for (const type of ["touchstart", "touchend"]) this.stage.addEventListener(type, this.touch, { passive: true })
  }

  select({ currentTarget }) {
    const distance = Number(currentTarget.dataset.index) - this.index
    if (distance) this.move(distance)
  }

  previous() { this.move(-1) }
  next() { this.move(1) }

  move(dir) {
    const panels = this.panelTargets
    this.stage.querySelector('[data-mode=both]')?.click()
    panels[this.index].hidden = true
    this.index = (this.index + dir + panels.length) % panels.length
    const panel = panels[this.index]
    panel.hidden = false
    this.stage.dataset.frame = this.index
    this.buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(this.index === i)))
    this.numberTarget.textContent = String(this.index + 1).padStart(2, "0")
    this.meter.style.transform = "translateX(" + this.index * 100 + "%)"
    this.animation?.revert()
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.animation = gsap.from(panel.children, { opacity: 0, x: Math.sign(dir) * 22, duration: 0.55, stagger: 0.055, ease: "power3.out", clearProps: "transform,opacity" })
    }
  }

  disconnect() {
    this.animation?.revert()
    for (const type of ["touchstart", "touchend"]) this.stage.removeEventListener(type, this.touch)
  }
}
