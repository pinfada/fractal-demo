import { Controller } from "@hotwired/stimulus"

function disposeModel(scene) {
  scene?.traverse(node => {
    node.geometry?.dispose()
    node.skeleton?.dispose()
    for (const material of [node.material].flat()) {
      if (!material) continue
      for (const value of Object.values(material)) {
        if (value?.isTexture) {
          value.source.data?.close?.()
          value.dispose()
        }
      }
      material.dispose()
    }
  })
}

export default class extends Controller {
  static values = { url: String }
  static targets = ["open", "close", "busy", "stage", "error", "tools", "fallback", "lines"]

  connect() {
    this.openTarget.hidden = false
    this.fallbackTarget.hidden = true
  }

  async open() {
    if (this.request) return
    const request = this.request = new AbortController()
    this.openTarget.hidden = this.errorTarget.hidden = this.fallbackTarget.hidden = true
    this.busyTarget.hidden = this.closeTarget.hidden = false
    this.closeTarget.focus({ preventScroll: true })
    try {
      const T = await import("three-view")
      if (request.signal.aborted) return
      const canvas = this.stageTarget.querySelector("canvas")
      if (!canvas.getContext("webgl2", { alpha: true, antialias: true })) throw new Error("WebGL")
      const response = await fetch(this.urlValue, { signal: request.signal })
      if (!response.ok) throw new Error("Model unavailable")
      const data = await response.arrayBuffer()
      if (request.signal.aborted) return
      const manager = new T.LoadingManager()
      manager.setURLModifier(url => {
        if (!url.startsWith("blob:")) throw new Error("External resource")
        return url
      })
      const { scene } = await new T.GLTFLoader(manager).parseAsync(data, "")
      if (request.signal.aborted) return disposeModel(scene)
      this.model = scene
      const bounds = new T.Box3().setFromObject(scene)
      const radius = bounds.getSize(new T.Vector3()).length() / 2
      if (!(radius > 0 && Number.isFinite(radius))) throw new Error("Empty model")
      const pivot = new T.Group()
      pivot.add(scene)
      scene.position.sub(bounds.getCenter(new T.Vector3()))
      pivot.scale.setScalar(1 / radius)
      const world = new T.Scene()
      const sun = new T.DirectionalLight(0xfff6e8, 2.3)
      sun.position.set(4, 7, 3)
      world.add(pivot, sun, new T.HemisphereLight(0xf7fbff, 0xddd4c6, 2))
      const camera = new T.PerspectiveCamera(36, 1, 0.01, 100)
      this.stageTarget.hidden = this.toolsTarget.hidden = false
      this.busyTarget.hidden = true
      const renderer = this.renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      const controls = this.controls = new T.OrbitControls(camera, canvas)
      controls.enablePan = false
      controls.minDistance = 0.18
      controls.maxDistance = 15
      const paint = this.paint = () => renderer.render(world, camera)
      const fit = () => {
        const { clientWidth: width, clientHeight: height } = this.stageTarget
        if (!height || !width) return
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
        const distance = 3.5 / Math.min(1, camera.aspect)
        camera.position.set(1, 0.64, 1.6).setLength(distance)
        controls.update()
        controls.saveState()
        paint()
      }
      fit()
      controls.addEventListener("change", paint)
      this.observer = new ResizeObserver(fit)
      this.observer.observe(this.stageTarget)
      this.trace(T, pivot)
      if (document.activeElement === this.closeTarget) canvas.focus({ preventScroll: true })
    } catch {
      if (!request.signal.aborted) this.fail()
    }
  }

  trace(T, pivot) {
    // Limit synchronous edge extraction on large architectural exports.
    const meshes = []
    let vertices = 0
    this.model.traverseVisible(node => {
      if (!node.isMesh) return
      if (node.isSkinnedMesh || node.isInstancedMesh) vertices = Infinity
      vertices += node.geometry.index?.count || node.geometry.attributes.position.count
      meshes.push(node)
    })
    if (!meshes.length || meshes.length > 300 || vertices > 90000) return
    const lines = this.lines = new T.Group()
    const ink = new T.LineBasicMaterial({ color: 0x1a2129, transparent: true, opacity: 0.66 })
    this.model.updateMatrixWorld(true)
    const inverse = pivot.matrixWorld.clone().invert()
    const edges = new Map()
    for (const mesh of meshes) {
      if (!edges.has(mesh.geometry)) edges.set(mesh.geometry, new T.EdgesGeometry(mesh.geometry, 24))
      const part = new T.LineSegments(edges.get(mesh.geometry), ink)
      part.matrix.copy(inverse).multiply(mesh.matrixWorld)
      part.matrixAutoUpdate = false
      lines.add(part)
    }
    pivot.add(lines)
    this.linesTarget.hidden = false
    this.solid(true)
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const start = performance.now()
    const draw = now => {
      const t = Math.min(1, (now - start) / 1050)
      if (t >= 1) return this.solid(true)
      this.model.visible = t > 0.64
      lines.visible = true
      ink.opacity = Math.min(0.66, (1 - t) * 1.8)
      for (const edge of edges.values()) {
        edge.setDrawRange(0, 2 * Math.floor(edge.attributes.position.count * Math.min(1, t * 1.8) / 2))
      }
      this.paint()
      this.frame = requestAnimationFrame(draw)
    }
    this.frame = requestAnimationFrame(draw)
  }

  solid(value) {
    cancelAnimationFrame(this.frame)
    this.model.visible = value
    this.lines.visible = !value
    for (const line of this.lines.children) {
      line.material.opacity = 0.66
      line.geometry.setDrawRange(0, Infinity)
    }
    const button = this.linesTarget
    button.textContent = value ? button.dataset.outline : button.dataset.solid
    this.paint()
  }

  toggle() { this.solid(!this.model.visible) }

  key(event) {
    const commands = {
      ArrowRight: () => this.turn(), ArrowLeft: () => this.controls.rotateLeft(0.25),
      ArrowUp: () => this.controls.rotateUp(0.2), ArrowDown: () => this.controls.rotateUp(-0.2),
      "+": () => this.near(), "=": () => this.near(), "-": () => this.far(),
      Home: () => this.home(), Escape: () => this.close()
    }
    if (!this.controls || event.ctrlKey || event.metaKey || !Object.hasOwn(commands, event.key)) return
    event.preventDefault()
    event.stopPropagation()
    commands[event.key]()
  }

  turn() { this.controls.rotateLeft(-0.25) }
  near() { this.controls.dollyIn(0.8) }
  far() { this.controls.dollyOut(0.8) }
  home() { this.controls.reset() }

  fail() {
    this.finish()
    this.errorTarget.hidden = this.fallbackTarget.hidden = false
  }

  close() {
    if (!this.stageTarget.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.closing = this.stageTarget.animate([{ clipPath: "inset(0)" }, { clipPath: "inset(0 0 100%)" }],
        { duration: 300, easing: "ease-in-out" })
      this.closing.onfinish = () => this.finish()
    } else {
      this.finish()
    }
  }

  finish() {
    this.reset()
    this.openTarget.focus({ preventScroll: true })
  }

  reset() {
    this.release()
    this.linesTarget.hidden = true
    this.busyTarget.hidden = this.stageTarget.hidden = this.closeTarget.hidden = true
    this.toolsTarget.hidden = this.errorTarget.hidden = this.fallbackTarget.hidden = true
    this.openTarget.hidden = false
  }

  disconnect() { this.release() }

  release() {
    this.closing?.cancel()
    this.closing = null
    this.request?.abort()
    this.observer?.disconnect()
    this.controls?.dispose()
    cancelAnimationFrame(this.frame)
    disposeModel(this.lines)
    this.lines = this.paint = null
    disposeModel(this.model)
    this.renderer?.dispose()
    this.request = this.renderer = this.model = this.controls = this.observer = null
  }
}
