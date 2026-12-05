// preorder-bar.js — thin bar under the menubar (dates in shop-settings.js →
// allocation; ?preview=open shows the open bar early in your own browser).
//   While pre-orders are open: "PRE-ORDER CLOSES IN 60 DAYS [HH:MM:SS]" on
//     the Common Hall + product pages.
//   Before they open: "PRE-ORDERS FOR BATCH 001 OPEN FEBRUARY 1 – 15, 2027.
//     NOTIFY ME." on the Common Hall + product pages (upright phones:
//     "PRE-ORDERS OPEN FEB 1 – 15, 2027. NOTIFY ME.").
//   After they close: "BATCH 001 — CLOSED. NOTIFY ME OF BATCH 002." on the
//     Common Hall + product pages.
//   ("NOTIFY ME" → the Glitch Report sign-up)
// Look: preorder-bar.css.

(function () {
  const P = window.REFProducts;
  const a = (window.REFShopSettings || {}).allocation;
  if (!P || !a) return;
  const closes = new Date(a.closes);
  if (isNaN(closes)) return;

  // Common Hall: the bar starts just under the "COMMON HALL" title, scrolls
  // up with the page, then sticks under the menubar. It lives in a
  // zero-height "anchor" so the title and shirts don't move at all.
  // Other pages (product): pinned under the menubar the whole time.
  const hallTitle = document.querySelector(".coming-soon");
  const hallText = hallTitle && hallTitle.querySelector("span");

  const phase = P.orderingPhase();
  if (phase === "always") return;
  const notice = phase !== "during"; // before or after: words, no clock
  const batch = String(a.batch || "");

  const bar = document.createElement("div");
  bar.className = "preorder-bar";
  if (phase === "before") {
    // "FEBRUARY 1 – 15, 2027" (or "JANUARY 25 – FEBRUARY 8, 2027")
    const opens = new Date(a.opens);
    const part = (d, opts) => d.toLocaleDateString("en-US", { ...opts, timeZone: "America/New_York" }).toUpperCase();
    const range = (month) => {
      const [m1, d1, m2, d2, y] = [
        part(opens, { month }), part(opens, { day: "numeric" }),
        part(closes, { month }), part(closes, { day: "numeric" }), part(closes, { year: "numeric" }),
      ];
      return m1 === m2 ? `${m1} ${d1} – ${d2}, ${y}` : `${m1} ${d1} – ${m2} ${d2}, ${y}`;
    };
    bar.classList.add("is-closed");
    bar.innerHTML =
      '<span class="preorder-bar-label">' +
        `<span class="pb-long">PRE-ORDERS FOR BATCH ${batch} OPEN ${range("long")}.</span>` +
        `<span class="pb-short">PRE-ORDERS OPEN ${range("short")}.</span>` +   // "FEB 1 – 15, 2027"
      "</span>" +
      `<span class="preorder-bar-label"><a href="glitchreport.html?list=batch">NOTIFY ME</a>.</span>`;
  } else if (phase === "after") {
    // "001" → "002" (keeps the zeros)
    const next = String((parseInt(batch, 10) || 0) + 1).padStart(batch.length, "0");
    bar.classList.add("is-closed");
    bar.innerHTML =
      `<span class="preorder-bar-label">BATCH ${batch} — CLOSED.</span>` +
      `<span class="preorder-bar-label"><a href="glitchreport.html?list=batch">NOTIFY ME</a> OF BATCH ${next}.</span>`;
  } else {
    bar.setAttribute("role", "timer");
    bar.innerHTML =
      '<span class="preorder-bar-label">PRE-ORDER CLOSES IN</span>' +
      '<span class="preorder-bar-clock"><span class="pb-days"></span> <span class="pb-unit"></span> [<b></b>]</span>';
  }
  let anchor = null;
  if (hallTitle) {
    anchor = document.createElement("div");
    anchor.className = "preorder-bar-anchor";
    anchor.appendChild(bar);
    bar.classList.add("in-hall");
    hallTitle.after(anchor);
  } else {
    document.body.appendChild(bar);
  }
  const HALL_GAP = 10;  // Common Hall: px between the title's letters and the bar
  // px between the menubar and the bar once it's at the top — the same on the
  // Common Hall (after it sticks) and the product page. Raise/lower it here.
  const MENU_GAP = 0;
  const daysEl = bar.querySelector(".pb-days");
  const unitEl = bar.querySelector(".pb-unit");
  const out = bar.querySelector("b");

  // Sit right under the menubar (wherever it actually is — it moves to the
  // top edge as you scroll)
  // Stays invisible until the menubar has loaded (it arrives a moment after
  // the page), so it never shows in the wrong spot first.
  function place() {
    const menu = document.querySelector(".site-header");
    if (!menu) return;
    const wrap = menu.closest(".top-margin") || menu;

    if (anchor) {
      // where it sticks: just under the menubar once it's at the top edge
      anchor.style.top = (wrap.offsetHeight + MENU_GAP) + "px";
      // where it starts: HALL_GAP under the title's letters. Measure with no
      // margins, then pull it up by the difference — and push back down by
      // the same amount (minus the page's flex gap) so nothing below moves.
      anchor.style.position = "static"; // measure where it really sits, not stuck
      anchor.style.marginTop = "0px";
      anchor.style.marginBottom = "0px";
      const flexGap = parseFloat(getComputedStyle(anchor.parentElement).rowGap) || 0;
      const natural = anchor.getBoundingClientRect().top;
      const want = (hallText || hallTitle).getBoundingClientRect().bottom + HALL_GAP;
      const pull = natural - want;
      anchor.style.marginTop = -pull + "px";
      anchor.style.marginBottom = (pull - flexGap) + "px";
      anchor.style.position = "";
    } else {
      bar.style.top = (Math.max(0, wrap.getBoundingClientRect().bottom) + MENU_GAP) + "px";
    }
    bar.classList.add("is-placed");
  }
  let queued = false;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; place(); }); } };
  if (!anchor) window.addEventListener("scroll", queue, { passive: true }); // hall: sticky does it
  window.addEventListener("resize", queue);
  const slot = document.querySelector("[data-menubar]");
  if (slot) new MutationObserver(queue).observe(slot, { childList: true, subtree: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  window.addEventListener("load", queue);
  window.addEventListener("hall-layout", queue); // shop.js moved the title/shirts
  place();

  // Product page: push the page content down by the bar's height so nothing
  // hides behind it (the Common Hall has enough room above the title already)
  if (!anchor && document.querySelector(".buy-button") && slot) {
    const spacer = document.createElement("div");
    spacer.className = "preorder-bar-spacer";
    spacer.style.height = (bar.offsetHeight + MENU_GAP) + "px";
    slot.after(spacer);
  }

  if (notice) return; // no clock

  // "60 DAYS [HH:MM:SS]", with the shared load-in scramble (products-data.js)
  P.runCountdown(4, (locked) => {
    const t = P.timeLeft(closes);
    const days = String(t.d);
    daysEl.textContent = locked(0) ? days : P.randomDigits(days.length);   // "60"
    unitEl.textContent = t.d === 1 ? "DAY" : "DAYS";                       // same font as the label
    out.textContent = [t.h, t.m, t.s]
      .map((n, i) => (locked(i + 1) ? P.pad2(n) : P.randomDigits(2)))
      .join(":");                                                          // [HH:MM:SS]
    if (t.left === 0) { location.reload(); return false; }                 // window just closed
  });
})();
