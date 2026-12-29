import { Controller } from "@hotwired/stimulus"

const normalize = text => text.replace(/\s+/gu, " ").replace(/[’‘]/gu, "'").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")

export default class extends Controller {
  connect() {
    this.score = this.element.querySelector(".score")
    this.title = this.score.querySelector("h1")
    this.line = this.score.querySelector("path")
    this.panel = this.score.querySelector(".margin-note")
    this.storage = this.element.querySelector(".thread-storage")
    this.door = this.storage.querySelector("#door")
    this.threads = this.storage.querySelector(".threads")
    this.input = this.threads.querySelector("input[type=search]")
    this.hint = this.threads.querySelector(".matches")
    this.storage.hidden = true
    this.memory = this.threads.querySelector(".remember")
    this.marker = this.element.querySelector(".bookmark-line")
    this.key = "zi:place:" + document.documentElement.lang
    this.offLabel = this.memory.textContent
    this.motion = matchMedia("(prefers-reduced-motion: reduce)")
    this.aperture = 1
    this.current = this.fold = null
    this.hand = { x: 0, y: 0, lift: 0, target: 0 }
    this.events = new AbortController()
    const on = (el, name, fn) => el.addEventListener(name, fn, { signal: this.events.signal })
    this.items = Array.from(this.title.children)
    this.items.forEach(item => {
      if (!item.classList.contains("silence")) {
        item.setAttribute("aria-label", item.textContent)
        const words = this.phraseGroups(item.textContent)
        item.replaceChildren()
        words.forEach((word, i) => {
          const group = document.createElement("span")
          for (const char of word) {
            const letter = document.createElement("i")
            letter.textContent = char
            group.append(letter)
          }
          if (i) item.append(" ")
          item.append(group)
        })
      }
      if (!item.dataset.weight) return
      if (item.classList.contains("silence")) {
        item.dataset.label ||= item.getAttribute("aria-label")
        item.setAttribute("aria-label", item.dataset.label + " · " + this.title.lastElementChild.textContent.trim())
      }
      // Keep native links as the fallback until inline reading is ready.
      if (item.hasAttribute("href")) {
        item.dataset.path = item.getAttribute("href")
        item.removeAttribute("href")
        item.setAttribute("role", "button")
      }
      if (item.getAttribute("role") === "button") {
        item.tabIndex = 0
        on(item, "keydown", event => {
          if (event.key !== "Enter" && event.key !== " ") return
          event.preventDefault()
          item.click()
        })
      }
      item.setAttribute("aria-expanded", "false")
      item.setAttribute("aria-controls", this.panel.id)
      on(item, "click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        if (event.detail && (this.held === item || this.dragged === item)) return
        if (this.current === item && !this.fold?.closing) this.close()
        else this.open(item)
      })
    })
    on(this.panel, "click", event => {
      if (event.target.closest("[data-enter]")) {
        const id = event.target.closest("[data-enter]").dataset.enter
        const note = this.door.querySelector(".mail-entry input[name=note]")
        if (note && id) {
          note.value = "word:" + id
          note.closest("details").open = true
        }
        this.open(this.title.querySelector(".threshold:last-child"))
        return
      }
      const link = event.target.closest("a")
      if (!link || link.hasAttribute("data-full-page") || event.ctrlKey || event.metaKey || event.shiftKey) return
      const match = this.items.find(node => node.dataset.path === link.getAttribute("href"))
      if (!match) return
      event.preventDefault()
      this.open(match)
    })
    if (this.door.querySelector(".compose")) {
      on(this.title, "dragover", event => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault()
      })
      on(this.title, "drop", event => {
        event.preventDefault()
        this.open(this.title.lastElementChild)
        this.door.querySelector(".compose").dispatchEvent(new DragEvent("drop", { dataTransfer: event.dataTransfer }))
      })
    }
    on(this.title, "pointerdown", event => this.pull(event))
    on(document, "pointermove", event => this.stretch(event))
    on(document, "pointerup", event => this.releaseLine(event))
    on(document, "pointercancel", event => this.releaseLine(event, true))
    on(window, "blur", () => this.releaseLine(null, true))
    on(this.input, "input", () => this.search())
    on(this.input, "keydown", event => {
      if (event.isComposing) return
      if (event.key === "Escape" && this.input.value) {
        event.preventDefault()
        this.input.value = ""
        this.search()
      }
      if (event.key === "Enter" && this.hint.childElementCount === 1) {
        event.preventDefault()
        this.hint.firstElementChild.click()
      }
    })
    on(this.panel, "input", event => {
      if (event.target.matches(".draft-load")) this.setWeight(this.current, +event.target.value)
      if (event.target.matches(".word-weight input[type=range]")) this.previewWeight(event.target)
    })
    on(this.title, "pointerdown", event => {
      const item = event.target.closest("[data-editable=true]")
      if (!item || event.button !== 0 || !event.isPrimary) return
      if (this.hold) this.stopHold(false)
      this.hold = { item, start: performance.now(), x: event.clientX, y: event.clientY }
      this.holdTimer = setInterval(() => {
        const elapsed = performance.now() - this.hold.start - 450
        if (elapsed < 0) return
        this.held = item
        const range = document.getElementById(item.dataset.media).content.querySelector(".word-weight input[type=range]")
        this.setWeight(item, Math.min(5, Math.round(elapsed / 45) / 10) * Number(range.dataset.support))
      }, 60)
    })
    on(document, "pointermove", e => {
      if (this.hold && Math.hypot(e.clientX - this.hold.x, e.clientY - this.hold.y) > 16) this.stopHold(false)
    })
    on(document, "pointerup", () => this.stopHold(true))
    on(document, "pointercancel", () => this.stopHold(false))
    on(window, "blur", () => this.stopHold(false))
    on(this.title, "contextmenu", event => {
      if (event.target.closest("[data-editable=true]")) event.preventDefault()
    })
    on(this.panel.querySelector(".resume"), "click", () => this.close())
    on(document, "click", event => {
      if (this.current && !event.composedPath().includes(this.score)) this.close()
    })
    on(document, "keydown", event => {
      if (event.key === "Escape" && this.current && !event.defaultPrevented && !document.querySelector("dialog[open]")) this.close()
    })
    const move = event => {
      if (this.motion.matches) return
      const box = this.score.getBoundingClientRect()
      const x = event.clientX - box.left
      const y = event.clientY - box.top
      if (this.hand.lift < .01) Object.assign(this.hand, { x, y })
      Object.assign(this.hand, { tx: x, ty: y, target: 1 })
      this.schedule()
    }
    const leave = () => { this.hand.target = 0; this.schedule() }
    on(this.score, "pointermove", move)
    on(this.score, "pointerdown", move)
    on(this.score, "pointerleave", leave)
    on(this.score, "pointercancel", leave)
    on(this.score, "pointerup", e => { if (e.pointerType !== "mouse") leave() })
    on(this.motion, "change", () => {
      this.pulse = this.drag = this.trace = this.settling = null
      this.landing?.cancel()
      this.finishFold()
      this.hand.lift = this.hand.target = 0
      this.measure()
    })
    on(window, "wheel", () => this.finishOpening())
    on(window, "keydown", () => this.finishOpening())
    on(this.element, "focusin", () => this.finishOpening())
    on(window, "pointerdown", () => this.finishOpening())
    on(this.motion, "change", () => this.finishOpening())
    this.observer = new ResizeObserver(entries => {
      if (entries.some(entry => entry.target === this.title)) this.measure()
      else this.placePanel()
    })
    this.observer.observe(this.title)
    this.observer.observe(this.panel)
    this.measure()
    if (["#compose", "#circle"].includes(location.hash)) {
      if (location.hash === "#circle") this.door.querySelector(".circle-settings")?.setAttribute("open", "")
      this.open(this.title.querySelector(".threshold:last-child"))
    }
    this.restoreReading()
    if (location.hash === "#silence") this.replay()
    else if (!location.hash && !this.saved && this.title.querySelector(".silence") && !document.querySelector("[role=status]:not(:empty):not(.sentence *)")) {
      try {
        if (!sessionStorage.getItem("zi:entered")) {
          sessionStorage.setItem("zi:entered", "1")
          this.replay()
        }
      } catch { /* Storage is optional. */ }
    }
    const target = location.hash.match(/^#word-(\d+)$/)
    if (target) {
      const word = this.items.find(node => node.dataset.media === "inside-" + target[1])
      if (word) {
        this.open(word)
        if (word.dataset.prior && !this.motion.matches) {
          this.sharing = { start: performance.now(), item: word, remaining: 1 }
          this.schedule()
        }
      }
    }
    document.fonts.ready.then(() => { if (this.element.isConnected) this.measure() })
  }

  disconnect() {
    this.finishOpening()
    this.events.abort()
    this.landing?.cancel()
    this.fold = null
    this.clearMask()
    clearInterval(this.holdTimer)
    clearTimeout(this.release)
    clearTimeout(this.dragTimer)
    this.observer.disconnect()
    if (this.preview) this.preview.item.dataset.weight = this.preview.weight
    this.preview = null
    this.panel.querySelectorAll("audio, video").forEach(player => player.pause())
    cancelAnimationFrame(this.frame)
    this.frame = null
    this.storage.append(this.threads, this.door)
    this.panel.hidden = true
    this.panel.querySelector(".inside").replaceChildren()
    this.items.forEach(item => {
      item.classList.remove("muted")
      if (!item.classList.contains("silence")) item.textContent = item.getAttribute("aria-label") || item.textContent
      if (item.dataset.path) {
        item.setAttribute("href", item.dataset.path)
        item.removeAttribute("role")
        item.removeAttribute("tabindex")
      }
    })
  }

  restoreReading() {
    try {
      const record = JSON.parse(localStorage.getItem(this.key))
      this.saved = !!record
      this.memory.textContent = this.saved ? this.memory.dataset.enabled : this.offLabel
      this.memory.setAttribute("aria-pressed", String(this.saved))
      this.last = this.items.find(item => item.dataset.edition && item.dataset.media === record?.word)
      this.marker.hidden = !this.last
      if (this.last) {
        const label = this.last.dataset.edition === record.edition ? this.marker.dataset.same : this.marker.dataset.changed
        this.marker.textContent = label + " « " + this.last.getAttribute("aria-label").replace(/,$/, "") + " »."
      }
    } catch { this.memory.textContent = this.memory.dataset.error }
  }

  remember() {
    try {
      if (this.saved) localStorage.removeItem(this.key)
      else localStorage.setItem(this.key, JSON.stringify(this.recent || {}))
      this.restoreReading()
    } catch { this.memory.textContent = this.memory.dataset.error }
  }

  resumeReading(event) {
    event.stopPropagation()
    if (this.last) this.open(this.last)
  }

  // Keep short articles and the closing cadence with their neighbours.
  // Each group is inline-block, so narrow screens can still wrap the letters.
  phraseGroups(text) {
    const groups = text.trim().split(/\s+/u)
    const article = word => word.length < 3 || /^(des|les|une|the|and|qui|que|mes)$/iu.test(word)
    for (let i = groups.length - 2; i >= 0; i--) {
      const first = groups[i]
      const length = first.length + groups[i + 1].length
      const closing = i === groups.length - 2 && length <= 18 && !groups[i + 1].includes(" ")
      if ((article(first) && length <= 17) || closing) {
        groups.splice(i, 2, first + " " + groups[i + 1])
      }
    }
    return groups
  }

  pull(event) {
    if (event.button || !event.isPrimary || this.motion.matches || this.opening) return
    const item = event.target.closest("[data-weight]")
    if (!item) return
    const rect = this.score.getBoundingClientRect()
    const y = event.clientY - rect.top
    const row = this.rows.findIndex(r =>
      Math.abs(r.base - this.em * .43 - y) < this.em * 1.4 && r.glyphs.some(g => g.node === event.target)
    )
    const nearest = row >= 0 ? row : this.rows.findIndex(r => Math.abs(r.base - this.em * .43 - y) < this.em)
    if (nearest < 0) return
    this.drag = {
      id: event.pointerId, item, row: nearest, x: event.clientX - rect.left,
      startX: event.clientX, startY: event.clientY, amount: 0
    }
    this.age = 0
    this.pulse = { ...this.drag, time: performance.now() }
    this.schedule()
  }

  stretch(event) {
    const drag = this.drag
    if (!drag || drag.id !== event.pointerId) return
    const dy = event.clientY - drag.startY
    const dx = event.clientX - drag.startX
    if (!drag.moved && Math.hypot(dx, dy) < 9) return
    if (!drag.moved && event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) {
      this.stopHold(false)
      return this.releaseLine(event, true)
    }
    drag.moved = true
    const shift = event.pointerType === "touch" ? dx * .45 : dy
    drag.amount = this.em * .42 * Math.tanh(shift / this.em)
    this.schedule()
  }

  releaseLine(event, cancel = false) {
    if (!this.drag || (event && event.pointerId !== this.drag.id)) return
    const drag = this.drag
    this.drag = null
    if (!drag.moved) return
    if (!cancel) {
      this.dragged = drag.item
      clearTimeout(this.dragTimer)
      this.dragTimer = setTimeout(() => { this.dragged = null }, 320)
      if (drag.item.dataset.editable) {
        this.stopHold(false)
        this.open(drag.item)
        const range = this.panel.querySelector(".word-weight input[type=range]")
        range.value = Number(range.value) + drag.amount / this.em * 6
        this.previewWeight(range)
      }
    }
    this.age = 0
    this.pulse = { ...drag, time: performance.now() }
    this.schedule()
  }

  // This prologue is deliberately replayable without blocking ordinary visits.
  replay() {
    this.open(null)
    window.scrollTo({ top: 0, behavior: "instant" })
    if (this.motion.matches || !this.title.querySelector(".silence")) return
    this.finishOpening()
    this.landing?.cancel()
    this.pulse = this.drag = this.trace = this.settling = null
    this.hand.lift = this.hand.target = 0
    this.openingTop = this.score.getBoundingClientRect().top
    this.tension = 0
    this.nearSilence = false
    this.opening = performance.now()
    this.score.classList.add("opening")
    this.writeOpening(this.opening)
    this.draw()
    this.schedule()
  }

  finishOpening(settle = false) {
    if (!this.opening) return
    this.opening = null
    this.score.classList.remove("opening")
    this.line.style.strokeDasharray = ""
    const from = this.score.style.transform
    this.score.style.transform = ""
    if (settle && !this.motion.matches && from) {
      this.settling = { start: performance.now(), mix: 1 }
      this.landing = this.score.animate([{ transform: from }, { transform: "none" }], {
        duration: 760, easing: "cubic-bezier(.22,.72,.24,1)"
      })
    }
    this.items[0].querySelectorAll("i").forEach(letter => {
      letter.style.opacity = ""
      letter.classList.remove("writing")
    })
    this.draw()
  }

  // The empty interval stretches the same baseline that carries the words.
  writeOpening(time) {
    const elapsed = Math.max(0, time - this.opening)
    const glyphs = this.items[0].querySelectorAll("i")
    this.line.style.strokeDasharray = Math.min(1, elapsed / 550) * this.width * 1.15 + " " + this.width * 2
    const count = Math.floor((elapsed - 190) / 78)
    glyphs.forEach((letter, index) => {
      letter.style.opacity = index <= count ? "1" : "0"
      letter.classList.toggle("writing", index === count)
    })
    const age = Math.max(0, elapsed - glyphs.length * 78 - 190)
    this.tension = 1 - Math.exp(-age / 550)
    const row = this.rows[0]
    const offset = innerHeight * .42 - this.openingTop - row.top - this.em * 1.37
    this.score.style.transform = "translateY(" + offset + "px)"
    if ((age > 600 && this.hand.lift > .8 && this.nearSilence) || age > 980) this.finishOpening(true)
  }

  stopHold(accept) {
    if (!this.hold) return
    const item = this.hold.item
    clearInterval(this.holdTimer)
    this.hold = null
    if (this.held !== item) return
    clearTimeout(this.release)
    this.release = setTimeout(() => { this.held = null }, 350)
    if (!accept) {
      this.restoreWeight()
      return
    }
    const depth = Number(item.dataset.weight)
    this.open(item)
    const range = this.panel.querySelector(".word-weight input[type=range]")
    range.value = depth / Number(range.dataset.support)
    this.previewWeight(range)
  }

  previewWeight(range) {
    this.setWeight(this.current, Number(range.value) * Number(range.dataset.support))
  }

  setWeight(item, value) {
    if (!this.preview || this.preview.item !== item) {
      this.restoreWeight()
      this.preview = { item, weight: item.dataset.weight }
    }
    item.dataset.weight = value
    this.measure()
  }

  restoreWeight() {
    if (!this.preview) return
    this.preview.item.dataset.weight = this.preview.weight
    this.preview = null
    this.measure()
  }

  close() {
    const trigger = this.current
    if (!trigger || this.fold?.closing) return
    trigger.focus({ preventScroll: true })
    if (this.motion.matches) {
      this.open(null)
      trigger.scrollIntoView({ block: "nearest", behavior: "instant" })
      return
    }
    this.panel.querySelectorAll("audio, video").forEach(player => player.pause())
    this.panel.inert = true
    this.fold = { closing: true, start: performance.now(), from: this.aperture, duration: 410 }
    this.score.classList.add("folding")
    this.schedule()
  }

  clearMask() {
    this.panel.style.clipPath = ""
    this.panel.style.opacity = ""
    this.panel.inert = false
    this.score.classList.remove("folding")
    this.aperture = 1
  }

  finishFold() {
    const closing = this.fold?.closing
    this.fold = null
    this.clearMask()
    if (closing) {
      const trigger = this.current
      this.open(null)
      trigger?.scrollIntoView({ block: "nearest", behavior: "instant" })
    }
  }

  // The cut in the paper and the space between the baselines advance together.
  advanceFold(time) {
    const { start, duration, from, closing } = this.fold
    const t = Math.max(0, (time - start) / duration)
    if (t >= 1) return this.finishFold()
    const progress = 1 - (1 - t) ** 3 * (1 + 3 * t)
    this.aperture = closing ? from * (1 - progress) : from + (1 - from) * progress
    this.panel.style.clipPath = "inset(-2px -10px " + ((1 - this.aperture) * 100) + "%)"
    this.panel.style.opacity = String(Math.min(1, this.aperture * 1.5))
    if (closing) this.score.style.paddingBottom = (this.gap * this.aperture) + "px"
  }

  search() {
    const query = normalize(this.input.value.trim())
    this.hint.replaceChildren()
    if (!query) return
    for (const node of this.items) {
      if (!node.dataset.excerpt) continue
      const text = document.getElementById(node.dataset.media)?.content.textContent || ""
      if (!normalize([node.textContent, node.dataset.excerpt, text].join(" ")).includes(query)) continue
      const link = document.createElement("a")
      link.href = node.dataset.path
      link.textContent = node.textContent.replace(/,$/, "")
      if (this.hint.childElementCount) this.hint.append(", ")
      this.hint.append(link)
    }
    if (!this.hint.childElementCount) this.hint.textContent = this.hint.dataset.empty
  }

  open(item) {
    const previous = this.current
    this.fold = null
    this.clearMask()
    this.settling = null
    this.landing?.cancel()
    this.restoreWeight()
    this.door.querySelectorAll("audio,video").forEach(player => player.pause())
    if (this.door.contains(document.activeElement)) document.activeElement.blur()
    const recording = this.door.querySelector("[data-recorder-target=file]:disabled")
    if (recording && !this.storage.contains(this.door)) {
      this.door.querySelector("[data-recorder-target=button]").click()
    }
    if (item?.dataset.edition) {
      this.recent = { word: item.dataset.media, edition: item.dataset.edition }
      if (this.saved) {
        try { localStorage.setItem(this.key, JSON.stringify(this.recent)) } catch { this.saved = false }
        this.marker.hidden = true
      }
    }
    if (item?.dataset.media !== "door" && this.door.querySelector(".mail-entry input[name=note]")) {
      this.door.querySelector(".mail-entry input[name=note]").value = ""
    }
    this.current = item
    this.items.forEach(node => {
      node.classList.toggle("muted", !!item && item !== node)
      if (node.dataset.weight) node.setAttribute("aria-expanded", node === item)
    })
    if (!this.storage.contains(this.threads)) this.storage.append(this.threads)
    if (!this.storage.contains(this.door)) this.storage.append(this.door)
    const inside = this.panel.querySelector(".inside")
    inside.querySelectorAll("audio, video").forEach(player => player.pause())
    inside.replaceChildren()
    this.panel.hidden = !item
    if (item) {
      const source = document.getElementById(item.dataset.media || "door")
      const intro = this.door.querySelector("[data-door-intro]")
      if (source === this.door && intro) intro.textContent = item.dataset.silenceLine || intro.dataset.doorIntro
      if (source === this.threads || source === this.door) inside.append(source)
      else if (source) inside.append(source.content.cloneNode(true))
      const excerpt = this.panel.querySelector(".excerpt")
      excerpt.textContent = item.dataset.excerpt || ""
      excerpt.hidden = !excerpt.textContent || !!inside.firstElementChild
    }
    if (item && !this.motion.matches) {
      this.fold = { start: performance.now(), duration: 590, from: 0 }
      this.advanceFold(this.fold.start)
      this.schedule()
    }
    this.measure()
    if (!this.motion.matches && previous !== item && (item || previous)) {
      const row = this.rows.findIndex(r => r.glyphs.some(g => (item || previous).contains(g.node)))
      this.trace = { row, start: performance.now(), strength: item ? 1 : -1, force: 0 }
      this.schedule()
    }
    if (item) {
      this.panel.focus({ preventScroll: true })
      this.panel.scrollIntoView({ block: this.panel.offsetHeight > window.innerHeight * .55 ? "start" : "center", behavior: this.motion.matches ? "instant" : "smooth" })
    }
  }

  // Group glyphs by their untransformed baseline, even when a link wraps.
  measure() {
    this.em = parseFloat(getComputedStyle(this.title).fontSize)
    this.width = this.score.clientWidth
    this.rows = []
    this.after = -1
    for (const item of this.items) {
      const parts = new Map()
      for (const node of item.matches("button") ? [item] : item.querySelectorAll("i")) {
        const top = node.offsetTop
        let row = this.rows.at(-1)
        if (!row || Math.abs(top - row.top) > this.em * .65) {
          row = { top, glyphs: [], weights: [] }
          this.rows.push(row)
        }
        const left = node.offsetLeft
        row.glyphs.push({ node, x: left + node.offsetWidth / 2 })
        if (item === this.current) this.after = this.rows.length - 1
        if (!parts.has(row)) parts.set(row, { left })
        parts.get(row).right = left + node.offsetWidth
      }
      if (item.dataset.weight) parts.forEach(({ left, right }, row) => {
        row.weights.push({ prior: item.dataset.prior == null ? null : this.em * .5 * (+item.dataset.prior / 5) ** 2.5 / parts.size, silence: item.classList.contains("silence"), x: (left + right) / 2, radius: Math.max(this.em * 1.5, (right - left) * .56),
          depth: this.em * .5 * (+item.dataset.weight / 5) ** 2.5 / parts.size })
      })
    }
    if (!this.rows.length || this.width <= 0) return
    this.firstSpace = this.rows[0].weights.find(load => load.silence)
    this.rows.forEach((row, i) => this.prepareCurve(row, i))
    this.placePanel()
  }

  placePanel() {
    this.gap = this.current ? this.panel.offsetHeight + this.em * 1.2 : 0
    this.score.style.paddingBottom = this.gap * (this.fold?.closing ? this.aperture : 1) + "px"
    if (this.current && this.after >= 0) this.panel.style.top = this.rows[this.after].top + this.em * 2.2 + "px"
    this.draw()
  }

  // Static loads are sampled once per layout. The letters and SVG read the same
  // curve, including where a single word has wrapped across two lines.
  prepareCurve(row, index) {
    const count = Math.max(50, Math.ceil(this.width / Math.max(6, this.em / 5)))
    row.samples = []
    row.step = this.width / count
    for (let j = 0; j <= count; j++) {
      const x = j * row.step
      let rest = 0, prior = 0, silence = 0
      for (let r = Math.max(0, index - 3); r <= index; r++) {
        const distance = index - r
        for (const w of this.rows[r].weights) {
          const u = (x - w.x) / (w.radius * (1 + distance * .28))
          const support = Math.exp(-distance) / (1 + u * u) ** 1.7
          rest += w.depth * support
          if (w.prior != null) prior += (w.prior - w.depth) * support
        }
      }
      if (!index && this.firstSpace) {
        const u = (x - this.firstSpace.x) / (this.em * 2.4)
        silence = this.em * 1.65 / (1 + u * u) ** 1.7
      }
      const edge = Math.min(1, x / this.em / 3, (this.width - x) / this.em / 3)
      row.samples.push({ x, rest, prior, silence, edge, depth: 0 })
    }
    for (const glyph of row.glyphs) {
      const at = Math.max(0, Math.min(count - .001, glyph.x / row.step))
      glyph.left = Math.floor(at)
      glyph.mix = at - glyph.left
    }
  }

  drop(sample, index, y) {
    const { x, rest, edge, prior, silence } = sample
    const h = this.hand
    let d = rest + prior * (this.sharing?.remaining || 0)
    if (!index && (this.opening || this.settling)) {
      const opening = silence * this.tension * (this.nearSilence ? 1 - h.lift * .9 : 1)
      d += (opening - d) * (this.opening ? 1 : this.settling.mix)
    }
    if (!this.opening && h.lift > .005 && Math.abs(y - h.y) < this.em * 5) {
      const proximity = ((x - h.x) ** 2 / 3.2 + (y + d - h.y) ** 2) / (this.em ** 2 * 2.1)
      d *= 1 - .85 * h.lift * Math.exp(-proximity)
    }
    let displacement = 0
    if (this.drag?.row === index) {
      displacement += this.drag.amount * Math.exp(-(((x - this.drag.x) / (this.em * 2.4)) ** 2))
    }
    if (this.pulse?.row === index) {
      const t = this.age || 0
      const u = Math.abs(x - this.pulse.x) / this.em
      displacement += Math.exp(-t * 5) * (this.pulse.amount * Math.exp(-u * u / 6) +
        this.em * .115 * Math.exp(-((u - 7 * t) ** 2)) * Math.sin(11 * t))
    }
    if (this.trace?.row === index) {
      displacement += this.trace.strength * this.em * .13 * Math.sin(x / this.width * Math.PI) * this.trace.force
    }
    return edge * (displacement + d)
  }

  schedule() {
    if (this.frame) return
    this.frame = requestAnimationFrame(time => {
      this.frame = null
      if (this.fold) this.advanceFold(time)
      if (this.settling) {
        this.settling.mix = Math.max(0, 1 - Math.max(0, time - this.settling.start) / 740) ** 3
        if (!this.settling.mix) this.settling = null
      }
      const h = this.hand
      const rate = 1 - Math.exp(-Math.min(50, time - (this.lastFrame || time - 16)) / 155)
      this.lastFrame = time
      h.x += ((h.tx ?? h.x) - h.x) * rate
      h.y += ((h.ty ?? h.y) - h.y) * rate
      h.lift += (h.target - h.lift) * rate
      if (this.sharing) {
        this.sharing.remaining = Math.exp(-Math.max(0, time - this.sharing.start) / 310)
        if (this.sharing.remaining < .005 || this.motion.matches) {
          delete this.sharing.item.dataset.prior
          this.sharing = null
        }
      }
      if (this.trace) {
        const t = Math.max(0, time - this.trace.start) / 1000
        this.trace.force = 13 * t * Math.exp(-5 * t)
        if (t > 1.35 || this.motion.matches) this.trace = null
      }
      if (this.pulse) {
        this.age = Math.max(0, time - this.pulse.time) / 1000
        if (this.age >= 1 || this.motion.matches) this.pulse = null
      }
      if (this.opening) this.writeOpening(time)
      this.draw()
      if (this.fold || this.settling || this.sharing || this.trace || this.pulse || this.opening || Math.abs(h.target - h.lift) > .005 || (h.target && Math.hypot(h.tx - h.x, h.ty - h.y) > .3)) this.schedule()
      else this.lastFrame = null
    })
  }

  draw() {
    if (!this.rows?.[0]?.samples) return
    let changed = false
    this.rows.forEach((row, i) => {
      if (this.opening && i > 0) return
      const gap = i > this.after ? this.gap * this.aperture : 0
      const base = row.top + this.em * 1.37 + gap
      const h = this.hand
      const active = this.opening || (!i && this.settling) || this.sharing || this.drag?.row === i ||
        this.trace?.row === i || this.pulse?.row === i ||
        (h.lift > .005 && Math.abs(base - h.y) < this.em * 5)
      if (!active && !row.active && row.base === base) return
      changed = true
      row.active = active
      row.base = base
      if (this.opening && this.firstSpace) {
        this.nearSilence = Math.abs(h.x - this.firstSpace.x) < this.em * 2.6 && Math.abs(h.y - base) < this.em * 3
      }

      let path = ""
      for (const sample of row.samples) {
        sample.depth = active ? this.drop(sample, i, base) : sample.rest * sample.edge
        path += (path ? "L" : "M") + sample.x.toFixed(1) + " " + (base + sample.depth).toFixed(2)
      }
      row.path = path
      for (const glyph of row.glyphs) {
        const left = row.samples[glyph.left].depth
        const delta = row.samples[glyph.left + 1].depth - left
        const height = (gap + left + glyph.mix * delta).toFixed(2)
        const tilt = (.16 * delta / row.step).toFixed(4)
        const transform = "translateY(" + height + "px) rotate(" + tilt + "rad)"
        if (glyph.transform === transform) continue
        glyph.node.style.transform = glyph.transform = transform
      }
    })
    if (changed) this.line.setAttribute("d", this.opening ? this.rows[0].path : this.rows.map(r => r.path).join(""))
  }
}
