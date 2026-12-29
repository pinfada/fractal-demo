const base = new URL("./", document.currentScript.src)
const current = location.pathname.slice(base.pathname.length).match(/^ideas\/([a-z0-9-]+)$/)
if (!location.hash && current) {
  const name = current[1]
  const note = document.querySelector('article[data-slug="' + name + '"]') || document.getElementById("note-" + name)
  note?.scrollIntoView()
}
document.getElementById("forget")?.addEventListener("click", async () => {
  await caches.delete("zi-notes:" + base.href)
  const lang = document.documentElement.lang
  location.replace(new URL("notes?lang=" + lang, base))
})
