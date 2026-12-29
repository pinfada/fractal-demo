import { Controller } from "@hotwired/stimulus"

let started = false
const sources = {
  "chatgpt.com": "ChatGPT", "chat.openai.com": "ChatGPT", "perplexity.ai": "Perplexity",
  "claude.ai": "Claude", "gemini.google.com": "Gemini", "copilot.microsoft.com": "Copilot",
  "bing.com": "Bing", "google.com": "Google", "google.fr": "Google"
}

export default class extends Controller {
  async connect() {
    if (started || navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return
    started = true
    const endpoint = this.element.dataset.endpoint
    const token = document.querySelector("meta[name=csrf-token]")?.content
    const count = signal => {
      if (!document.querySelector("[data-controller~=vitals]")) return
      fetch(endpoint, { method: "POST", keepalive: true, referrerPolicy: "origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": token || "" },
        body: JSON.stringify({ signal }) }).catch(() => {})
    }
    const host = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, "")
    if (Object.hasOwn(sources, host)) count(sources[host])
    try {
      const { onLCP, onINP, onCLS } = await import("web-vitals")
      const observe = ({ name, rating }) => count(name + "-" + rating)
      onLCP(observe)
      onINP(observe)
      onCLS(observe)
    } catch { /* Reading does not depend on measurements. */ }
  }
}
