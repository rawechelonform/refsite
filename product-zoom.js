// product-zoom.js — click a product photo → all photos open full size on top
// of the whole page, with small previews down the left side.
//   - scroll through the photos, or click a preview to jump to it
//   - ← / → (or ↑ / ↓) keys go to the previous / next photo
//   - X (or Esc) closes it
// Opens at the photo you clicked. Look: product.css (.zoom-view).

(function () {
  const stack = document.getElementById("imageStack");
  if (!stack) return;

  let view = null, bigs = [], thumbs = [], current = 0, scrollRaf = 0;

  function close() {
    if (!view) return;
    view.remove();
    view = null;
    document.documentElement.classList.remove("zoom-open");
    document.removeEventListener("keydown", onKey);
  }

  function goTo(i, smooth) {
    if (!view || !bigs.length) return;
    i = Math.max(0, Math.min(bigs.length - 1, i));
    setCurrent(i);
    view.scrollTo({ top: bigs[i].offsetTop, behavior: smooth ? "smooth" : "auto" });
  }

  // swap in the full-quality PNG for photo i, once it has downloaded
  // (stays on the WebP if there's no PNG)
  function upgrade(i) {
    const big = bigs[i];
    if (!big || !big.dataset.full) return;
    const full = big.dataset.full;
    delete big.dataset.full;
    const hi = new Image();
    hi.onload = () => { big.src = full; };
    hi.src = full;
  }

  function setCurrent(i) {
    current = i;
    [i, i - 1, i + 1].forEach(upgrade); // this photo + its neighbours
    thumbs.forEach((t, n) => t.classList.toggle("is-current", n === i));
    // keep the current preview in the middle of the column
    const t = thumbs[i], rail = t && t.parentElement;
    if (t && rail) {
      const want = t.offsetTop + t.offsetHeight / 2 - rail.clientHeight / 2;
      rail.scrollTo({ top: want, behavior: rail.dataset.ready ? "smooth" : "auto" });
    }
  }

  // which photo fills most of the screen right now
  function trackScroll() {
    cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(() => {
      if (!view) return;
      const mid = view.scrollTop + view.clientHeight / 2;
      let i = 0;
      bigs.forEach((b, n) => { if (b.offsetTop <= mid) i = n; });
      if (i !== current) setCurrent(i);
    });
  }

  function onKey(e) {
    if (e.key === "Escape") { close(); return; }
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); goTo(current + 1, true); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); goTo(current - 1, true); }
  }

  function open(clicked) {
    const imgs = [...stack.querySelectorAll("img")];
    if (!imgs.length) return;

    view = document.createElement("div");
    view.className = "zoom-view";
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-modal", "true");
    view.setAttribute("aria-label", "Product photos, full size");

    const x = document.createElement("button");
    x.type = "button";
    x.className = "zoom-close";
    x.setAttribute("aria-label", "Close full-size photos");
    // pixel X (5×5 grid), drawn so it's exactly centered in the box
    const px = [[0,0],[4,0],[1,1],[3,1],[2,2],[1,3],[3,3],[0,4],[4,4]];
    x.innerHTML = '<svg viewBox="0 0 5 5" aria-hidden="true">' +
      px.map(([cx, cy]) => `<rect x="${cx}" y="${cy}" width="1" height="1" fill="currentColor"/>`).join("") +
      "</svg>";
    x.addEventListener("click", close);

    const rail = document.createElement("nav");
    rail.className = "zoom-rail";
    rail.setAttribute("aria-label", "Photo previews");

    const list = document.createElement("div");
    list.className = "zoom-list";

    bigs = []; thumbs = [];
    let start = 0;
    imgs.forEach((img, i) => {
      const src = img.currentSrc || img.src;

      // starts as the WebP already on the page (instant); swapped for the
      // full-quality PNG once you're on it (upgrade() below)
      const big = document.createElement("img");
      big.src = src;
      if (img.dataset.full) big.dataset.full = img.dataset.full;
      big.alt = img.alt;
      big.decoding = "async";
      list.appendChild(big);
      bigs.push(big);

      const t = document.createElement("button");
      t.type = "button";
      t.className = "zoom-thumb";
      t.setAttribute("aria-label", "Photo " + (i + 1));
      const ti = document.createElement("img");
      ti.src = src;
      ti.alt = "";
      // previews get their height as they load — keep the current one centered
      ti.addEventListener("load", () => {
        if (!view) return;
        const r = view.querySelector(".zoom-rail");
        const ready = r.dataset.ready; delete r.dataset.ready;
        setCurrent(current);
        if (ready) r.dataset.ready = ready;
      }, { once: true });
      t.appendChild(ti);
      t.addEventListener("click", () => goTo(i, true));
      rail.appendChild(t);
      thumbs.push(t);

      if (img === clicked) start = i;
    });

    view.append(rail, list, x);
    document.body.appendChild(view);
    document.documentElement.classList.add("zoom-open");
    document.addEventListener("keydown", onKey);
    view.addEventListener("scroll", trackScroll, { passive: true });

    // start at the photo that was clicked (once it has its size)
    setCurrent(start);
    rail.dataset.ready = "1"; // from now on the column slides smoothly
    const target = bigs[start];
    const go = () => goTo(start, false);
    target.complete ? go() : target.addEventListener("load", go, { once: true });
    // earlier photos loading in can shift things — settle once all are in
    Promise.all(bigs.slice(0, start).map((b) => b.complete ? 0 : new Promise((r) => b.addEventListener("load", r, { once: true })))).then(go);
  }

  stack.addEventListener("click", (e) => {
    const img = e.target.closest && e.target.closest("img");
    if (img && stack.contains(img)) open(img);
  });
})();
