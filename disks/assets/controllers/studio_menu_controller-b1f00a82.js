import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.desktop = matchMedia("(min-width: 861px)")
    this.resize = () => { this.element.open = this.desktop.matches }
    this.resize()
    this.desktop.addEventListener("change", this.resize)
  }

  disconnect() {
    this.desktop.removeEventListener("change", this.resize)
  }
}
