// product-similar.js — "YOU MIGHT LIKE…" section across the bottom of the
// product page: a sideways strip of other products.
//   - one card per item, with a tile for each colour it comes in
//   - order: same type first (UniqueID hundreds: 1xx long sleeves, 2xx tees,
//     3xx boxers…), then same colour; up to MAX items
//   - drifts slowly to the right on its own and loops forever, pausing each
//     time a new set of items has come into view. Touching / scrolling it
//     yourself takes over (auto resumes after a while). Look: product.css.

(function () {
  const MAX = 10;
  const SPEED = 18;         // px per second while drifting
  const PAUSE_MS = 2500;    // pause when a new set of items is in view
  const RESUME_MS = 8000;   // after you scroll it yourself, wait this long

  const P = window.REFProducts;
  const page = document.querySelector(".page");
  const shell = document.querySelector(".product-shell");
  const id = (new URLSearchParams(location.search).get("id") || "").trim();
  if (!P || !page || !shell || !id) return;

  const type = (uid) => Math.floor((parseInt(uid, 10) || 0) / 100);
  const norm = (s) => (s || "").trim().toLowerCase();
  const itemKey = (r) => norm((r["StyleCode"] || "") + "|" + (r["Title"] || "")); // colours of one item
  const swatch = (c) => (window.REFSwatchFor ? window.REFSwatchFor(c) : "#777");

  P.loadProducts().then((rows) => {
    const me = rows.find((r) => (r["UniqueID"] || "").trim() === id);
    if (!me) return;
    const myType = type(me["UniqueID"]);
    const myColor = norm(me["ColorDescription"]);
    const myKey = itemKey(me);

    // group colours of the same item; skip this item (its colours are above)
    const groups = new Map();
    rows.forEach((r) => {
      if (!(r["UniqueID"] || "").trim() || itemKey(r) === myKey) return;
      const k = itemKey(r);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    const picks = [...groups.values()].map((variants, i) => {
      // show the variant in my colour if there is one
      const lead = variants.find((v) => norm(v["ColorDescription"]) === myColor) || variants[0];
      const s = (type(lead["UniqueID"]) === myType ? 2 : 0) +
                (variants.some((v) => norm(v["ColorDescription"]) === myColor) ? 1 : 0);
      return { lead, variants, s, i };
    }).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, MAX);
    if (!picks.length) return;

    const box = document.createElement("section");
    box.className = "similar";
    box.setAttribute("aria-label", "You might like");
    box.innerHTML = '<div class="similar-head">YOU MIGHT LIKE…</div><div class="similar-track"></div>';
    const track = box.querySelector(".similar-track");

    picks.forEach(({ lead, variants }) => {
      const uid = (lead["UniqueID"] || "").trim();
      const a = document.createElement("a");
      a.className = "similar-item";
      a.href = "product.html?id=" + encodeURIComponent(uid);

      const media = document.createElement("div");
      media.className = "similar-media";
      const img = document.createElement("img");
      img.src = P.imagePath(uid, 1);
      img.alt = lead["Title"] || "";
      img.loading = "lazy";
      img.draggable = false;
      img.addEventListener("error", () => a.remove(), { once: true });
      const back = document.createElement("img");          // flips on hover, like the hall
      back.className = "similar-back";
      back.src = P.imagePath(uid, 2);
      back.alt = "";
      back.loading = "lazy";
      back.draggable = false;
      back.addEventListener("error", () => back.remove(), { once: true });
      media.append(img, back);

      const name = document.createElement("div");
      name.className = "similar-name";
      name.textContent = lead["Title"] || "";

      // colour tiles (one per colour this item comes in)
      const tiles = document.createElement("div");
      tiles.className = "similar-tiles";
      if (variants.length > 1) variants.forEach((v) => {   // only when it comes in 2+ colours
        const t = document.createElement("span");
        t.className = "similar-tile";
        t.title = v["ColorDescription"] || "";
        t.style.backgroundColor = swatch(v["ColorDescription"]);
        tiles.appendChild(t);
      });

      const price = document.createElement("div");
      price.className = "similar-price";
      P.renderPrice(price, lead);

      a.append(media, name);
      if (tiles.children.length) a.append(tiles);
      a.append(price);
      track.appendChild(a);
    });

    shell.after(box);
    autoDrift(track);
  }).catch(() => {});

  // ----- slow drift to the right, looping forever -----
  // The items are repeated after themselves, so when the first set has
  // scrolled out of view it jumps back by exactly one set — you can't see
  // the jump, so it reads as one endless strip.
  function autoDrift(track) {
    const originals = [...track.children];
    if (!originals.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // width of one set (distance from the first item to its first copy)
    let setW = 0;
    const addCopies = () => {
      originals.forEach((el) => {
        const c = el.cloneNode(true);
        c.setAttribute("aria-hidden", "true");
        c.tabIndex = -1;
        track.appendChild(c);
      });
    };
    const measure = () => {
      const first = track.children[0], copy = track.children[originals.length];
      setW = copy ? copy.offsetLeft - first.offsetLeft : 0;
    };
    addCopies(); measure();
    // short lists: keep adding copies until there's always more to scroll into
    let guard = 0;
    while (setW > 0 && track.scrollWidth < setW + track.clientWidth * 1.5 && guard++ < 10) addCopies();
    if (!(setW > 0) || reduce) return;

    let pos = track.scrollLeft, segStart = pos, pausedUntil = 0, userUntil = 0, last = 0, visible = true;
    const hold = () => { userUntil = performance.now() + RESUME_MS; };
    ["pointerdown", "touchstart", "wheel"].forEach((ev) =>
      track.addEventListener(ev, hold, { passive: true }));
    // a scroll that isn't where we put it = you scrolled it
    track.addEventListener("scroll", () => {
      if (Math.abs(track.scrollLeft - pos) > 3) hold();
      // you can keep scrolling right forever too
      if (track.scrollLeft >= setW * 2) { track.scrollLeft -= setW; pos = track.scrollLeft; }
    }, { passive: true });
    window.addEventListener("resize", measure);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(track);
    }

    function frame(now) {
      const dt = last ? Math.min(100, now - last) / 1000 : 0;
      last = now;
      if (visible && now >= userUntil && now >= pausedUntil) {
        if (Math.abs(pos - track.scrollLeft) > 3) { pos = segStart = track.scrollLeft; } // you moved it
        pos += SPEED * dt;
        if (pos >= setW) { pos -= setW; segStart -= setW; }   // loop (invisible jump)
        track.scrollLeft = pos;
        if (pos - segStart >= track.clientWidth) { segStart = pos; pausedUntil = now + PAUSE_MS; } // new set in view
      }
      requestAnimationFrame(frame);
    }
    // desktop: start after a short look; phones: start right away
    pausedUntil = window.matchMedia("(max-width: 800px)").matches ? 0 : performance.now() + PAUSE_MS;
    requestAnimationFrame(frame);
  }
})();
