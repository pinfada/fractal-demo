import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.events = new AbortController()
    const options = { signal: this.events.signal }
    const closeOutside = event => {
      if (!this.element.contains(event.target)) this.element.open = false
    }
    document.addEventListener("click", closeOutside, options)
    document.addEventListener("focusin", closeOutside, options)
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && this.element.open) {
        this.element.open = false
        this.element.querySelector("summary").focus()
      }
    }, options)
  }

  disconnect() {
    this.events.abort()
  }
}
