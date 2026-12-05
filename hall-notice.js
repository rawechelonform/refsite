// hall-notice.js — DISTRIBUTION NOTICE pop-up with a countdown, on top of the
// Common Hall page. Dates/numbers live in shop-settings.js (allocation).
// The wording lives in shop.html (#hallNotice) — edit it there.
//
// Before opening: counts down to opening. It stays up the whole time — it
//                 can't be closed. The page still scrolls behind it.
// During:         not shown — the "PRE-ORDER CLOSES IN" bar takes over
//                 (if the page is open at the moment pre-orders open, it
//                 reloads itself to switch over).
// After:          not shown — the "BATCH 001 — CLOSED" bar takes over
//                 (preorder-bar.js).

(function () {
  const s = (window.REFShopSettings || {}).allocation;
  const box = document.getElementById("hallNotice");
  if (!box || !s || !s.show) return;

  const opens = new Date(s.opens);
  const closes = new Date(s.closes);
  if (isNaN(opens) || isNaN(closes)) return;

  // Same open/closed switch as the rest of the shop (incl. ?preview=open)
  const P = window.REFProducts;
  if (!P || P.orderingPhase() !== "before") return; // only before opening

  // "FEBRUARY 1, 2027 – FEBRUARY 15, 2027"
  const fmt = (d) => d.toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York",
  }).toUpperCase();
  const dates = `${fmt(opens)} – ${fmt(closes)}`;

  const $ = (sel) => box.querySelector(sel);
  const set = (sel, text) => box.querySelectorAll(sel).forEach((el) => { el.textContent = text; });
  set("[data-notice-no]", s.notice);
  // RetroByte's zero has a dot in the middle — show the letter O instead
  // (screen readers still get the real number from aria-label)
  set("[data-notice-batch]", String(s.batch).replace(/0/g, "O"));
  const batchEl = box.querySelector(".hall-notice-batch");
  if (batchEl) batchEl.setAttribute("aria-label", "BATCH " + s.batch);
  set("[data-notice-dates]", dates);

  // DD HH MM SS, with the shared load-in scramble (products-data.js)
  const CELLS = ["[data-clock-d]", "[data-clock-h]", "[data-clock-m]", "[data-clock-s]"];
  P.runCountdown(CELLS.length, (locked) => {
    if (P.orderingPhase() !== "before") { location.reload(); return false; } // pre-orders just opened
    const t = P.timeLeft(opens);
    [t.d, t.h, t.m, t.s].forEach((n, i) => set(CELLS[i], locked(i) ? P.pad2(n) : P.randomDigits(2)));
  });
  box.hidden = false;
})();
