import { Controller } from "@hotwired/stimulus"

// Private by construction: two unnamed fields, no form, network or storage.
export default class extends Controller {
  static targets = ["before", "after", "original", "current", "responses"]

  connect() {
    this.update = () => {
      const first = this.beforeTarget.value.trim()
      const last = this.afterTarget.value.trim()
      this.originalTarget.textContent = first
      this.currentTarget.textContent = last
      this.responsesTarget.hidden = !first || !last
    }
    if (this.hasResponsesTarget) {
      this.element.addEventListener("input", this.update)
      this.update()
    }
  }

  clear(event) {
    for (const field of [...this.beforeTargets, ...this.afterTargets]) field.value = ""
    if (this.hasResponsesTarget) this.update()
    if (event?.type === "click") this.afterTarget.closest("details").querySelector("summary").focus()
  }

  disconnect() {
    this.element.removeEventListener("input", this.update)
  }
}
