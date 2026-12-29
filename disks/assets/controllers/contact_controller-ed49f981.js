import { Controller } from "@hotwired/stimulus"

// Controleur Stimulus pour generer un lien mailto a partir de values
export default class extends Controller {
  static values = {
    user: String,
    domain: String,
    subject: String,
    body: String
  }

  open(event) {
    // Permet d'appeler open() manuellement sans event si necessaire
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault()
    }

    const email = this.buildEmail()
    if (!email) return

    const url = this.buildMailtoUrl(email)
    window.location.href = url
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  buildEmail() {
    if (!this.hasUserValue || !this.hasDomainValue) {
      this.logConfigError("Missing userValue or domainValue")
      return null
    }

    const user = (this.userValue || "").trim()
    const domain = (this.domainValue || "").trim()

    if (!user || !domain) {
      this.logConfigError("Empty userValue or domainValue")
      return null
    }

    return `${user}@${domain}`
  }

  buildMailtoUrl(email) {
    const params = new URLSearchParams()

    if (this.hasSubjectValue) {
      const subject = (this.subjectValue || "").trim()
      if (subject) params.append("subject", subject)
    }

    if (this.hasBodyValue) {
      const body = (this.bodyValue || "").trim()
      if (body) params.append("body", body)
    }

    const queryString = params.toString()
    return queryString ? `mailto:${email}?${queryString}` : `mailto:${email}`
  }

  logConfigError(message) {
    if (typeof console !== "undefined" && console.error) {
      console.error(`[MailtoController] ${message}`, {
        hasUserValue: this.hasUserValue,
        hasDomainValue: this.hasDomainValue,
        userValue: this.userValue,
        domainValue: this.domainValue
      })
    }
  }
}
