// The page ChatGPT and Claude show inside the chat for show_properties. It runs in
// their sandboxed iframe, so it's a single self-contained document that talks to
// the host with the MCP Apps messages (JSON-RPC over postMessage):
// https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx
// Property data is written by agents: always render it with textContent, never as HTML.
export const PROPERTY_CARDS_HTML = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Propiedades de Conexory</title>
<style>
:root {
  color-scheme: light dark;
  --surface: light-dark(#ffffff, #1f1f1f);
  --soft: light-dark(#efefef, #2e2e2e);
  --line: light-dark(#e2e2e2, #3d3d3d);
  --text: light-dark(#000000, #ffffff);
  --muted: light-dark(#5e5e5e, #b8b8b8);
}
* { box-sizing: border-box; margin: 0; }
body { background: transparent; color: var(--text); font: 14px/1.4 var(--font-sans, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); }
.track { display: flex; gap: 12px; padding: 2px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 2px; scrollbar-width: none; }
.track::-webkit-scrollbar { display: none; }
.card { flex: 0 0 min(264px, 82vw); display: flex; flex-direction: column; overflow: hidden; scroll-snap-align: start; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.single .card { flex: 0 1 380px; }
.photo { position: relative; aspect-ratio: 4 / 3; background: var(--soft); }
.photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.empty { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 13px; }
.badge { position: absolute; top: 10px; left: 10px; padding: 3px 10px; border-radius: 999px; background: rgb(0 0 0 / .75); color: #fff; font-size: 12px; font-weight: 600; }
.info { flex: 1; padding: 12px 14px 0; }
.price { font-size: 18px; font-weight: 700; line-height: 1.25; }
.title { display: -webkit-box; margin-top: 4px; overflow: hidden; font-size: 14px; font-weight: 500; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.details { margin-top: 4px; color: var(--muted); font-size: 13px; }
.actions { display: flex; gap: 8px; padding: 12px 14px 14px; }
.action { flex: 1; min-height: 44px; display: grid; place-items: center; padding: 0 12px; border: 1px solid var(--line); border-radius: 999px; color: var(--text); font-size: 14px; font-weight: 600; text-align: center; text-decoration: none; }
.action.primary { background: var(--text); border-color: var(--text); color: var(--surface); }
.nav { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 2px 2px; }
.nav button { width: 44px; height: 44px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--text); font-size: 18px; cursor: pointer; }
.nav button:disabled { opacity: .35; cursor: default; }
.nav[hidden] { display: none; }
:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
</style>
</head>
<body>
<main id="cards"></main>
<script>
(function () {
  var root = document.getElementById("cards")
  var INITIALIZE_ID = 1
  var nextId = 2

  function send(message) {
    window.parent.postMessage(Object.assign({ jsonrpc: "2.0" }, message), "*")
  }

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text) node.textContent = text
    return node
  }

  function openLink(url) {
    // ChatGPT documents its own call for links; the rest use the standard one.
    if (window.openai && window.openai.openExternal) window.openai.openExternal({ href: url })
    else send({ id: nextId++, method: "ui/open-link", params: { url: url } })
  }

  function action(label, url, property, primary) {
    var link = el("a", primary ? "action primary" : "action", label)
    link.href = url
    link.target = "_blank"
    link.rel = "noopener"
    link.setAttribute("aria-label", label + ": " + property.title)
    link.addEventListener("click", function (event) {
      event.preventDefault()
      openLink(url)
    })
    return link
  }

  function photo(property) {
    var box = el("div", "photo")
    if (property.photoUrl) {
      var img = el("img")
      img.src = property.photoUrl
      img.alt = property.title
      img.loading = "lazy"
      img.addEventListener("error", function () {
        img.replaceWith(el("div", "empty", "No pudimos cargar la foto"))
      })
      box.append(img)
    } else {
      box.append(el("div", "empty", "Sin fotos"))
    }
    if (!property.published) box.append(el("span", "badge", "Oculta"))
    return box
  }

  function card(property, single) {
    var article = el("article", "card")
    var info = el("div", "info")
    info.append(
      el("p", "price", property.price),
      el("h2", "title", property.title),
      el("p", "details", property.details)
    )
    var actions = el("div", "actions")
    if (!property.photoUrl) actions.append(action("Agregar fotos", property.editUrl, property, true))
    else if (!property.publicUrl) actions.append(action("Editar", property.editUrl, property, true))
    else {
      actions.append(action("Ver ficha", property.publicUrl, property, true))
      if (single) actions.append(action("Editar", property.editUrl, property, false))
    }
    article.append(photo(property), info, actions)
    return article
  }

  function navigation(track) {
    var nav = el("div", "nav")
    var previous = el("button", "", "\\u2190")
    var next = el("button", "", "\\u2192")
    previous.type = next.type = "button"
    previous.setAttribute("aria-label", "Propiedades anteriores")
    next.setAttribute("aria-label", "Propiedades siguientes")
    function move(direction) {
      var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
      track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" })
    }
    function update() {
      var end = track.scrollWidth - track.clientWidth
      nav.hidden = end <= 1
      previous.disabled = track.scrollLeft <= 1
      next.disabled = track.scrollLeft >= end - 1
    }
    previous.addEventListener("click", function () { move(-1) })
    next.addEventListener("click", function () { move(1) })
    track.addEventListener("scroll", update, { passive: true })
    new ResizeObserver(update).observe(track)
    nav.append(previous, next)
    return nav
  }

  function render(data) {
    var properties = (data && data.properties) || []
    var single = properties.length === 1
    var track = el("div", single ? "track single" : "track")
    properties.forEach(function (property) { track.append(card(property, single)) })
    root.replaceChildren(track)
    if (!single) root.append(navigation(track))
  }

  function applyContext(context) {
    if (!context) return
    var style = document.documentElement.style
    if (context.theme === "light" || context.theme === "dark") style.colorScheme = context.theme
    var font = context.styles && context.styles.variables && context.styles.variables["--font-sans"]
    if (font) style.setProperty("--font-sans", font)
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return
    var message = event.data
    if (!message || message.jsonrpc !== "2.0") return
    if (message.id === INITIALIZE_ID && message.result) {
      applyContext(message.result.hostContext)
      send({ method: "ui/notifications/initialized", params: {} })
      new ResizeObserver(function () {
        send({
          method: "ui/notifications/size-changed",
          params: { width: root.scrollWidth, height: Math.ceil(root.getBoundingClientRect().height) }
        })
      }).observe(root)
    } else if (message.method === "ui/notifications/tool-result") {
      render(message.params && message.params.structuredContent)
    } else if (message.method === "ui/notifications/host-context-changed") {
      applyContext(message.params)
    } else if (message.method === "ui/resource-teardown" || message.method === "ping") {
      send({ id: message.id, result: {} })
    }
  })

  send({
    id: INITIALIZE_ID,
    method: "ui/initialize",
    params: {
      appInfo: { name: "conexory-property-cards", version: "1.0.0" },
      appCapabilities: { availableDisplayModes: ["inline"] },
      protocolVersion: "2026-01-26"
    }
  })
})()
</script>
</body>
</html>
`
