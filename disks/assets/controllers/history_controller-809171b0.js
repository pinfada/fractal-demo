import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["label", "link"]

  slide({ target }) {
    const through = JSON.parse(target.dataset.dates)[target.value]
    this.labelTarget.value = JSON.parse(target.dataset.labels)[target.value]
    target.setAttribute("aria-valuetext", this.labelTarget.value)
    const link = new URL(this.linkTarget.href)
    link.searchParams.set("through", through)
    this.linkTarget.href = link
    for (const list of document.querySelectorAll("main .entries")) {
      for (const row of list.querySelectorAll("[data-date]")) {
        row.hidden = row.dataset.date > through
      }
      const heading = list.previousElementSibling
      heading.hidden = !list.querySelector(".entry:not([hidden])")
      const year = document.querySelector('nav a[href="#' + heading.id + '"]')
      if (year) year.hidden = heading.hidden
    }
  }
}
