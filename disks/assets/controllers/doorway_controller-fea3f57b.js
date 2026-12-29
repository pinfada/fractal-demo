import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    if (location.hash === "#circle" && this.element.matches(".circle-settings[open]")) this.reveal()
  }

  reveal() {
    cancelAnimationFrame(this.frame)
    if (!this.element.open) return
    this.frame = requestAnimationFrame(() => {
      const box = this.element.getBoundingClientRect()
      if (!box.height || (box.top >= 0 && box.bottom <= innerHeight)) return
      this.element.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      })
    })
  }

  disconnect() { cancelAnimationFrame(this.frame) }
}
