import { Controller } from "@hotwired/stimulus"

const stages = ["prepare", "linux", "rails", "render", "ready"]

export default class extends Controller {
  connect() {
    this.button = this.element.querySelector("button")
    this.label = this.button.textContent
    this.button.setAttribute("aria-expanded", "false")
    this.boot = this.element.querySelector(".boot")
    this.output = this.boot.querySelector("output")
    this.time = this.boot.querySelector("time")
    this.labels = JSON.parse(this.output.dataset.labels)
    this.receive = event => {
      if (event.source !== this.frame?.contentWindow || event.origin !== this.origin || event.data?.type !== "zi-demo") return
      const stage = stages.indexOf(event.data.stage)
      if (stage >= 0) this.report(stage)
      if (stage === stages.length - 1 || event.data.stage === "diagnostic") this.inspect()
    }
  }

  toggle() {
    if (this.frame) return this.close()
    const frame = this.frame = document.createElement("iframe")
    frame.title = this.element.dataset.name
    frame.referrerPolicy = "no-referrer"
    frame.sandbox = "allow-scripts allow-same-origin allow-forms"
    frame.allow = "cross-origin-isolated; fullscreen"
    frame.src = this.element.querySelector("a").href
    this.button.textContent = this.button.dataset.stop
    this.button.setAttribute("aria-expanded", "true")
    if (this.element.dataset.local === "true") {
      this.origin = new URL(frame.src).origin
      window.addEventListener("message", this.receive)
      this.start = performance.now()
      this.boot.hidden = false
      this.boot.querySelector("button").hidden = false
      this.element.classList.add("booting")
      frame.inert = true
      this.report(0)
      this.clock = setInterval(() => this.tick(), 500)
      this.timeout = setTimeout(() => this.inspect(), 8000)
    }
    this.element.append(frame)
    this.element.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })
  }

  tick() {
    const seconds = Math.floor((performance.now() - this.start) / 1000)
    this.time.dateTime = "PT" + seconds + "S"
    this.time.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
  }

  report(index) {
    clearTimeout(this.timeout)
    this.output.textContent = this.labels[index]
    this.boot.style.setProperty("--phase", (index + 1) / stages.length)
    this.tick()
  }

  inspect() {
    clearInterval(this.clock)
    clearTimeout(this.timeout)
    window.removeEventListener("message", this.receive)
    this.frame.inert = false
    this.element.classList.remove("booting")
    this.boot.hidden = true
  }

  close() {
    if (!this.frame) return
    this.inspect()
    this.frame.remove()
    this.frame = null
    this.button.textContent = this.label
    this.button.setAttribute("aria-expanded", "false")
  }

  disconnect() { this.close() }
}
