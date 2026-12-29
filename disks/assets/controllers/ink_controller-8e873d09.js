import { Controller } from "@hotwired/stimulus"
import { gsap } from "gsap"

export default class extends Controller {
  static targets = ["controls", "dial"]

  connect() {
    this.controlsTarget.hidden = false
    this.motion = matchMedia("(prefers-reduced-motion: reduce)")
    this.reset = () => this.animation?.revert()
    this.motion.addEventListener("change", this.reset)

    const title = this.element.querySelector(".cover-title")
    if (title && !this.motion.matches) {
      this.animation = gsap.timeline()
        .from(title.querySelectorAll("h1 > span"), {
          x: i => i ? -18 : 14, opacity: 0.55, duration: 0.64,
          stagger: 0.09, ease: "power3.out", clearProps: "transform,opacity"
        })
    }
  }

  slide() {
    this.choose({ currentTarget: this.controlsTarget.querySelectorAll("button")[this.dialTarget.valueAsNumber] })
  }

  choose({ currentTarget }) {
    if (this.hasDialTarget) {
      this.dialTarget.value = ["before","both","now"].indexOf(currentTarget.dataset.mode)
      this.dialTarget.setAttribute("aria-valuetext", currentTarget.textContent.trim())
    }
    const mode = currentTarget.dataset.mode
    if (this.element.dataset.reading === mode) return
    this.reset()
    const lines = [...this.element.querySelectorAll("h1 > span, .comparison .old, .comparison .new, .versions > .prose")]
    const positions = lines.map(line => line.getBoundingClientRect())
    const previous = this.controlsTarget.querySelector('[aria-pressed="true"]')
    this.element.dataset.reading = mode
    for (const button of this.controlsTarget.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button === currentTarget))
    }
    if (this.motion.matches) return

    const marker = currentTarget.querySelector(".indicator")
    this.animation = gsap.timeline({ defaults: { ease: "power3.out", duration: 0.48 } })
    if (!this.hasDialTarget) this.animation.from(marker, {
      x: previous.offsetLeft - currentTarget.offsetLeft,
      scaleX: previous.offsetWidth / currentTarget.offsetWidth,
      transformOrigin: "left", clearProps: "transform,transformOrigin"
    }, 0)
    lines.forEach((line, i) => {
      const after = line.getBoundingClientRect()
      if (!after.width) return
      const before = positions[i]
      this.animation.from(line, {
        x: before.width ? before.left - after.left : (i ? -14 : 14),
        y: before.width ? before.top - after.top : 0,
        opacity: before.width ? 1 : 0,
        clearProps: "transform,opacity"
      }, 0)
    })
  }

  disconnect() {
    this.motion.removeEventListener("change", this.reset)
    this.reset()
  }
}
