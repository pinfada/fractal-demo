import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  reset() {
    this.element.querySelector("[role=status]").hidden = true
    const button = this.element.querySelector("[type=submit]")
    button.disabled = false
    if (button.dataset.originalLabel) button.value = button.dataset.originalLabel
  }

  start() {
    this.element.querySelector("[role=status]").hidden = false
    const button = this.element.querySelector("[type=submit]")
    button.disabled = true
    button.dataset.originalLabel = button.value
    if (button.dataset.disableWith) button.value = button.dataset.disableWith
  }
}
