import { Controller } from "@hotwired/stimulus"

// Controleur Stimulus pour la lecture audio + animation de barres "equalizer"
export default class extends Controller {
  static targets = ["bars"]
  static values = { url: String }

  connect() {
    this.playing = false
    this.audioContext = null
    this.source = null
    this.audioBuffer = null
    this.animationFrameId = null
  }

  disconnect() {
    // On s'assure d'arreter proprement la lecture et l'animation
    this.stop()
    if (this.audioContext) {
      // On ferme le contexte audio pour liberer les ressources
      this.audioContext.close().catch((error) => {
        if (console && console.warn) {
          console.warn("[AudioPlayer] Erreur lors de la fermeture de l'AudioContext", error)
        }
      }).finally(() => {
        this.audioContext = null
      })
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  canUseAudio() {
    return (
      typeof window !== "undefined" &&
      (window.AudioContext || window.webkitAudioContext) &&
      typeof fetch === "function"
    )
  }

  async ensureAudioContext() {
    if (!this.canUseAudio()) {
      console.error("[AudioPlayer] Web Audio API non supportee dans ce navigateur")
      return null
    }

    if (!this.audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      this.audioContext = new AudioCtx()
    }

    // Gestion des autoplay policies : on resume si necessaire
    if (this.audioContext.state === "suspended") {
      try {
        await this.audioContext.resume()
      } catch (error) {
        console.error("[AudioPlayer] Impossible de reprendre l'AudioContext", error)
        return null
      }
    }

    return this.audioContext
  }

  async loadBufferIfNeeded() {
    if (this.audioBuffer) return this.audioBuffer

    if (!this.urlValue) {
      console.error("[AudioPlayer] urlValue manquant pour charger l'audio")
      return null
    }

    try {
      const response = await fetch(this.urlValue)
      if (!response.ok) {
        console.error("[AudioPlayer] Echec du chargement audio :", response.status, response.statusText)
        return null
      }
      const arrayBuffer = await response.arrayBuffer()
      this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer)
      return this.audioBuffer
    } catch (error) {
      console.error("[AudioPlayer] Erreur lors du chargement/decodage audio", error)
      return null
    }
  }

  // ---------------------------------------------------------------------------
  // Lecture audio
  // ---------------------------------------------------------------------------

  async play() {
    // Toggle simple play/pause
    if (this.playing) {
      this.stop()
      return
    }

    if (!this.urlValue) {
      console.error("[AudioPlayer] Aucun URL audio fourni (urlValue)")
      return
    }

    const audioContext = await this.ensureAudioContext()
    if (!audioContext) return

    const buffer = await this.loadBufferIfNeeded()
    if (!buffer) return

    // Par securite, on stoppe une source existante
    if (this.source) {
      try {
        this.source.stop()
      } catch (_) {}
      this.source = null
    }

    const source = audioContext.createBufferSource()
    source.buffer = buffer
    source.connect(audioContext.destination)

    source.onended = () => {
      this.playing = false
      this.stopAnimationLoop()
    }

    try {
      source.start()
      this.source = source
      this.playing = true
      this.startAnimationLoop()
    } catch (error) {
      console.error("[AudioPlayer] Echec du demarrage de la lecture", error)
      this.playing = false
      this.stopAnimationLoop()
    }
  }

  stop() {
    if (this.source) {
      try {
        this.source.stop()
      } catch (error) {
        if (console && console.warn) {
          console.warn("[AudioPlayer] Erreur lors de l'arret de la source audio", error)
        }
      }
      this.source = null
    }
    this.playing = false
    this.stopAnimationLoop()
    this.resetBars()
  }

  // ---------------------------------------------------------------------------
  // Animation des barres
  // ---------------------------------------------------------------------------

  startAnimationLoop() {
    if (!this.hasBarsTarget) return
    if (this.animationFrameId) return // boucle deja active

    const animate = () => {
      if (!this.playing || !this.hasBarsTarget) {
        this.stopAnimationLoop()
        return
      }

      const bars = this.barsTarget.children
      const barsArray = Array.from(bars)

      // Animation simple: hauteur pseudo-aleatoire (placeholder visuel)
      barsArray.forEach((bar) => {
        const height = 20 + Math.random() * 80 // entre 20% et 100%
        bar.style.height = `${height}%`
        bar.style.transition = "height 0.15s ease"
      })

      this.animationFrameId = window.requestAnimationFrame(animate)
    }

    this.animationFrameId = window.requestAnimationFrame(animate)
  }

  stopAnimationLoop() {
    if (this.animationFrameId) {
      window.cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }
  }

  resetBars() {
    if (!this.hasBarsTarget) return

    const bars = Array.from(this.barsTarget.children)
    bars.forEach((bar) => {
      const height = 30
      bar.style.height = `${height}%`
      bar.style.transition = "height 0.2s ease"
    })
  }
}
