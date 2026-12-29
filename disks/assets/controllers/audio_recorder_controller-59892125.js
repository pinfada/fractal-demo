import { Controller } from "@hotwired/stimulus"
import { DirectUpload } from "@rails/activestorage"

// Controleur Stimulus pour l'enregistrement audio + upload ActiveStorage
export default class extends Controller {
  static targets = ["button", "status", "fileInput"]
  static values = { url: String }

  connect() {
    this.recording = false
    this.isUploading = false
    this.mediaRecorder = null
    this.chunks = []
    this.stream = null
  }

  disconnect() {
    // On s'assure de liberer les ressources si le controleur est detruit
    this.stopRecordingSafely()
  }

  // ---------------------------------------------------------------------------
  // Helpers d'etat & UI
  // ---------------------------------------------------------------------------

  canRecordAudio() {
    return (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function" &&
      typeof window !== "undefined" &&
      typeof window.MediaRecorder !== "undefined"
    )
  }

  updateStatus(text) {
    if (this.hasStatusTarget) {
      this.statusTarget.textContent = text
    }
  }

  updateButton(recording) {
    if (!this.hasButtonTarget) return
    if (recording) {
      this.buttonTarget.textContent = "stop recording"
      this.buttonTarget.classList.add("text-red-400")
      this.buttonTarget.disabled = false
    } else {
      this.buttonTarget.textContent = "record"
      this.buttonTarget.classList.remove("text-red-400")
      this.buttonTarget.disabled = false
    }
  }

  setButtonBusy(isBusy) {
    if (!this.hasButtonTarget) return
    this.buttonTarget.disabled = isBusy
  }

  stopRecordingSafely() {
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
        this.mediaRecorder.stop()
      }
    } catch (error) {
      if (console && console.warn) {
        console.warn("[AudioRecorder] Erreur lors de l'arret du MediaRecorder", error)
      }
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop())
      this.stream = null
    }
    this.recording = false
    this.mediaRecorder = null
    this.chunks = []
  }

  // ---------------------------------------------------------------------------
  // Logique principale
  // ---------------------------------------------------------------------------

  async toggle() {
    // On evite le spam pendant un upload
    if (this.isUploading) return

    if (this.recording) {
      this.stop()
    } else {
      await this.start()
    }
  }

  async start() {
    if (!this.canRecordAudio()) {
      this.updateStatus("recording not supported in this browser")
      return
    }
    if (this.recording) return

    this.setButtonBusy(true)
    this.updateStatus("requesting microphone access...")

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      this.stream = stream
      this.chunks = []

      const mimeType = this.supportedMimeType()
      let options = {}
      if (mimeType) {
        options = { mimeType }
      }

      try {
        this.mediaRecorder = new MediaRecorder(stream, options)
      } catch (error) {
        // Si le mimeType choisi ne fonctionne pas, on tente sans option
        if (console && console.warn) {
          console.warn("[AudioRecorder] MediaRecorder avec mimeType a echoue, tentative sans option", error)
        }
        this.mediaRecorder = new MediaRecorder(stream)
      }

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data)
        }
      }

      this.mediaRecorder.onstop = () => {
        // Construction du blob final
        const type = this.mediaRecorder && this.mediaRecorder.mimeType
          ? this.mediaRecorder.mimeType
          : mimeType || "audio/webm"
        const blob = new Blob(this.chunks, { type })

        // On arrete le flux microphone
        if (this.stream) {
          this.stream.getTracks().forEach((track) => track.stop())
          this.stream = null
        }
        this.recording = false
        this.mediaRecorder = null

        this.updateStatus("processing...")
        this.uploadBlob(blob)
      }

      this.mediaRecorder.start()
      this.recording = true
      this.setButtonBusy(false)
      this.updateButton(true)
      this.updateStatus("recording...")
    } catch (error) {
      if (error && error.name === "NotAllowedError") {
        this.updateStatus("microphone access denied")
      } else {
        this.updateStatus("unable to start recording")
      }
      if (console && console.error) {
        console.error("[AudioRecorder] Erreur lors du demarrage de l'enregistrement", error)
      }
      this.setButtonBusy(false)
      this.recording = false
      this.updateButton(false)
    }
  }

  stop() {
    if (!this.recording) return
    this.stopRecordingSafely()
    this.updateButton(false)
    this.updateStatus("processing...")
  }

  uploadBlob(blob) {
    if (!this.urlValue) {
      this.updateStatus("upload URL not configured")
      if (console && console.error) {
        console.error("[AudioRecorder] urlValue manquant pour DirectUpload")
      }
      return
    }
    if (!this.hasFileInputTarget) {
      this.updateStatus("file input target missing")
      if (console && console.error) {
        console.error("[AudioRecorder] fileInputTarget manquant pour affecter signed_id")
      }
      return
    }

    this.isUploading = true
    this.setButtonBusy(true)
    this.updateStatus("uploading...")

    const fileName = `recording-${Date.now()}.webm`
    const fileType = blob.type || "audio/webm"
    const file = new File([blob], fileName, { type: fileType })

    const upload = new DirectUpload(file, this.urlValue)

    upload.create((error, uploadedBlob) => {
      this.isUploading = false
      this.setButtonBusy(false)

      if (error) {
        this.updateStatus("upload failed")
        if (console && console.error) {
          console.error("[AudioRecorder] Erreur d'upload ActiveStorage", error)
        }
        this.updateButton(false)
      } else {
        this.fileInputTarget.value = uploadedBlob.signed_id
        this.updateStatus("uploaded")
        this.updateButton(false)
      }
    })
  }

  supportedMimeType() {
    const types = ["audio/webm", "audio/ogg", "audio/mp4"]
    if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
      return ""
    }
    return types.find((t) => window.MediaRecorder.isTypeSupported(t)) || ""
  }
}
