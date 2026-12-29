import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["edition", "index"]

  connect() {
    if (location.hash === "#discovery") this.element.open = true
    this.refresh()
  }

  refresh() {
    this.editionTargets.forEach(edition => {
      const field = name => edition.querySelector('[data-field="' + name + '"]')
      const text = input => input.value.trim().replace(/\s+/gu, " ") || input.placeholder
      const title = text(field("title"))
      const description = text(field("description"))
      edition.querySelector("[data-count]").textContent =
        this.indexTarget.checked ? title.length + " caractères · " + description.length + " pour la description" : "Référencement désactivé"
      edition.querySelector("[data-headline]").textContent = title + " · Ziyourmind"
      edition.querySelector("[data-excerpt]").textContent = description
    })
  }
}
