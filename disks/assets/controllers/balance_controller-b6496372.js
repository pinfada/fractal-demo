import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.range = this.element.querySelector("input")
    this.path = this.element.querySelector("path")
    this.draw()
  }

  draw() {
    const depth = 10 + this.range.valueAsNumber * 8
    this.path.setAttribute("d", "M0 10 H75 C190 10 220 " + depth + " 300 " + depth + " S410 10 525 10 H600")
    this.range.setAttribute("aria-valuetext", this.range.value.replace(".", ",") + " sur 5")
  }
}
