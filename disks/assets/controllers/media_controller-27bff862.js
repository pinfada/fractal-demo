import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["images", "movie", "gallery", "player", "clearMovie", "status", "cover", "sourceName", "modelName"]

  connect() {
    this.english = this.element.closest("[lang]")?.lang === "en"
    this.urls = []
    this.files = Array.from(this.imagesTarget.files)
    this.renderPhotos()
    if (this.movieTarget.files.length) this.movie()
  }

  disconnect() {
    this.urls.forEach(url => URL.revokeObjectURL(url))
    if (this.video) URL.revokeObjectURL(this.video)
    if (this.thumbnail) URL.revokeObjectURL(this.thumbnail)
  }

  model(event) {
    this.modelNameTarget.textContent = event.target.files[0]?.name || ""
  }

  async source(event) {
    const input = event.target
    const file = input.files[0]
    this.sourceNameTarget.textContent = file?.name || ""
    this.coverTarget.hidden = true
    if (this.thumbnail) URL.revokeObjectURL(this.thumbnail)
    if (!file || file.size > 100 * 1024 ** 2) return
    // Some SketchUp archives contain an uncompressed PNG thumbnail near the header.
    const bytes = new Uint8Array(await file.slice(0, 2 * 1024 ** 2).arrayBuffer())
    if (input.files[0] !== file || bytes.length < 32) return
    const view = new DataView(bytes.buffer)
    for (let i = 32; i < Math.min(bytes.length - 24, 4096); i++) {
      if (view.getUint32(i) !== 0x89504e47 || view.getUint32(i + 4) !== 0x0d0a1a0a) continue
      if (view.getUint32(i + 16) > 2048 || view.getUint32(i + 20) > 2048) return
      for (let j = i + 8; j + 12 <= bytes.length;) {
        const end = j + 12 + view.getUint32(j)
        if (end > bytes.length) return
        if (view.getUint32(j + 4) === 0x49454e44) {
          this.coverFile = new File([bytes.slice(i, end)], "maquette.png", { type: "image/png" })
          this.thumbnail = URL.createObjectURL(this.coverFile)
          const image = this.coverTarget.querySelector("img")
          image.src = this.thumbnail
          try {
            await image.decode()
            if (input.files[0] === file) this.coverTarget.hidden = false
          } catch { /* Optional thumbnail unavailable. */ }
          return
        }
        j = end
      }
    }
  }

  addCover() {
    if (this.files.length >= 6) {
      this.statusTarget.textContent = "Six photos maximum."
      return
    }
    this.files.push(this.coverFile)
    this.coverTarget.hidden = true
    this.renderPhotos()
    this.statusTarget.textContent = "Aperçu ajouté aux photos."
  }

  hover(event) {
    if (event.dataTransfer.types.includes("Files")) {
      event.preventDefault()
      event.dataTransfer.dropEffect = "copy"
    }
  }

  drop(event) {
    event.preventDefault()
    const files = Array.from(event.dataTransfer.files)
    if (!files.length) return
    if (this.hasCoverTarget && files.every(file => /\.(skp|glb)$/i.test(file))) {
      this.coverTarget.closest("details").open = true
      for (const file of files) {
        const name = /\.skp$/i.test(file.name) ? "sketchup_source" : "model_3d"
        const field = this.element.querySelector('#fragment_' + name)
        const transfer = new DataTransfer()
        transfer.items.add(file)
        field.files = transfer.files
        field.dispatchEvent(new Event("change", { bubbles: true }))
      }
      return
    }
    const field = files.length === 1 && files[0].type.startsWith("video/") ? this.movieTarget :
      files.length === 1 && files[0].type.startsWith("audio/") ? this.element.querySelector("[data-recorder-target=file]") : this.imagesTarget
    if (field.disabled) return
    field.files = event.dataTransfer.files
    field.dispatchEvent(new Event("change", { bubbles: true }))
  }

  images() {
    const next = Array.from(this.imagesTarget.files)
    const valid = next.every(f => ["image/jpeg", "image/png", "image/webp"].includes(f.type) && f.size && f.size <= 10 * 1024 ** 2)
    if (valid && next.length + this.files.length <= 6) {
      this.files.push(...next)
      this.statusTarget.textContent = ""
    } else {
      this.statusTarget.textContent = (this.english ? "Choose up to six JPEG, PNG or WebP images, 10 MB each." : "Sélection refusée. Six images maximum, en JPEG, PNG ou WebP, 10 Mo chacune.")
    }
    this.renderPhotos()
  }

  renderPhotos() {
    this.urls.forEach(url => URL.revokeObjectURL(url))
    this.urls = []
    const transfer = new DataTransfer()
    this.galleryTarget.replaceChildren()
    this.files.forEach((file, i) => {
      transfer.items.add(file)
      const image = new Image()
      image.src = URL.createObjectURL(file)
      this.urls.push(image.src)
      image.alt = (this.english ? "Preview " : "Aperçu ") + (i + 1)
      const remove = document.createElement("button")
      remove.type = "button"
      remove.append(image, (this.english ? "Remove" : "Retirer"))
      remove.onclick = () => {
        this.files.splice(i, 1)
        this.renderPhotos()
        this.statusTarget.textContent = ""
      }
      this.galleryTarget.append(remove)
    })
    this.imagesTarget.files = transfer.files
  }

  movie() {
    const file = this.movieTarget.files[0]
    if (!file || !file.type.startsWith("video/") || !file.size || file.size > 100 * 1024 ** 2) {
      this.clearMovie()
      this.statusTarget.textContent = (this.english ? "Choose a video up to 100 MB." : "Choisissez une vidéo de 100 Mo maximum.")
      return
    }
    this.statusTarget.textContent = ""
    if (this.video) URL.revokeObjectURL(this.video)
    this.video = URL.createObjectURL(file)
    this.playerTarget.src = this.video
    this.playerTarget.hidden = this.clearMovieTarget.hidden = false
  }

  clearMovie() {
    this.playerTarget.pause()
    this.playerTarget.removeAttribute("src")
    if (this.video) URL.revokeObjectURL(this.video)
    this.movieTarget.value = ""
    this.playerTarget.hidden = this.clearMovieTarget.hidden = true
  }
}
