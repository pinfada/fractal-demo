import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["button", "file", "audio", "status", "save", "clear", "meter", "review", "captions", "transcribe"]

  connect() {
    this.english = this.element.closest("[lang]")?.lang === "en"
    if (this.fileTarget.files.length && this.url) {
      this.url = URL.createObjectURL(this.fileTarget.files[0])
      this.audioTarget.src = this.url
    }
    this.buttonTarget.hidden = !(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
  }

  stopMeter() {
    cancelAnimationFrame(this.frame)
    this.meterContext?.close().catch(() => {})
    this.meterContext = null
    if (this.hasMeterTarget) this.meterTarget.hidden = true
  }

  monitor() {
    if (!this.hasMeterTarget || !window.AudioContext) return
    const canvas = this.meterTarget
    const pen = canvas.getContext("2d")
    const context = this.meterContext = new AudioContext()
    const analyser = context.createAnalyser()
    context.createMediaStreamSource(this.stream).connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    canvas.hidden = false
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    const tick = () => {
      analyser.getByteTimeDomainData(samples)
      pen.clearRect(0, 0, canvas.width, canvas.height)
      pen.beginPath()
      pen.strokeStyle = "#d8432b"
      pen.lineWidth = 2
      for (let x = 0; x < canvas.width; x++) {
        const sample = samples[Math.floor(x * samples.length / canvas.width)]
        pen.lineTo(x, 45 + (reduced.matches ? 0 : (sample - 128) * .35))
      }
      pen.stroke()
      if (!reduced.matches) this.frame = requestAnimationFrame(tick)
    }
    tick()
  }

  resetTranscript() {
    this.request?.abort()
    if (!this.hasTranscribeTarget) return
    this.transcribeTarget.hidden = true
    this.transcribeTarget.disabled = false
    this.captionsTarget.value = ""
    this.reviewTarget.open = false
  }

  async transcribe() {
    if (this.captionsTarget.value && !confirm((this.english ? "Replace the current transcript?" : "Remplacer la transcription actuelle ?"))) return
    const body = new FormData()
    body.set("recording", this.fileTarget.files[0])
    this.request = new AbortController()
    const signal = this.request.signal
    this.transcribeTarget.disabled = this.saveTarget.disabled = true
    this.statusTarget.textContent = (this.english ? "Listening… The transcript stays on this server." : "J’écoute… La transcription reste sur ce serveur.")
    try {
      const response = await fetch(this.transcribeTarget.dataset.url, {
        method: "POST", body, signal, headers: { "X-CSRF-Token": document.querySelector("meta[name=csrf-token]")?.content || "" }
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      if (signal.aborted) return
      this.captionsTarget.value = data.cues.map(({ start, text }) =>
        String(Math.floor(start / 60)).padStart(2, "0") + ":" + (start % 60).toFixed(2).padStart(5, "0") + " " + text
      ).join("\n")
      this.reviewTarget.open = true
      this.statusTarget.textContent = (this.english ? "I review the transcript before sharing." : "Je relis avant de partager.")
      this.captionsTarget.focus()
    } catch (error) {
      if (!signal.aborted) this.statusTarget.textContent = !this.english && error.name === "Error" ? error.message : (this.english ? "Transcription is unavailable. You can still use the recording." : "Transcription indisponible. Le son reste disponible.")
    } finally {
      if (!signal.aborted) this.transcribeTarget.disabled = this.saveTarget.disabled = false
    }
  }

  disconnect() {
    if (this.request && this.hasTranscribeTarget && this.transcribeTarget.disabled) {
      this.request.abort()
      this.transcribeTarget.disabled = this.saveTarget.disabled = false
      this.statusTarget.textContent = (this.english ? "Transcription stopped. You can still use the recording." : "Transcription interrompue. Le son reste disponible.")
    }
    this.stopMeter()
    clearTimeout(this.timer)
    this.stream?.getTracks().forEach(track => track.stop())
    if (this.url) URL.revokeObjectURL(this.url)
  }

  clear() {
    this.resetTranscript()
    this.audioTarget.pause()
    this.audioTarget.removeAttribute("src")
    this.audioTarget.hidden = true
    if (this.url) URL.revokeObjectURL(this.url)
    this.fileTarget.value = ""
    this.saveTarget.disabled = this.fileTarget.required
    this.statusTarget.textContent = ""
    if (this.hasClearTarget) this.clearTarget.hidden = true
  }

  async toggle() {
    if (this.recorder?.state === "recording") {
      this.recorder.stop()
      return
    }
    this.audioTarget.pause()
    if (this.hasClearTarget) this.clearTarget.hidden = true
    this.buttonTarget.disabled = true
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!this.element.isConnected || this.element.closest("[hidden]")) return this.disconnect()
      const chunks = []
      const recorder = new MediaRecorder(this.stream)
      this.recorder = recorder
      recorder.ondataavailable = event => chunks.push(event.data)
      recorder.onstop = () => {
        this.stopMeter()
        clearTimeout(this.timer)
        this.stream.getTracks().forEach(track => track.stop())
        if (!this.element.isConnected) return
        const files = new DataTransfer()
        const type = recorder.mimeType.split(";")[0]
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm"
        files.items.add(new File(chunks, "voice." + ext, { type }))
        this.fileTarget.files = files.files
        this.fileTarget.disabled = false
        this.buttonTarget.textContent = (this.english ? "Record again" : "Recommencer")
        this.preview()
      }
      recorder.start()
      this.resetTranscript()
      try { this.monitor() } catch { this.stopMeter() }
      this.timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop()
      }, 599000)
      this.fileTarget.disabled = true
      this.saveTarget.disabled = true
      this.statusTarget.textContent = (this.english ? "Recording…" : "Enregistrement en cours…")
      this.buttonTarget.textContent = (this.english ? "Stop" : "Arrêter")
    } catch {
      this.stream?.getTracks().forEach(track => track.stop())
      this.statusTarget.textContent = (this.english ? "Microphone unavailable. Allow microphone access or upload a file." : "Micro indisponible. Autorisez le micro ou importez un fichier.")
    } finally {
      this.buttonTarget.disabled = false
    }
  }

  preview() {
    this.resetTranscript()
    const file = this.fileTarget.files[0]
    if (this.hasClearTarget) this.clearTarget.hidden = false
    if (this.url) URL.revokeObjectURL(this.url)
    this.audioTarget.hidden = true
    this.saveTarget.disabled = true
    if (!file || !file.size || file.size > 25 * 1024 * 1024) {
      this.statusTarget.textContent = (this.english ? "The file is empty or larger than 25 MB." : "Fichier vide ou supérieur à 25 Mo.")
      return
    }
    if (this.hasTranscribeTarget) this.transcribeTarget.hidden = false
    this.url = URL.createObjectURL(file)
    this.audioTarget.src = this.url
    this.audioTarget.hidden = false
    this.saveTarget.disabled = false
    this.statusTarget.textContent = (this.english ? "Listen before saving." : "Écoutez avant de sauvegarder.")
  }
}
