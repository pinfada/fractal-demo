import { Controller } from "@hotwired/stimulus"
import { gsap } from "gsap"

// Two folded sheets of particles. Each point keeps its own seed during transitions.
const vertex = `#version 300 es
uniform float side, weight, paired, strands, pixel, phase, frame, scene;
uniform vec2 tilt;
out vec3 light;
const float tau = 6.28318530718;
float hash(float n) { return fract(sin(n) * 43758.5453); }
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

void main() {
  float row = float(gl_InstanceID);
  // A sparse halo leaves the engraved profiles readable. Depth and tilt
  // move the dust independently of the still print.
  if (scene == 3.0) {
    float n = row * 500.0 + float(gl_VertexID);
    float depth = hash(n+42.0);
    float arc = hash(n+7.0) * tau + phase * (0.18 + depth*0.2) + frame;
    float radius = 135.0 + 74.0*hash(n+14.0) + 22.0*sin(3.0*arc+phase);
    vec3 orbit = vec3(cos(arc),sin(arc),depth-0.5)*radius;
    orbit.xy += tilt*orbit.z*0.44 + vec2(side*22.0,0.0);
    gl_Position = vec4(orbit.xy/vec2(240.0,220.0),0.0,1.0);
    gl_PointSize = clamp((0.6+depth*depth*1.35)/pixel,1.0,4.0);
    float k = weight * pow(depth,3.0) * (0.3+0.25*sin(n+phase*6.0));
    light = k * (side < 0.0 ? vec3(1.,.34,.2) : vec3(.32,.54,1.));
    return;
  }
  float seed = float(gl_VertexID) + row * 617.0;
  float noise = hash(seed * 0.317);
  float t = tau * (float(gl_VertexID) + hash(row)) / 500.0;
  float u = (row + noise * 0.38) / strands;
  float a = phase + side * 0.8 + frame;
  float v = (u - 0.5) * 2.0;
  float fold = t * 1.5 + 0.43 * sin(a) + 0.35 * frame;
  float r = 109.0 + 26.0 * sin(t*2.0+a) + 15.0*cos(3.0*t - phase);
  float ribbon = 53.0 * v + 5.0 * sin(11.0 * v + 3.0*t + a);
  vec3 p = vec3(turn(t) * vec2(r + ribbon * cos(fold), 0.0),
                ribbon * sin(fold) + 48.0 * cos(t*2.0 + a));
  if (scene == 1.0) {
    float wave = sin(5.0*t+v*2.0+phase);
    p = vec3(turn(t) * vec2(116.0+wave*22.0+v*49.0,0.0), 64.0 * sin(3.0*t+a+v));
  } else if (scene == 2.0) {
    float depth = fract(u + phase * 0.08);
    vec2 ring = vec2(cos(t),sin(t));
    ring /= max(abs(ring.x),abs(ring.y));
    p = vec3(turn(depth * 1.5 + a * 0.3) * ring * (24.0+150.0*depth*depth),depth*50.0);
  }
  p.yz = turn(side * 0.67 + tilt.y*0.52 + 0.2*sin(phase)) * p.yz;
  p.xz = turn(0.35 + tilt.x*0.65 + 0.16*cos(phase)) * p.xz;
  p.xy = turn(0.56 + 0.22*sin(a) + frame * 0.4) * p.xy;
  p.xy += vec2(30.0,-37.0)*side*paired;
  float dust = pow(hash(seed+71.2), 13.0);
  p.xy += (vec2(hash(seed+7.5), hash(seed+3.1))-0.5) * (1.35 + 168.0*dust);
  gl_Position = vec4(p.xy / vec2(240.0,220.0),0.0,1.0);
  float spark = pow(noise, 23.0);
  gl_PointSize = clamp((0.73 + 0.72*noise + spark*1.1 + dust*0.45)/pixel,1.0,5.0);
  float density = 0.13 + 0.17 * pow(abs(cos(27.0*u + t*1.5)), 2.0) + spark*0.49;
  float energy = weight * density * clamp(0.88+p.z/124.0,0.3,1.6) * (1.0-0.65*dust);
  vec3 tint = side < 0.0 ? vec3(1.0,0.18,0.065) : vec3(0.14,0.43,1.0);
  light = mix(tint, vec3(1.0), spark*0.24) * energy;
}`

const fragment = `#version 300 es
precision highp float;
in vec3 light;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord-0.5;
  vec3 energy = light * max(0.0,1.0-4.0*dot(p,p));
  color = vec4(energy, max(energy.r,max(energy.g,energy.b)));
}`

function compile(gl) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  return program
}

export default class extends Controller {
  static targets = ["surface", "freeze"]

  connect() {
    this.canvas = this.surfaceTarget
    this.cover = this.element.closest(".stage")
    this.pauseLabel ||= this.freezeTarget.getAttribute("aria-label")
    this.freezeTarget.setAttribute("aria-label", this.pauseLabel)
    this.freezeTarget.setAttribute("aria-pressed", "false")
    this.paused = false
    this.motion = matchMedia("(prefers-reduced-motion: reduce)")
    this.active = false
    this.visible = false
    this.frame = null
    this.events = new AbortController()
    const options = { signal: this.events.signal }
    this.canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault()
      this.stop()
      this.program = null
      this.lost = true
    }, options)
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false
      this.refresh()
    }, options)
    this.motion.addEventListener("change", () => { this.stop(); this.refresh() }, options)
    document.addEventListener("visibilitychange", () => this.refresh(), options)
    this.element.addEventListener("pointerdown", event => {
      if (!this.active || this.motion.matches || this.paused || event.pointerType !== "touch") return
      this.rotate(0.85)
    }, options)
    this.element.addEventListener("pointermove", event => {
      if (!this.active || this.motion.matches || this.paused) return
      const box = this.element.getBoundingClientRect()
      this.tiltX(((event.clientX - box.left) / box.width - 0.5) * 1.3)
      this.tiltY(((event.clientY - box.top) / box.height - 0.5) * 1.3)
    }, options)
    for (const event of ["pointerleave", "pointercancel"]) {
      this.element.addEventListener(event, () => {
        if (!this.active || this.motion.matches || this.paused) return
        this.tiltX(0)
        this.tiltY(0)
      }, options)
    }
    this.subjects = [...this.element.querySelectorAll(".subject")]
    this.setSubject()
    this.modes = new MutationObserver(() => {
      this.setSubject()
      if (!this.active) return
      if (this.motion.matches || this.paused) {
        Object.assign(this.state, this.weights())
        return this.schedule()
      }
      gsap.to(this.state, {
        ...this.weights(), duration: 0.58, ease: "power2.inOut",
        overwrite: "auto", onUpdate: this.invalidate
      })
      this.rotate(0.13)
    })
    this.modes.observe(this.cover, { attributes: true, attributeFilter: ["data-reading", "data-frame"] })
    this.size = new ResizeObserver(() => this.schedule())
    this.size.observe(this.element)
    this.visibility = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1]
      this.visible = entry.isIntersecting
      this.refresh()
    })
    this.visibility.observe(this.element)
  }

  setSubject() {
    this.engraved = false
    for (const subject of this.subjects) {
      subject.hidden = subject.dataset.index !== this.cover.dataset.frame
      if (!subject.hidden) this.engraved = true
    }
    this.element.classList.toggle("engraved", this.engraved)
  }

  weights() {
    const mode = this.cover.dataset.reading
    return { page: Number(this.cover.dataset.frame), before: mode === "now" ? 0 : 1, now: mode === "before" ? 0 : 1 }
  }

  rotate(amount) {
    gsap.to(this.state, {
      phase: this.state.phase + amount, duration: 0.92, ease: "power3.out",
      overwrite: "auto", onUpdate: this.invalidate
    })
  }

  refresh() {
    if (!this.visible || document.hidden || this.lost) return this.stop()
    if (this.active) return
    const gl = this.gl ||= this.canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false })
    if (!gl) return
    if (!this.program) {
      this.program = compile(gl)
      if (!this.program) return
      this.u = {}
      for (const key of ["tilt", "weight", "frame", "scene", "side", "paired", "strands", "phase", "pixel"]) {
        this.u[key] = gl.getUniformLocation(this.program, key)
      }
      gl.useProgram(this.program)
      gl.clearColor(0, 0, 0, 0)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
    }
    const first = !this.state
    this.state = { x: 0, y: 0, phase: this.state?.phase ?? -0.5, ...this.weights() }
    this.active = true
    this.freezeTarget.hidden = this.motion.matches
    this.last = performance.now()
    this.invalidate = () => this.schedule()
    const tilt = { duration: 0.45, ease: "power2.out", onUpdate: this.invalidate }
    this.tiltX = gsap.quickTo(this.state, "x", { ...tilt })
    this.tiltY = gsap.quickTo(this.state, "y", { ...tilt })
    if (first && !this.motion.matches) this.rotate(0.92)
    this.schedule()
  }

  schedule() {
    if (!this.active || this.frame !== null) return
    this.frame = requestAnimationFrame(now => this.draw(now))
  }

  toggle() {
    this.paused = !this.paused
    gsap.killTweensOf(this.state)
    Object.assign(this.state, this.weights())
    this.freezeTarget.setAttribute("aria-pressed", String(this.paused))
    this.freezeTarget.setAttribute("aria-label", this.paused ? this.freezeTarget.dataset.play : this.pauseLabel)
    this.last = performance.now()
    this.schedule()
  }

  draw(time) {
    this.frame = null
    const gl = this.gl, u = this.u
    const width = this.element.clientWidth
    if (!width || !this.active) return
    const moving = !this.paused && !this.motion.matches
    if (moving) {
      this.schedule()
      if (time - this.last < 32 && !this.canvas.hidden) return
      this.state.phase += Math.min(64, time - this.last) * 0.00022
      this.last = time
    }
    const resolution = Math.min(1600, Math.round(width * Math.min(devicePixelRatio, 2)))
    if (this.canvas.width !== resolution) {
      this.canvas.width = resolution
      this.canvas.height = Math.round(resolution * 440 / 480)
    }
    const { x, y, phase, before, now } = this.state
    const strands = this.engraved ? 8 : (width < 500 ? 138 : 212)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform1f(u.pixel, 480 / resolution)
    gl.uniform1f(u.strands, strands)
    gl.uniform1f(u.phase, phase)
    gl.uniform1f(u.frame, this.state.page)
    gl.uniform1f(u.scene, this.engraved ? 3 : { living: 1, room: 2 }[this.cover.parentElement.dataset.scene] || 0)
    gl.uniform2f(u.tilt, x, y)
    gl.uniform1f(u.paired, Math.min(before, now))
    for (const [side, weight] of [[-1, before], [1, now]]) {
      if (weight === 0) continue
      gl.uniform1f(u.side, side)
      gl.uniform1f(u.weight, weight)
      gl.drawArraysInstanced(gl.POINTS, 0, 500, strands)
    }
    this.canvas.hidden = false
  }

  stop() {
    this.active = false
    this.canvas.hidden = true
    this.freezeTarget.hidden = true
    cancelAnimationFrame(this.frame)
    this.frame = null
    if (this.state) gsap.killTweensOf(this.state)
  }

  disconnect() {
    this.stop()
    this.events.abort()
    this.modes.disconnect()
    this.size.disconnect()
    this.visibility.disconnect()
    if (this.program) this.gl.deleteProgram(this.program)
    this.program = null
    this.visible = false
  }
}
