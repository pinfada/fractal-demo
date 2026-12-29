import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["slider", "track", "elapsed", "control"]

  connect() {
    this.controlTarget.hidden = false
    this.measure()
  }

  measure() {
    const seconds = this.sliderTarget.valueAsNumber
    this.elapsedTarget.value = seconds + " s"
    this.sliderTarget.setAttribute("aria-valuetext", this.elapsedTarget.value)
    for (const track of this.trackTargets) {
      const duration = Number(track.dataset.seconds)
      track.style.setProperty("--elapsed", Math.min(seconds, duration) / this.sliderTarget.max * 100 + "%")
      track.style.setProperty("--total", duration / this.sliderTarget.max * 100 + "%")
      track.classList.toggle("finished", seconds >= duration)
    }
  }
}
