import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["lead", "left"]

  connect() {
    this.edit()
  }

  edit() {
    const field = this.leadTarget
    const left = field.maxLength - field.value.length
    this.leftTarget.hidden = left > 50
    if (this.element.closest("[lang]")?.lang === "en") {
      this.leftTarget.textContent = left === 0 ? "I can continue writing below." : left + " / " + field.maxLength + " left"
      return
    }
    this.leftTarget.textContent = left === 0 ? "Je peux continuer dans la suite." : left + " / " + field.maxLength + " disponibles"
  }
}
