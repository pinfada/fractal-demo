import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.motion = matchMedia("(prefers-reduced-motion: reduce)")
    this.dialog = this.element.querySelector("dialog")
    this.image = this.dialog.querySelector("img")
    this.links = [...this.element.querySelectorAll(".photo-strip > a")]
    this.strip = this.element.querySelector(".photo-strip")
    this.steps = [...this.element.querySelectorAll(".photo-steps button")]
    this.counter = this.element.querySelector(".photo-steps span")
    this.caption = this.element.querySelector("figcaption")
    this.steps.forEach(button => { button.hidden = false })
    this.position()
    this.dialog.ontouchstart = event => {
      this.swipe = event.touches.length === 1 ? event.touches[0] : null
    }
    this.dialog.ontouchend = event => {
      if (!this.swipe || event.touches.length || window.visualViewport?.scale > 1) return
      const dx = event.changedTouches[0].clientX - this.swipe.clientX
      const dy = event.changedTouches[0].clientY - this.swipe.clientY
      this.swipe = null
      if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 2)) dx < 0 ? this.next() : this.previous()
      if (dy > Math.max(85, Math.abs(dx) * 2)) this.close()
    }
    if (this.links.length < 2) {
      this.dialog.querySelectorAll("button:not(:last-child),span").forEach(control => control.hidden = true)
    }
  }

  disconnect() {
    this.animation?.cancel()
    if (this.dialog.open) this.dialog.close()
    this.dialog.ontouchstart = this.dialog.ontouchend = null
  }

  position() {
    if (!this.counter || !this.strip.clientWidth) return
    const index = Math.max(0, Math.min(this.links.length - 1, Math.round(this.strip.scrollLeft / this.strip.clientWidth)))
    if (index === this.selected) return
    this.selected = index
    this.describe(this.caption, this.links[index].querySelector("img"))
    this.counter.textContent = (index + 1) + " / " + this.links.length
    this.steps[0].disabled = index === 0
    this.steps[1].disabled = index === this.links.length - 1
  }

  move(index, instant = false) {
    this.strip.scrollTo({ left: index * this.strip.clientWidth,
      behavior: instant || this.motion.matches ? "instant" : "smooth" })
  }

  back() { this.move(this.selected - 1) }
  forward() { this.move(this.selected + 1) }
  enlarge() { this.links[0].click() }

  browse(event) {
    const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!delta) return
    event.preventDefault()
    const index = this.links.indexOf(event.currentTarget) + delta
    if (!this.links[index]) return
    this.links[index].focus({ preventScroll: true })
    this.move(index)
  }

  open(event) {
    event.preventDefault()
    this.show(this.links.indexOf(event.currentTarget))
    this.dialog.showModal()
    this.expand()
  }

  // Map the contained photograph, not its surrounding empty space.
  expand(reverse = false) {
    const thumb = this.links[this.index].querySelector("img")
    if (this.motion.matches || !thumb.naturalWidth) return
    const from = thumb.getBoundingClientRect()
    const to = this.image.getBoundingClientRect()
    const ratio = thumb.naturalWidth / thumb.naturalHeight
    const scale = Math.min(from.width, from.height * ratio) / Math.min(to.width, to.height * ratio)
    const x = from.left + from.width / 2 - to.left - to.width / 2
    const y = from.top + from.height / 2 - to.top - to.height / 2
    this.animation?.cancel()
    this.animation = this.image.animate(
      [{ transform: "translate(" + x + "px," + y + "px) scale(" + scale + ")" }, { transform: "none" }],
      { direction: reverse ? "reverse" : "normal", duration: reverse ? 350 : 540, easing: reverse ? "cubic-bezier(.7,0,.8,.4)" : "cubic-bezier(.2,.72,.24,1)" }
    )
    return this.animation
  }

  describe(caption, source) {
    caption.textContent = source.dataset.description || ""
    caption.hidden = !caption.textContent
    caption.lang = source.lang || document.documentElement.lang
  }

  show(index) {
    const direction = Math.sign(index - this.index)
    this.index = (index + this.links.length) % this.links.length
    const link = this.links[this.index]
    this.image.src = link.href
    const source = link.querySelector("img")
    this.image.alt = source.alt
    this.image.lang = source.lang || document.documentElement.lang
    this.describe(this.dialog.querySelector(".photo-caption"), source)
    this.dialog.querySelector("span").textContent = (this.index + 1) + " / " + this.links.length
    if (this.dialog.open && !this.motion.matches) {
      this.animation?.cancel()
      this.animation = this.image.animate(
        [{ opacity: .35, transform: "translateX(" + direction * 16 + "px)" }, { opacity: 1, transform: "none" }],
        { duration: 330, easing: "ease-out" }
      )
    }
  }

  key(event) {
    if (event.key === "ArrowLeft") this.previous()
    if (event.key === "ArrowRight") this.next()
  }

  previous() { if (!this.closing && this.links.length > 1) this.show(this.index - 1) }
  next() { if (!this.closing && this.links.length > 1) this.show(this.index + 1) }

  outside(event) {
    if (event.target === this.dialog) this.close()
  }

  cancel(event) {
    event.preventDefault()
    this.close()
  }

  close() {
    if (this.closing) return
    this.closing = true
    this.move(this.index, true)
    const transition = this.expand(true)
    if (transition) transition.onfinish = () => this.dialog.close()
    else this.dialog.close()
  }

  restore() {
    this.closing = false
    this.links[this.index]?.focus({ preventScroll: true })
  }
}
