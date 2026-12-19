/**
 * Versioned blocks.css. Squarespace Header: replace
 *   <link rel="stylesheet" href="https://schema.alanranger.com/styles/blocks.css?v=2026-11-04">
 * with
 *   <script src="https://schema.alanranger.com/loaders/blocks-css.js"></script>
 * The query string follows the hosted file (ETag / content hash). No date to bump by hand.
 */
(function () {
  var CSS = "https://schema.alanranger.com/styles/blocks.css";
  var MANIFEST = "https://schema.alanranger.com/styles/blocks-manifest.json";
  var FALLBACK = "b5f88c9589";

  function add(v) {
    var href = CSS + "?v=" + encodeURIComponent(v || FALLBACK);
    var el = document.getElementById("ar-blocks-css");
    if (el) {
      el.href = href;
      return;
    }
    el = document.createElement("link");
    el.id = "ar-blocks-css";
    el.rel = "stylesheet";
    el.href = href;
    (document.head || document.documentElement).appendChild(el);
  }

  function fromHead(r) {
    var e = r.headers.get("etag");
    if (e) return e.replace(/^W\//, "").replace(/"/g, "");
    return r.headers.get("last-modified") || FALLBACK;
  }

  add(FALLBACK);
  fetch(CSS + "?t=" + Date.now(), { method: "HEAD", cache: "no-store" })
    .then(function (r) {
      add(fromHead(r));
    })
    .catch(function () {
      fetch(MANIFEST + "?t=" + Date.now(), { cache: "no-store" })
        .then(function (r) {
          return r.json();
        })
        .then(function (m) {
          if (m && m.content) add(m.content);
        })
        .catch(function () {});
    });
})();
