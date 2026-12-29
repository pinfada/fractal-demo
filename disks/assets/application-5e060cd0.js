// Configure your import map in config/importmap.rb. Read more: https://github.com/rails/importmap-rails
import "@hotwired/turbo-rails"
document.addEventListener("turbo:load", () => {
  if (document.querySelector("[data-direct-upload-url]")) {
    import("@rails/activestorage").then(storage => storage.start())
  }
})
// Préfixe de montage (voir la meta app-root du layout). Toute requête vers un
// chemin absolu doit passer par ici : sous un sous-chemin, « /api/likes »
// désigne la racine du domaine, pas l'application — la requête sort du site.
window.appPath = (chemin) => {
  const racine = document.querySelector('meta[name="app-root"]')?.content || ""
  return `${racine}${chemin}`
}

import "controllers"
