(() => {
  if (window.ziStarted || !window.isSecureContext || !("serviceWorker" in navigator)) return
  window.ziStarted = true
  const manifest = document.querySelector('link[rel="manifest"]')
  const base = new URL("./", manifest.href)
  const worker = new URL("service-worker.js", base)
  const library = "zi-notes:" + base.href
  const reader = lang => new URL("reader?lang=" + lang, base).href
  const copy = (en, fr) => document.documentElement.lang === "fr" ? fr : en
  const tools = () => document.querySelector("[data-zi-tools]")
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone
  let installPrompt
  let ready = false

  window.addEventListener("beforeinstallprompt", event => {
    if (!tools()) return
    event.preventDefault()
    installPrompt = event
  })
  window.addEventListener("appinstalled", () => {
    installPrompt = null
    if (tools()) tools().querySelector("[data-zi-install]").hidden = true
  })

  async function render() {
    const panel = tools()
    if (!panel || !ready) return
    const available = !!(await caches.match(reader("en"), { cacheName: library }))
    const status = panel.querySelector("[data-zi-status]")
    const save = panel.querySelector("[data-zi-save]")
    const remove = panel.querySelector("[data-zi-remove]")
    const install = panel.querySelector("[data-zi-install]")
    const guide = panel.querySelector("[data-zi-guide]")
    panel.hidden = false
    install.hidden = standalone()
    remove.hidden = !available
    if (available) {
      status.textContent = copy("Saved on this device. Refresh manually to include changes.", "Copie sur cet appareil. Actualisez-la pour inclure les changements.")
      save.textContent = copy("Refresh copy", "Actualiser la copie")
    }
    install.onclick = async () => {
      if (!installPrompt) {
        guide.hidden = !guide.hidden
        return
      }
      const prompt = installPrompt
      installPrompt = null
      await prompt.prompt()
    }
    save.onclick = async () => {
      save.disabled = remove.disabled = true
      status.textContent = copy("Downloading…", "Téléchargement…")
      try {
        const responses = await Promise.all(["en", "fr"].map(async lang => {
          const url = reader(lang)
          const res = await fetch(url, { credentials: "omit", cache: "no-store", redirect: "error" })
          if (!res.ok || res.headers.get("X-Ziyourmind-Page") !== "public-reader") throw new Error("Missing reader")
          return [url, res]
        }))
        const cache = await caches.open(library)
        await Promise.all(responses.map(([url, res]) => cache.put(url, res)))
        await render()
      } catch {
        status.textContent = copy("Download failed. Check your connection and storage.", "Échec du téléchargement. Vérifiez la connexion et l’espace disponible.")
      } finally {
        save.disabled = remove.disabled = false
      }
    }
    remove.onclick = async () => {
      await caches.delete(library)
      remove.hidden = true
      save.textContent = copy("Save public notes", "Télécharger les notes publiques")
      status.textContent = copy("Offline copy deleted.", "Copie hors connexion effacée.")
    }
  }

  document.addEventListener("turbo:before-visit", event => {
    if (ready && !navigator.onLine) {
      event.preventDefault()
      location.assign(event.detail.url)
    }
  })

  // Turbo fetches are not browser navigations. Use the offline reader on network failure.
  document.addEventListener("turbo:fetch-request-error", event => {
    const request = event.detail.request
    if (!ready || !request?.isSafe || event.target !== document.documentElement) return
    const url = new URL(request.url, base)
    if (!url.href.startsWith(base.href)) return
    const route = url.pathname.slice(base.pathname.length)
    if (/^(?:notes|about|ask|timeline|now|canvas|explore|manifesto|ideas\/[a-z0-9-]+)?$/.test(route)) {
      event.preventDefault()
      location.assign(url)
    }
  })

  document.addEventListener("turbo:load", render)
  async function register() {
    const previous = await navigator.serviceWorker.getRegistration(base.href)
    const existing = previous?.active || previous?.installing || previous?.waiting
    if (existing && existing.scriptURL !== worker.href) return
    await navigator.serviceWorker.register(worker, { scope: base.href, updateViaCache: "none" })
    await navigator.serviceWorker.ready
    ready = true
    await render()
  }
  register().catch(error => console.warn("Ziyourmind offline support unavailable", error))
})()
