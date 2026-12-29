import { Controller } from "@hotwired/stimulus"

const clock = seconds => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0")

export default class extends Controller {
  connect() {
    const find = selector => this.element.querySelector(selector)
    this.audio = find("audio")
    this.canvas = find("canvas")
    this.player = find(".listening")
    this.settings = find(".sound-settings")
    this.hint = find(".cue-time")
    this.button = find("[data-play]")
    this.speaker = find("[data-unmute]")
    this.muteLabel = this.speaker.textContent
    this.level = find(".sound-options input")
    this.position = find(".record-track input")
    this.elapsed = find("[data-time]")
    this.total = find("[data-duration]")
    this.status = find("[role=status]")
    this.cues = [...this.element.querySelectorAll("[data-start]")]
    this.events = new AbortController()
    const on = (name, fn) => this.audio.addEventListener(name, fn, { signal: this.events.signal })
    on("loadedmetadata", () => this.load())
    on("durationchange", () => this.ready(this.audio.duration))
    on("play", () => {
      this.revealSettings()
      this.element.closest(".note,.passage")?.querySelector("video")?.pause()
    })
    const options = { signal: this.events.signal }
    this.position.addEventListener("pointermove", event => {
      if (!this.duration) return
      const box = this.position.getBoundingClientRect()
      const x = Math.max(0, Math.min(box.width, event.clientX - box.left))
      this.hint.style.left = Math.max(32, Math.min(box.width - 32, x)) + "px"
      this.hint.textContent = clock(this.duration * x / box.width)
      this.hint.hidden = false
    }, options)
    for (const name of ["pointerleave", "pointercancel", "pointerup"]) {
      this.position.addEventListener(name, () => { this.hint.hidden = true }, options)
    }
    this.settings.addEventListener("toggle", () => { this.adjusted = true }, options)
    on("error", () => this.fallback())
    on("volumechange", () => this.sound())
    for (const name of ["play", "playing", "pause", "ended", "seeked", "timeupdate"]) on(name, () => this.update())
    this.motion = matchMedia("(prefers-reduced-motion: reduce)")
    this.observer = new ResizeObserver(() => this.draw())
    this.observer.observe(this.position)
    if (this.audio.error) this.fallback()
    else if (this.audio.readyState) this.load()
  }

  disconnect() {
    this.events.abort()
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    this.frame = null
    this.audio.pause()
  }

  fallback() {
    this.failed = true
    this.player.hidden = true
    this.audio.hidden = false
    this.status.textContent = this.status.dataset.error
  }

  ready(duration) {
    if (!Number.isFinite(duration) || duration <= 0 || this.failed) return
    this.duration = duration
    this.position.max = duration
    this.total.textContent = clock(duration)
    this.audio.hidden = true
    this.player.hidden = this.canvas.hidden = false
    this.sound()
    this.update()
  }

  toggle() {
    if (this.audio.paused) this.audio.play().catch(error => {
      if (error.name !== "AbortError" && !this.events.signal.aborted) this.fallback()
    })
    else this.audio.pause()
  }

  seek(event) {
    this.audio.currentTime = Number(event.currentTarget.dataset.start)
    if (this.audio.paused) this.toggle()
    this.update()
  }

  revealSettings() {
    if (!this.adjusted) this.settings.open = true
  }

  scrub() {
    this.revealSettings()
    this.audio.currentTime = this.position.valueAsNumber
    this.update()
  }

  speed(event) {
    this.audio.playbackRate = Number(event.currentTarget.value)
  }

  mute() {
    if (!this.audio.volume) {
      this.audio.volume = this.lastVolume || 1
      this.audio.muted = false
    } else this.audio.muted = !this.audio.muted
    this.sound()
  }

  volume() {
    if (this.audio.volume) this.lastVolume = this.audio.volume
    const requested = this.level.valueAsNumber / 100
    this.audio.volume = requested
    this.audio.muted = requested === 0
    // Some mobile browsers reserve volume for the hardware buttons.
    if (Math.abs(this.audio.volume - requested) > .01) this.level.hidden = true
    this.sound()
  }

  sound() {
    const silent = this.audio.muted || !this.audio.volume
    this.level.value = silent ? 0 : Math.round(this.audio.volume * 100)
    this.level.setAttribute("aria-valuetext", this.level.value + " %")
    this.speaker.textContent = silent ? this.speaker.dataset.unmute : this.muteLabel
  }

  async load() {
    const signal = this.events.signal
    this.ready(this.audio.duration)
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 600) return
    try {
      const response = await fetch(this.audio.src, { signal })
      if (!response.ok || +response.headers.get("content-length") > 26214400) return
      const context = new OfflineAudioContext(1, 1, 16000)
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      if (signal.aborted) return
      const samples = buffer.getChannelData(0)
      const step = Math.max(1, Math.ceil(samples.length / 640))
      const peaks = []
      for (let i = 0; i < samples.length; i += step) {
        let peak = 0
        for (const sample of samples.subarray(i, i + step)) peak = Math.max(peak, Math.abs(sample))
        peaks.push(peak)
      }
      const max = Math.max(.001, ...peaks)
      this.peaks = peaks.map(value => value / max)
      this.ready(buffer.duration)
      this.draw()
    } catch {
      // If decoding fails, keep the seek line or native streaming controls.
    }
  }

  update() {
    const time = this.audio.currentTime
    const active = this.audio.ended || (this.audio.paused && !time) ? null : this.cues.findLast(cue => +cue.dataset.start <= time)
    if (active !== this.active) {
      this.active?.removeAttribute("aria-current")
      active?.setAttribute("aria-current", "true")
      this.active = active
    }
    if (!this.duration || this.failed) return
    const { play, resume, replay } = this.button.dataset
    const label = this.audio.ended ? replay : !this.audio.paused ? "Pause" : time ? resume : play
    if (this.button.textContent !== label) this.button.textContent = label
    this.position.value = time
    const elapsed = clock(time)
    if (this.elapsed.textContent !== elapsed) this.elapsed.textContent = elapsed
    this.position.setAttribute("aria-valuetext", elapsed + " / " + this.total.textContent)
    this.paint()
  }

  // Cache a continuous path from the recording. Only the played portion changes colour.
  draw() {
    const width = this.position.clientWidth
    if (!width || !this.duration) return
    const height = this.position.clientHeight
    const scale = Math.min(3, devicePixelRatio || 1)
    this.canvas.width = width * scale
    this.canvas.height = height * scale
    this.ctx = this.canvas.getContext("2d")
    this.ctx.scale(scale, scale)
    this.width = width
    this.height = height
    const path = this.path = new Path2D()
    const mid = height / 2
    path.moveTo(0, mid)
    if (this.peaks) {
      const count = Math.min(this.peaks.length, Math.max(1, Math.floor(width / 4)))
      for (let i = 0; i < count; i++) {
        const a = Math.floor(i * this.peaks.length / count)
        const b = Math.floor((i + 1) * this.peaks.length / count)
        const amplitude = Math.max(...this.peaks.slice(a, b)) * mid * .9
        const pitch = width / count
        const y = mid + (i % 2 ? -1 : 1) * amplitude * 1.24
        path.bezierCurveTo(i * pitch, y, (i + 1) * pitch, y, (i + 1) * pitch, mid)
      }
    } else path.lineTo(width, mid)
    this.paint()
  }

  paint() {
    if (!this.path || this.failed) return
    const { ctx, width, height, path } = this
    const x = width * Math.min(1, this.audio.currentTime / this.duration)
    ctx.clearRect(0, 0, width, height)
    ctx.strokeStyle = "#1a2129"
    ctx.stroke(path)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, x, height)
    ctx.clip()
    ctx.strokeStyle = "#d8432b"
    ctx.stroke(path)
    ctx.restore()
    if (this.audio.currentTime || !this.audio.paused) {
      ctx.fillStyle = "#d8432b"
      ctx.fillRect(Math.min(width - 1, x), 5, 1.5, height - 10)
    }
    if (!this.frame && !this.motion.matches && !this.audio.paused && !this.audio.ended) {
      this.frame = requestAnimationFrame(() => { this.frame = null; this.paint() })
    }
  }
}
