import { Controller } from "@hotwired/stimulus"

const clock = time => Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0")

export default class extends Controller {
  connect() {
    this.video = this.element.querySelector("video")
    this.time = this.element.querySelector(".film-time")
    this.button = this.element.querySelector("button")
    if (!this.video.error) {
      this.button.hidden = false
      this.update()
    }
  }

  toggle() {
    if (this.video.paused) {
      this.video.play().catch(error => {
        if (error.name !== "AbortError") this.fallback()
      })
    } else this.video.pause()
  }

  play() {
    const article = this.element.closest(".note,.passage")
    article?.querySelector("audio")?.pause()
    this.update()
  }

  update() {
    const { play, resume, replay } = this.button.dataset
    const label = this.video.ended ? replay : !this.video.paused ? "Pause" : this.video.currentTime ? resume : play
    if (this.button.textContent !== label) this.button.textContent = label
    if (!Number.isFinite(this.video.duration)) return
    const stamp = clock(this.video.currentTime) + " / " + clock(this.video.duration)
    if (stamp !== this.time.textContent) this.time.textContent = stamp
    this.element.style.setProperty("--played", (100 * this.video.currentTime / this.video.duration) + "%")
  }

  fallback() {
    this.button.hidden = true
    this.video.controls = true
  }

  disconnect() { this.video.pause() }
}
