import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["name"]

  connect() {
    this.label = this.nameTarget.textContent
  }

  select(event) {
    this.nameTarget.textContent = event.target.files[0]?.name || this.label
  }
}
