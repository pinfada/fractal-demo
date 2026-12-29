const scope = self.registration.scope
const path = relative => new URL(relative, scope).href
const prefix = "zi-shell:" + scope + ":"
const shell = prefix + "6"
const library = "zi-notes:" + scope
const resources = ["zi-reader.js", "zi.svg", "zi-192.png", "zi-512.png", "zi-maskable-512.png", "zi-180.png"]
resources.push("fonts/averia.css", "fonts/shippori-mincho-latin-400-normal.woff2")
for (const family of ["serif", "sans"]) {
  for (const style of ["400-normal", "400-italic", "700-normal"]) {
    resources.push("fonts/averia-" + family + "-libre-latin-" + style + ".woff2")
  }
}
const files = resources.map(path)

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell)
    const urls = [...files, path("offline?lang=fr"), path("offline?lang=en")]
    await cache.addAll(urls.map(url => new Request(url, { credentials: "omit", cache: "reload", redirect: "error" })))
    await self.skipWaiting()
  })())
})

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== shell) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

async function navigate(request, url) {
  try {
    if (self.navigator.onLine === false) throw new Error("Offline")
    return await fetch(request)
  } catch {
    const lang = url.searchParams.get("lang") === "fr" ? "fr" : "en"
    const saved = await caches.match(path("reader?lang=" + lang), { cacheName: library })
    return saved || (await caches.open(shell)).match(path("offline?lang=" + lang))
  }
}

self.addEventListener("fetch", event => {
  const request = event.request
  if (request.method !== "GET" || !request.url.startsWith(scope)) return
  if (files.includes(request.url)) {
    event.respondWith(caches.match(request.url, { cacheName: shell }).then(hit => hit || fetch(request)))
    return
  }
  if (request.mode !== "navigate") return
  const url = new URL(request.url)
  const route = url.pathname.slice(new URL(scope).pathname.length)
  if (/^(?:notes|about|ask|timeline|now|canvas|explore|manifesto|ideas\/[a-z0-9-]+)?$/.test(route)) {
    event.respondWith(navigate(request, url))
  }
})
