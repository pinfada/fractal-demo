import { Controller } from "@hotwired/stimulus"
import { gsap } from "gsap"

export default class extends Controller {
  connect() {
    this.stages = [...this.element.querySelectorAll("[data-stage]")]
    this.dial = this.element.querySelector("input")
    this.controls = this.dial.parentElement
    this.toggle = this.element.lastElementChild
    this.all = this.toggle.textContent
    this.toggle.hidden = this.controls.hidden = false
    if (!this.follow()) this.read()
  }

  follow() {
    const index = this.stages.findIndex(stage => "#" + stage.id === location.hash)
    if (index < 0 || !this.element.closest("article.note")) return false
    this.dial.value = index
    this.read()
    this.stages[index].scrollIntoView({ block: "center" })
    return true
  }

  back() { this.dial.stepDown(); this.read() }
  forward() { this.dial.stepUp(); this.read() }

  compare() {
    if (this.controls.hidden) return this.read()
    this.controls.hidden = true
    this.toggle.textContent = this.toggle.dataset.single
    this.stages.forEach(stage => { stage.hidden = false })
  }

  read() {
    this.controls.hidden = false
    this.toggle.textContent = this.all
    const index = this.dial.valueAsNumber
    const next = this.stages[index]
    this.controls.firstElementChild.disabled = index === 0
    this.controls.lastElementChild.disabled = index === this.stages.length - 1
    this.dial.setAttribute("aria-valuetext", next.dataset.stage)
    this.stages.forEach(stage => { stage.hidden = stage !== next })
    this.animation?.revert()
    if (this.current !== undefined && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.animation = gsap.from(next, { x: Math.sign(index - this.current) * 9, opacity: .24, duration: .46, ease: "power2.out", clearProps: "transform,opacity" })
    }
    this.current = index
  }

  disconnect() { this.animation?.revert() }
}
