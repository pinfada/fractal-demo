import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = [
    "bar",
    "likeBtn",
    "likeIcon",
    "likesCount",
    "messagesBtn",
    "messagesCount",
    "messagesPanel"
  ]

  static values = {
    authenticated: Boolean,
    fragmentId: Number,
    likesCount: Number,
    messagesCount: Number,
    liked: Boolean
  }

  connect() {
    this.publicBoard = this.element.closest(".reading-board")
    this.french = document.documentElement.lang === "fr"
    this.hideTimeout = null
    this._csrfTokenValue = this._readCsrfToken()
    this._likeId = this._readInitialLikeId()
    this._escapeDiv = document.createElement("div")

    // Détection mobile
    this._isMobile = window.innerWidth < 768
    this._boundResize = () => { this._isMobile = window.innerWidth < 768 }
    window.addEventListener("resize", this._boundResize)

    // États pending
    this.liking = false
    this.sendingMessage = false

    // Sync UI dès le départ
    this._updateLikeUI()
    this._updateMessagesCountUI()

    // Sur mobile, la barre est toujours visible (gérée par CSS)
    // On n'a pas besoin du hover show/hide
  }

  disconnect() {
    if (this.hideTimeout) clearTimeout(this.hideTimeout)
    window.removeEventListener("resize", this._boundResize)
  }

  // ---------------------------------------------------------------------------
  // Helpers généraux
  // ---------------------------------------------------------------------------

  _readCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]')
    return meta ? meta.content : ""
  }

  _jsonHeaders(additional = {}) {
    const headers = {
      "Content-Type": "application/json"
    }
    if (this._csrfTokenValue) {
      headers["X-CSRF-Token"] = this._csrfTokenValue
    }
    return { ...headers, ...additional }
  }

  _readInitialLikeId() {
    const likeIdFromDataset = this.element.dataset.likeId
    if (!likeIdFromDataset) return null

    const parsed = parseInt(likeIdFromDataset, 10)
    return Number.isNaN(parsed) ? null : parsed
  }

  _ensureAuthenticated() {
    if (!this.authenticatedValue) {
      const access = this.element.querySelector(".board-access")
      if (access) {
        access.hidden = false
        access.querySelector("a").focus()
        return false
      }
      const login = document.getElementById("visitor-login")
      if (login instanceof HTMLFormElement) login.requestSubmit()
      else login?.click()
      return false
    }
    return true
  }

  _announce(message) {
    const status = this.element.querySelector(".board-status")
    if (status) status.textContent = message
  }

  _escapeHtml(text) {
    this._escapeDiv.textContent = text
    return this._escapeDiv.innerHTML
  }

  // ---------------------------------------------------------------------------
  // Affichage de la barre
  // ---------------------------------------------------------------------------

  showBar() {
    // Sur mobile, la barre est toujours visible via CSS
    if (this._isMobile || this.element.closest(".public-board")) return

    if (this.hasBarTarget) {
      this.barTarget.style.display = "flex"
    }
  }

  scheduleHideBar() {
    // Sur mobile, la barre reste toujours visible
    if (this._isMobile || this.element.closest(".public-board")) return

    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout)
      this.hideTimeout = null
    }

    this.hideTimeout = setTimeout(() => {
      if (this.hasBarTarget) {
        this.barTarget.style.display = "none"
      }
      if (this.hasMessagesPanelTarget) {
        this.messagesPanelTarget.style.display = "none"
      }
      this.hideTimeout = null
    }, 300)
  }

  cancelHideBar() {
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout)
      this.hideTimeout = null
    }
  }

  // ---------------------------------------------------------------------------
  // Gestion des likes (+ état pending)
  // ---------------------------------------------------------------------------

  async toggleLike(event) {
    event.stopPropagation()
    event.preventDefault()

    if (!this._ensureAuthenticated()) return
    if (!this.fragmentIdValue) {
      console.warn("[FragmentInteraction] fragmentIdValue manquant pour toggleLike")
      return
    }

    // Empêche le spam pendant qu'une requête est en cours
    if (this.liking) return

    this._announce("")
    this.liking = true
    this._setLikePending(true)

    try {
      if (this.likedValue) {
        await this._unlike()
      } else {
        await this._like()
      }
    } catch (e) {
      this._announce(this.french ? "Réaction non enregistrée. Réessayez." : "Reaction not saved. Try again.")
      console.error("[FragmentInteraction] Like error:", e)
    } finally {
      this.liking = false
      this._setLikePending(false)
    }
  }

  async _like() {
    const response = await fetch(window.appPath("/api/likes"), {
      method: "POST",
      headers: this._jsonHeaders(),
      body: JSON.stringify({ fragment_id: this.fragmentIdValue })
    })

    if (!response.ok) {
      if (this.publicBoard) throw new Error(String(response.status))
      console.warn(
        "[FragmentInteraction] Like POST failed:",
        response.status,
        response.statusText
      )
      return
    }

    const data = await response.json()
    this._likeId = data.id
    this.likedValue = true
    this.likesCountValue = data.count
    this._updateLikeUI()
  }

  async _unlike() {
    if (!this._likeId) {
      console.warn("[FragmentInteraction] Impossible de unlike: _likeId manquant")
      return
    }

    const response = await fetch(window.appPath(`/api/likes/${this._likeId}`), {
      method: "DELETE",
      headers: this._jsonHeaders()
    })

    if (!response.ok) {
      if (this.publicBoard) throw new Error(String(response.status))
      console.warn(
        "[FragmentInteraction] Like DELETE failed:",
        response.status,
        response.statusText
      )
      return
    }

    const data = await response.json()
    this.likedValue = false
    this.likesCountValue = data.count
    this._updateLikeUI()
  }

  _setLikePending(isPending) {
    if (!this.hasLikeBtnTarget) return

    this.likeBtnTarget.disabled = isPending

    // Feedback visuel (adapter avec Tailwind si tu veux)
    if (isPending) {
      this.likeBtnTarget.classList.add("opacity-50", "cursor-wait")
    } else {
      this.likeBtnTarget.classList.remove("opacity-50", "cursor-wait")
    }
  }

  _updateLikeUI() {
    if (this.publicBoard && this.hasLikeBtnTarget) this.likeBtnTarget.setAttribute("aria-pressed", String(this.likedValue))
    if (this.hasLikeIconTarget) {
      this.likeIconTarget.innerHTML = this.likedValue ? "&#9829;" : "&#9825;"
      this.likeIconTarget.style.color = this.likedValue ? "#ef4444" : ""
    }

    if (this.hasLikesCountTarget && typeof this.likesCountValue === "number") {
      this.likesCountTarget.textContent = this.likesCountValue
    }

    if (typeof this.likesCountValue === "number") {
      this.element.dataset.likesCount = String(this.likesCountValue)
    }
  }

  // ---------------------------------------------------------------------------
  // Messages (+ état pending pour l'envoi)
  // ---------------------------------------------------------------------------

  toggleMessages(event) {
    event.stopPropagation()
    event.preventDefault()

    if (!this._ensureAuthenticated()) return
    if (!this.fragmentIdValue) {
      console.warn("[FragmentInteraction] fragmentIdValue manquant pour toggleMessages")
      return
    }

    if (!this.hasMessagesPanelTarget) {
      this._createMessagesPanel()
    }

    const panel = this.messagesPanelTarget
    const isVisible = panel.style.display !== "none" && panel.style.display !== ""

    panel.style.display = isVisible ? "none" : "block"
    if (this.publicBoard) {
      this.messagesBtnTarget.setAttribute("aria-expanded", String(!isVisible))
      this.messagesBtnTarget.setAttribute("aria-controls", panel.id)
      this._announce("")
    }

    if (!isVisible) {
      this._loadMessages()
    }
  }

  async _loadMessages() {
    try {
      const response = await fetch(
        window.appPath(`/api/fragments/${this.fragmentIdValue}/messages`),
        { headers: { Accept: "application/json" } }
      )

      if (!response.ok) {
        if (this.publicBoard) throw new Error(String(response.status))
        console.warn(
          "[FragmentInteraction] Messages load failed:",
          response.status,
          response.statusText
        )
        return
      }

      const messages = await response.json()
      this._renderMessages(messages)
    } catch (e) {
      this._announce(this.french ? "Lecture des messages impossible." : "Could not load messages.")
      console.error("[FragmentInteraction] Messages load error:", e)
    }
  }

  _renderMessages(messages) {
    if (!this.hasMessagesPanelTarget) return

    const list = this.messagesPanelTarget.querySelector(".messages-list")
    if (!list) return

    if (!messages.length && this.publicBoard) {
      list.textContent = this.french ? "Aucun message pour le moment." : "No messages yet."
      return
    }
    list.innerHTML = messages
      .map((m) => {
        const author = this._escapeHtml(m.visitor_name || (this.french ? "Anonyme" : "Anonymous"))
        const content = this._escapeHtml(m.content || "")
        return `
          <div class="message-item">
            <span class="message-author">${author}</span>
            <p class="message-content">${content}</p>
          </div>
        `
      })
      .join("")
  }

  async _submitMessage(event) {
    event.preventDefault()

    if (!this._ensureAuthenticated()) return
    if (!this.fragmentIdValue) {
      console.warn("[FragmentInteraction] fragmentIdValue manquant pour _submitMessage")
      return
    }

    // Empêche le spam de clic sur "Send"
    if (this.sendingMessage) return

    if (!this.hasMessagesPanelTarget) return

    const textarea = this.messagesPanelTarget.querySelector("textarea")
    if (!textarea) return

    const content = textarea.value.trim()
    if (!content) return

    this.sendingMessage = true
    this._setMessagePending(true)

    try {
      const response = await fetch(window.appPath("/api/visitor_messages"), {
        method: "POST",
        headers: this._jsonHeaders(),
        body: JSON.stringify({ fragment_id: this.fragmentIdValue, content })
      })

      if (!response.ok) {
        if (this.publicBoard) throw new Error(String(response.status))
        console.warn(
          "[FragmentInteraction] Message submit failed:",
          response.status,
          response.statusText
        )
        return
      }

      this._announce(this.french ? "Message publié." : "Message published.")
      textarea.value = ""
      this.messagesCountValue = (this.messagesCountValue || 0) + 1
      this._updateMessagesCountUI()
      this._loadMessages()
    } catch (e) {
      this._announce(this.french ? "Envoi impossible. Votre texte est conservé ici." : "Could not send. Your text remains here.")
      console.error("[FragmentInteraction] Message submit error:", e)
    } finally {
      this.sendingMessage = false
      this._setMessagePending(false)
    }
  }

  _setMessagePending(isPending) {
    if (!this.hasMessagesPanelTarget) return

    const form = this.messagesPanelTarget.querySelector(".messages-form")
    if (!form) return

    const submitBtn = form.querySelector("button[type='submit']")
    const textarea = form.querySelector("textarea")

    if (submitBtn) {
      submitBtn.disabled = isPending
      if (isPending) {
        submitBtn.classList.add("opacity-50", "cursor-wait")
      } else {
        submitBtn.classList.remove("opacity-50", "cursor-wait")
      }
    }

    // Optionnel : on peut aussi empêcher la saisie pendant l'envoi
    if (textarea) {
      textarea.disabled = isPending
    }
  }

  _updateMessagesCountUI() {
    if (this.hasMessagesCountTarget && typeof this.messagesCountValue === "number") {
      this.messagesCountTarget.textContent = this.messagesCountValue
    }
    if (typeof this.messagesCountValue === "number") {
      this.element.dataset.messagesCount = String(this.messagesCountValue)
    }
  }

  _createMessagesPanel() {
    const panel = document.createElement("div")
    panel.className = "messages-panel"
    panel.dataset.fragmentInteractionTarget = "messagesPanel"

    const fr = document.documentElement.lang === "fr"
    panel.innerHTML = `
      <div class="messages-list"></div>
      <form class="messages-form">
        <p>${fr ? "Votre nom Google et votre message seront publics." : "Your Google name and message will be public."}</p>
        <textarea aria-label="Message" maxlength="280"
                  placeholder="${fr ? "Message (280 caractères maximum)" : "Message (280 characters maximum)"}"
                  class="messages-textarea"></textarea>
        <button type="submit" class="messages-submit">${fr ? "Envoyer" : "Send"}</button>
      </form>
    `

    if (this.publicBoard) {
      panel.id = "messages-" + this.fragmentIdValue
      panel.querySelector(".messages-form p").textContent = fr ?
        "Ce message sera public, avec votre nom si votre compte en comporte un." :
        "This message will be public, with your name if your account has one."
    }
    const form = panel.querySelector("form")
    if (form) {
      form.addEventListener("submit", (e) => this._submitMessage(e))
    }

    panel.addEventListener("mouseenter", () => this.cancelHideBar())
    panel.addEventListener("mouseleave", () => this.scheduleHideBar())

    this.element.appendChild(panel)
  }
}
