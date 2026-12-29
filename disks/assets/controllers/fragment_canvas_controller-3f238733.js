import { Controller } from "@hotwired/stimulus"

// Controller pour gérer le drag / resize / pan des "fragments" sur un canvas
// + mode connexion (Shift+clic) pour relier des fragments entre eux
export default class extends Controller {
  static targets = ["viewport", "canvas", "fragment", "connectionsLayer"]
  static values = {
    admin: { type: Boolean, default: false },
    connections: { type: Array, default: [] }, // potentiellement utilisé côté serveur
    minWidth: { type: Number, default: 120 },
    maxWidth: { type: Number, default: 500 }
  }

  connect() {
    // --- Détection mobile ---
    this.isMobile = window.innerWidth < 768
    this.boundResize = () => { this.isMobile = window.innerWidth < 768 }
    window.addEventListener("resize", this.boundResize)

    // --- État interne ---
    this.isDragging = false
    this.isPanning = false
    this.isResizing = false
    this.activeFragment = null
    this.startX = 0
    this.startY = 0
    this.startLeft = 0
    this.startTop = 0
    this.startWidth = 0
    this.scrollStartX = 0
    this.scrollStartY = 0

    // Mode connexion
    this.isConnecting = false
    this.connectionSourceFragment = null
    this.previewLine = null

    // Gestion de l'écouteur de clic sur le SVG
    this.connectionsLayerClickAttached = false

    // Constantes internes
    this.dragZIndex = 100
    this.zIndexResetDelay = 200

    // Récupération du CSRF token Rails (si présent)
    this.csrfToken =
      document.querySelector('meta[name="csrf-token"]')?.content || null

    // Handlers bindés (pour add/removeEventListener)
    this.boundMouseMove = (event) => this.onPointerMove(event)
    this.boundMouseUp = (event) => this.onPointerUp(event)
    this.boundTouchMove = (event) => this.onTouchMoveInternal(event)
    this.boundTouchEnd = (event) => this.onPointerUp(event)
    this.boundKeyDown = (event) => this.onKeyDown(event)
    this.boundConnectionsClick = (event) => this.onConnectionsLayerClick(event)

    // Listeners globaux
    document.addEventListener("mousemove", this.boundMouseMove)
    document.addEventListener("mouseup", this.boundMouseUp)
    // Sur mobile, on enregistre le touchmove en passive pour ne pas bloquer le scroll natif
    // Sur desktop, on le met en non-passive pour pouvoir preventDefault() pendant le drag
    document.addEventListener("touchmove", this.boundTouchMove, { passive: this.isMobile })
    document.addEventListener("touchend", this.boundTouchEnd)
    document.addEventListener("keydown", this.boundKeyDown)

    // Positionner les lignes de connexion existantes après le rendu
    requestAnimationFrame(() => {
      this.updateAllConnectionLines()
      this.attachConnectionsLayerListener()
    })
  }

  disconnect() {
    // Nettoyage des listeners globaux
    window.removeEventListener("resize", this.boundResize)
    document.removeEventListener("mousemove", this.boundMouseMove)
    document.removeEventListener("mouseup", this.boundMouseUp)
    document.removeEventListener("touchmove", this.boundTouchMove)
    document.removeEventListener("touchend", this.boundTouchEnd)
    document.removeEventListener("keydown", this.boundKeyDown)

    this.detachConnectionsLayerListener()

    // On s'assure que l'état interne est propre
    this.cancelConnection()
    this.stopAll()
  }

  // ---------------------------------------------------------------------------
  // Helpers généraux
  // ---------------------------------------------------------------------------

  getPoint(event) {
    if (event.touches && event.touches[0]) return event.touches[0]
    if (event.changedTouches && event.changedTouches[0]) return event.changedTouches[0]
    return event
  }

  get minWidth() {
    return this.hasMinWidthValue ? this.minWidthValue : 120
  }

  get maxWidth() {
    return this.hasMaxWidthValue ? this.maxWidthValue : 500
  }

  // Retourne le centre d'un fragment en coordonnées relatives au canvas
  getFragmentCenter(fragmentEl) {
    if (!this.hasCanvasTarget) return { x: 0, y: 0 }

    const canvasRect = this.canvasTarget.getBoundingClientRect()
    const fragRect = fragmentEl.getBoundingClientRect()

    return {
      x: fragRect.left - canvasRect.left + fragRect.width / 2,
      y: fragRect.top - canvasRect.top + fragRect.height / 2
    }
  }

  // Trouve un élément fragment par son data-fragment-id
  findFragmentElement(fragmentId) {
    if (!this.hasCanvasTarget) return null
    return this.canvasTarget.querySelector(`[data-fragment-id="${fragmentId}"]`)
  }

  // Options par défaut pour les requêtes JSON avec CSRF
  defaultJsonHeaders() {
    const headers = { "Content-Type": "application/json" }
    if (this.csrfToken) {
      headers["X-CSRF-Token"] = this.csrfToken
    }
    return headers
  }

  // Factorisation de la logique de mise à jour d'une ligne de connexion
  withConnectionEndpoints(line, callback) {
    const sourceId = line.getAttribute("data-source-id")
    const targetId = line.getAttribute("data-target-id")
    if (!sourceId || !targetId) return

    const sourceEl = this.findFragmentElement(sourceId)
    const targetEl = this.findFragmentElement(targetId)
    if (!sourceEl || !targetEl) return

    callback(sourceEl, targetEl)
  }

  updateConnectionLinePosition(line, sourceEl, targetEl) {
    const sourceCenter = this.getFragmentCenter(sourceEl)
    const targetCenter = this.getFragmentCenter(targetEl)

    line.setAttribute("x1", sourceCenter.x)
    line.setAttribute("y1", sourceCenter.y)
    line.setAttribute("x2", targetCenter.x)
    line.setAttribute("y2", targetCenter.y)
  }

  // ---------------------------------------------------------------------------
  // Gestion du SVG overlay (connectionsLayer)
  // ---------------------------------------------------------------------------

  attachConnectionsLayerListener() {
    if (!this.hasConnectionsLayerTarget) return
    if (this.connectionsLayerClickAttached) return

    this.connectionsLayerTarget.addEventListener("click", this.boundConnectionsClick)
    this.connectionsLayerClickAttached = true
  }

  detachConnectionsLayerListener() {
    if (!this.connectionsLayerClickAttached) return
    if (this.hasConnectionsLayerTarget) {
      this.connectionsLayerTarget.removeEventListener("click", this.boundConnectionsClick)
    }
    this.connectionsLayerClickAttached = false
  }

  // Création du SVG overlay s'il n'existe pas encore
  ensureConnectionsLayer() {
    if (this.hasConnectionsLayerTarget) return
    if (!this.hasCanvasTarget) return

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.setAttribute("class", "connections-overlay")
    svg.setAttribute("data-fragment-canvas-target", "connectionsLayer")
    this.canvasTarget.appendChild(svg)

    // après création, on attache le listener de délégation
    this.attachConnectionsLayerListener()
  }

  // ---------------------------------------------------------------------------
  // Mode connexion (Shift+clic)
  // ---------------------------------------------------------------------------

  startConnection(fragmentEl) {
    if (!this.adminValue) return

    this.isConnecting = true
    this.connectionSourceFragment = fragmentEl
    fragmentEl.style.outline = "2px solid #3b82f6"
    fragmentEl.style.outlineOffset = "2px"

    // Créer une ligne de preview dans le SVG overlay
    this.ensureConnectionsLayer()
    if (this.hasConnectionsLayerTarget) {
      const center = this.getFragmentCenter(fragmentEl)
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line")
      line.setAttribute("class", "connection-preview")
      line.setAttribute("stroke", "#3b82f6")
      line.setAttribute("stroke-width", "2")
      line.setAttribute("stroke-dasharray", "4,4")
      line.setAttribute("stroke-opacity", "0.7")
      line.setAttribute("x1", center.x)
      line.setAttribute("y1", center.y)
      line.setAttribute("x2", center.x)
      line.setAttribute("y2", center.y)
      this.connectionsLayerTarget.appendChild(line)
      this.previewLine = line
    }
  }

  async completeConnection(targetFragmentEl) {
    if (!this.connectionSourceFragment) return
    if (!this.adminValue) {
      // Par sécurité, on ne crée pas de connexion si on n'est pas admin
      this.cancelConnection()
      return
    }

    const sourceId = this.connectionSourceFragment.dataset.fragmentId
    const targetId = targetFragmentEl.dataset.fragmentId

    // Pas d'auto-connexion
    if (!sourceId || !targetId || sourceId === targetId) {
      this.cancelConnection()
      return
    }

    try {
      const response = await fetch(window.appPath("/admin/fragment_connections"), {
        method: "POST",
        headers: this.defaultJsonHeaders(),
        body: JSON.stringify({
          source_fragment_id: sourceId,
          target_fragment_id: targetId
        })
      })

      if (response.ok) {
        const data = await response.json()
        this.addConnectionLine(data.id, sourceId, targetId)
      } else if (window.console && console.warn) {
        console.warn(
          "[FragmentCanvas] Échec de la création de connexion",
          response.status
        )
      }
    } catch (error) {
      if (window.console && console.warn) {
        console.warn(
          "[FragmentCanvas] Erreur réseau lors de la création de connexion",
          error
        )
      }
    }

    this.cancelConnection()
  }

  cancelConnection() {
    if (this.connectionSourceFragment) {
      this.connectionSourceFragment.style.outline = ""
      this.connectionSourceFragment.style.outlineOffset = ""
      this.connectionSourceFragment = null
    }

    if (this.previewLine) {
      this.previewLine.remove()
      this.previewLine = null
    }

    this.isConnecting = false
  }

  // Ajouter une nouvelle ligne de connexion au SVG
  addConnectionLine(connectionId, sourceId, targetId) {
    this.ensureConnectionsLayer()
    if (!this.hasConnectionsLayerTarget) return

    const sourceEl = this.findFragmentElement(sourceId)
    const targetEl = this.findFragmentElement(targetId)
    if (!sourceEl || !targetEl) return

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line")
    line.setAttribute("class", "connection-line")
    line.setAttribute("data-connection-id", connectionId)
    line.setAttribute("data-source-id", sourceId)
    line.setAttribute("data-target-id", targetId)
    line.setAttribute("stroke", "#6b7280")
    line.setAttribute("stroke-width", "2")
    line.setAttribute("stroke-dasharray", "6,4")
    line.setAttribute("stroke-opacity", "0.5")

    this.updateConnectionLinePosition(line, sourceEl, targetEl)

    // Pas besoin d'ajouter un listener individuel grâce à la délégation
    this.connectionsLayerTarget.appendChild(line)
  }

  // Mise à jour de toutes les lignes de connexion (ex: au connect)
  updateAllConnectionLines() {
    if (!this.hasConnectionsLayerTarget) return

    const lines = this.connectionsLayerTarget.querySelectorAll(".connection-line")
    lines.forEach((line) => {
      this.withConnectionEndpoints(line, (sourceEl, targetEl) => {
        this.updateConnectionLinePosition(line, sourceEl, targetEl)
      })
    })
  }

  // Mise à jour des lignes liées à un fragment spécifique
  updateConnectionLinesFor(fragmentEl) {
    if (!this.hasConnectionsLayerTarget) return

    const fragmentId = fragmentEl.dataset.fragmentId
    if (!fragmentId) return

    const lines = this.connectionsLayerTarget.querySelectorAll(
      `.connection-line[data-source-id="${fragmentId}"], .connection-line[data-target-id="${fragmentId}"]`
    )

    lines.forEach((line) => {
      this.withConnectionEndpoints(line, (sourceEl, targetEl) => {
        this.updateConnectionLinePosition(line, sourceEl, targetEl)
      })
    })
  }

  // Gestion du clic (délégué) sur le SVG overlay
  onConnectionsLayerClick(event) {
    const line = event.target.closest(".connection-line")
    if (!line) return

    event.stopPropagation()
    this.handleConnectionDeletion(line)
  }

  async handleConnectionDeletion(line) {
    if (!this.adminValue) {
      // Un non-admin ne doit pas pouvoir supprimer une connexion
      return
    }

    const connectionId = line.getAttribute("data-connection-id")
    if (!connectionId) return

    if (!confirm(document.documentElement.lang === "fr" ? "Supprimer ce lien ?" : "Delete this connection?")) return

    try {
      const response = await fetch(window.appPath(`/admin/fragment_connections/${connectionId}`), {
        method: "DELETE",
        headers: this.defaultJsonHeaders()
      })

      if (response.ok) {
        line.remove()
      } else if (window.console && console.warn) {
        console.warn(
          "[FragmentCanvas] Échec de la suppression de connexion",
          response.status
        )
      }
    } catch (error) {
      if (window.console && console.warn) {
        console.warn(
          "[FragmentCanvas] Erreur réseau lors de la suppression de connexion",
          error
        )
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------------------------

  onKeyDown(event) {
    if (event.key === "Escape" && this.isConnecting) {
      this.cancelConnection()
    }
  }

  // ---------------------------------------------------------------------------
  // Drag fragment
  // ---------------------------------------------------------------------------

  startDrag(event) {
    // Sur mobile : pas de drag
    if (this.isMobile) return

    // On ignore les clics sur le handle de resize, liens ou éléments interactifs
    if (event.target.closest("[data-resize-handle]")) return
    if (event.target.closest("a")) return
    if (event.target.closest(".interaction-bar")) return
    if (event.target.closest(".messages-panel")) return
    if (event.target.closest("button, textarea, input, select")) return

    const fragment = event.currentTarget
    if (!fragment) return

    // Mode connexion : Shift+clic sur un fragment
    if (this.adminValue && event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()

      if (this.isConnecting) {
        this.completeConnection(fragment)
      } else {
        this.startConnection(fragment)
      }
      return
    }

    const point = this.getPoint(event)

    this.isDragging = true
    this.isResizing = false
    this.isPanning = false
    this.activeFragment = fragment
    this.startX = point.clientX
    this.startY = point.clientY
    this.startLeft = fragment.offsetLeft || 0
    this.startTop = fragment.offsetTop || 0

    fragment.style.zIndex = String(this.dragZIndex)
    fragment.classList.add("dragging")

    event.preventDefault()
  }

  // ---------------------------------------------------------------------------
  // Resize fragment
  // ---------------------------------------------------------------------------

  startResize(event) {
    // Sur mobile : pas de resize
    if (this.isMobile) return

    const fragment = event.currentTarget.closest(
      "[data-fragment-canvas-target='fragment']"
    )
    if (!fragment) return

    const point = this.getPoint(event)

    this.isResizing = true
    this.isDragging = false
    this.isPanning = false
    this.activeFragment = fragment
    this.startX = point.clientX
    this.startWidth = fragment.offsetWidth

    fragment.style.zIndex = String(this.dragZIndex)

    event.preventDefault()
    event.stopPropagation()
  }

  // ---------------------------------------------------------------------------
  // Pan canvas (clic sur fond ou touch sur espace vide)
  // ---------------------------------------------------------------------------

  startPan(event) {
    // Sur mobile : pas de pan
    if (this.isMobile) return

    if (event.target.closest("[data-fragment-canvas-target='fragment']")) return
    if (!this.hasViewportTarget) return

    const point = this.getPoint(event)

    this.isPanning = true
    this.isDragging = false
    this.isResizing = false
    this.viewportTarget.style.cursor = "grabbing"
    this.startX = point.clientX
    this.startY = point.clientY
    this.scrollStartX = this.viewportTarget.scrollLeft
    this.scrollStartY = this.viewportTarget.scrollTop

    event.preventDefault()
  }

  // ---------------------------------------------------------------------------
  // Gestion des mouvements (souris + touch)
  // ---------------------------------------------------------------------------

  onPointerMove(event) {
    // Mise à jour de la preview de connexion
    if (this.isConnecting && this.previewLine && this.hasCanvasTarget) {
      const point = this.getPoint(event)
      const canvasRect = this.canvasTarget.getBoundingClientRect()
      this.previewLine.setAttribute("x2", point.clientX - canvasRect.left)
      this.previewLine.setAttribute("y2", point.clientY - canvasRect.top)
    }

    // Si aucun mode actif, on ne fait rien
    if (!(this.isDragging || this.isResizing || this.isPanning)) return

    const point = this.getPoint(event)

    if (this.isDragging) {
      this.drag(point)
    } else if (this.isResizing) {
      this.resize(point)
    } else if (this.isPanning) {
      this.pan(point)
    }
  }

  onTouchMoveInternal(event) {
    if (!(this.isDragging || this.isResizing || this.isPanning || this.isConnecting)) return

    // On bloque le scroll natif pendant les interactions
    event.preventDefault()
    this.onPointerMove(event)
  }

  drag(point) {
    if (!this.activeFragment) return

    const dx = point.clientX - this.startX
    const dy = point.clientY - this.startY
    this.activeFragment.style.left = `${this.startLeft + dx}px`
    this.activeFragment.style.top = `${this.startTop + dy}px`

    // Mise à jour des lignes de connexion liées
    this.updateConnectionLinesFor(this.activeFragment)
  }

  resize(point) {
    if (!this.activeFragment) return

    const dx = point.clientX - this.startX
    const newWidth = Math.max(
      this.minWidth,
      Math.min(this.maxWidth, this.startWidth + dx)
    )
    this.activeFragment.style.width = `${newWidth}px`

    // Mise à jour des lignes de connexion liées (le centre change avec la taille)
    this.updateConnectionLinesFor(this.activeFragment)
  }

  pan(point) {
    if (!this.hasViewportTarget) return

    const dx = point.clientX - this.startX
    const dy = point.clientY - this.startY
    this.viewportTarget.scrollLeft = this.scrollStartX - dx
    this.viewportTarget.scrollTop = this.scrollStartY - dy
  }

  // ---------------------------------------------------------------------------
  // Fin d'interaction
  // ---------------------------------------------------------------------------

  onPointerUp(_event) {
    this.stopAll()
  }

  stopAll() {
    const fragment = this.activeFragment
    const wasDragging = this.isDragging
    const wasResizing = this.isResizing

    // Reset état
    this.isDragging = false
    this.isResizing = false
    this.isPanning = false
    this.activeFragment = null

    if (this.hasViewportTarget) {
      this.viewportTarget.style.cursor = ""
    }

    if (fragment) {
      fragment.classList.remove("dragging")

      // On remet le z-index à son état initial après un petit délai
      setTimeout(() => {
        fragment.style.zIndex = ""
      }, this.zIndexResetDelay)

      // Sauvegarde côté serveur uniquement en mode admin
      if (this.adminValue && (wasDragging || wasResizing)) {
        this.savePosition(fragment)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Sauvegarde de la position côté serveur
  // ---------------------------------------------------------------------------

  savePosition(fragment) {
    const fragmentId = fragment.dataset.fragmentId
    if (!fragmentId) return
    if (!this.hasCanvasTarget) return
    if (!this.csrfToken) return

    const canvas = this.canvasTarget
    const canvasWidth = canvas.clientWidth
    const canvasHeight = canvas.clientHeight
    if (!canvasWidth || !canvasHeight) return

    const topPx = fragment.offsetTop
    const leftPx = fragment.offsetLeft

    // Conversion en pourcentage par rapport au canvas
    const topPercent = Number(((topPx / canvasHeight) * 100).toFixed(1))
    const leftPercent = Number(((leftPx / canvasWidth) * 100).toFixed(1))
    const width = fragment.offsetWidth

    fetch(window.appPath(`/admin/fragments/${fragmentId}/position`), {
      method: "PATCH",
      headers: this.defaultJsonHeaders(),
      body: JSON.stringify({
        position_x: topPercent,
        position_y: leftPercent,
        custom_width: width
      })
    }).catch((error) => {
      if (window.console && console.warn) {
        console.warn(
          `[FragmentCanvas] Échec de la sauvegarde de la position du fragment #${fragmentId}`,
          error
        )
      }
    })
  }
}
