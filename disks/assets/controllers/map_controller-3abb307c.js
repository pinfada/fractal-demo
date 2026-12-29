import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.events = new AbortController()
    const options = { signal: this.events.signal }
    const nodes = this.element.querySelectorAll("[data-node]")
    const edges = this.element.querySelectorAll("[data-ends]")
    this.resize = new ResizeObserver(() => this.draw(nodes, edges))
    this.resize.observe(this.element)
    nodes.forEach(node => this.resize.observe(node))
    const illuminate = id => {
      const connected = new Set([id])
      for (const edge of edges) {
        const ends = edge.dataset.ends.split(" ")
        const active = ends.includes(id)
        edge.classList.toggle("lit", active)
        edge.classList.toggle("dim", !!id && !active)
        if (active) ends.forEach(end => connected.add(end))
      }
      nodes.forEach(node => node.classList.toggle("dim", !!id && !connected.has(node.dataset.node)))
    }
    for (const node of nodes) {
      for (const event of ["pointerenter","focus"]) node.addEventListener(event, () => illuminate(node.dataset.node), options)
      for (const event of ["pointerleave","blur"]) node.addEventListener(event, () => illuminate(null), options)
    }
  }

  draw(nodes, edges) {
    const box = this.element.querySelector("svg").getBoundingClientRect()
    const points = new Map()
    for (const node of nodes) {
      const rect = node.getBoundingClientRect()
      const left = rect.right < box.left + box.width / 2
      const x = left ? rect.right + 12 : rect.left - 12
      points.set(node.dataset.node, { x: x - box.left, y: rect.top + rect.height / 2 - box.top, side: left ? 1 : -1 })
    }
    for (const edge of edges) {
      const [a, b] = edge.dataset.ends.split(" ").map(id => points.get(id))
      if (!a || !b) continue
      const bend = a.side === b.side
        ? Math.min(a.x, box.width * .26, 22 + Math.abs(b.y - a.y) * .44)
        : Math.abs(b.x - a.x) * .58
      edge.setAttribute("d", `M${a.x},${a.y} C${a.x + a.side * bend},${a.y} ${b.x + b.side * bend},${b.y} ${b.x},${b.y}`)
    }
  }

  disconnect() {
    this.resize.disconnect()
    this.events.abort()
  }
}
