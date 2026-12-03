// preorder-bar.js — thin "PRE-ORDER CLOSES IN 60 DAYS [HH:MM:SS]" bar that
// stays under the menubar on the Common Hall + product pages, only while
// pre-orders are open (dates in shop-settings.js → allocation; ?preview=open
// shows it early in your own browser). Look: preorder-bar.css.

(function () {
  const P = window.REFProducts;
  const a = (window.REFShopSettings || {}).allocation;
  if (!P || !a || P.orderingPhase() !== "during") return;
  const closes = new Date(a.closes);
  if (isNaN(closes)) return;

  const bar = document.createElement("div");
  bar.className = "preorder-bar";
  bar.setAttribute("role", "timer");
  bar.innerHTML =
    '<span class="preorder-bar-label">PRE-ORDER CLOSES IN</span>' +
    '<span class="preorder-bar-clock"><span class="pb-days"></span> <span class="pb-unit"></span> [<b></b>]</span>';
  // Common Hall: the bar starts just under the "COMMON HALL" title, scrolls
  // up with the page, then sticks under the menubar. It lives in a
  // zero-height "anchor" so the title and shirts don't move at all.
  // Other pages (product): pinned under the menubar the whole time.
  const hallTitle = document.querySelector(".coming-soon");
  const hallText = hallTitle && hallTitle.querySelector("span");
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

  const pad = (n) => String(n).padStart(2, "0");

  // Load-in scramble: numbers flicker, then lock onto the real countdown one
  // after another, left to right (days → seconds). Same feel as the notice.
  const SCRAMBLE_MS = 700;   // all scrambling before the first lock
  const STAGGER_MS = 220;    // gap between each number locking in
  const reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startAt = Date.now();
  const lockAt = (i) => reduceMotion ? 0 : startAt + SCRAMBLE_MS + i * STAGGER_MS;
  const scrambleEnd = lockAt(3);
  const randomDigits = (len) => Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join("");

  function draw() {
    const now = Date.now();
    const left = Math.max(0, Math.floor((closes - now) / 1000));
    const days = Math.floor(left / 86400);
    const parts = [
      Math.floor((left % 86400) / 3600),
      Math.floor((left % 3600) / 60),
      left % 60,
    ].map(pad);
    const dayTxt = String(days);
    const d = now >= lockAt(0) ? dayTxt : randomDigits(dayTxt.length);
    daysEl.textContent = d;                                             // "60"
    unitEl.textContent = days === 1 ? "DAY" : "DAYS";                   // same font as the label
    out.textContent = parts
      .map((p, i) => (now >= lockAt(i + 1) ? p : randomDigits(2)))
      .join(":");                                                       // [HH:MM:SS]
    return left;
  }

  const scrambler = setInterval(() => {
    draw();
    if (Date.now() >= scrambleEnd) clearInterval(scrambler);
  }, 45);
  draw();
  const timer = setInterval(() => {
    if (Date.now() < scrambleEnd) return;
    if (draw() === 0) { clearInterval(timer); location.reload(); } // window just closed
  }, 1000);
})();
