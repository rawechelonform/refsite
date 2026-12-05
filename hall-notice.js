// hall-notice.js — DISTRIBUTION NOTICE pop-up with a countdown, on top of the
// Common Hall page. Dates/numbers live in shop-settings.js (allocation).
// The wording lives in shop.html (#hallNotice) — edit it there.
//
// Before opening: counts down to opening.
// During:         not shown — the "PRE-ORDER CLOSES IN" bar takes over
//                 (if the page is open at the moment pre-orders open, it
//                 reloads itself to switch over).
// After:          shows 00:00:00 and "closed".
// It stays up the whole time — it can't be closed. The page still scrolls
// and the shirts can still be clicked behind it.

(function () {
  const s = (window.REFShopSettings || {}).allocation;
  const box = document.getElementById("hallNotice");
  if (!box || !s || !s.show) return;

  const opens = new Date(s.opens);
  const closes = new Date(s.closes);
  if (isNaN(opens) || isNaN(closes)) return;

  // Same open/closed switch as the rest of the shop (incl. ?preview=open)
  const P = window.REFProducts;
  if (!P || P.orderingPhase() === "during") return; // pre-order mode: no notice

  // Text that changes with the phase
  const PHASES = {
    before: { until: "TIME UNTIL PRE-ORDER OPENING", status: "STAND BY FOR ALLOCATION" },
    during: { until: "TIME UNTIL PRE-ORDER CLOSING", status: "ALLOCATION IN PROGRESS" },
    after:  { until: "ALLOCATION PERIOD CLOSED",  status: "AWAIT FURTHER NOTICE" },
  };

  const fmt = (d) => d.toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York",
  }).toUpperCase();

  const $ = (sel) => box.querySelector(sel);
  const set = (sel, text) => box.querySelectorAll(sel).forEach((el) => { el.textContent = text; });
  set("[data-notice-no]", s.notice);
  // RetroByte's zero has a dot in the middle — show the letter O instead
  // (screen readers still get the real number from aria-label)
  set("[data-notice-batch]", String(s.batch).replace(/0/g, "O"));
  const batchEl = box.querySelector(".hall-notice-batch");
  if (batchEl) batchEl.setAttribute("aria-label", "BATCH " + s.batch);
  set("[data-notice-opens]", fmt(opens));
  set("[data-notice-closes]", fmt(closes));

  // DD HH MM SS, with the shared load-in scramble (products-data.js)
  const CELLS = ["[data-clock-d]", "[data-clock-h]", "[data-clock-m]", "[data-clock-s]"];
  P.runCountdown(CELLS.length, (locked) => {
    const phase = P.orderingPhase();
    if (phase === "during") { location.reload(); return false; } // pre-orders just opened
    const t = P.timeLeft(phase === "before" ? opens : closes);
    [t.d, t.h, t.m, t.s].forEach((n, i) => set(CELLS[i], locked(i) ? P.pad2(n) : P.randomDigits(2)));
    set("[data-notice-until]", PHASES[phase].until);
    set("[data-notice-status]", PHASES[phase].status);
    box.dataset.phase = phase;
    return phase !== "after"; // closed → stop ticking
  });
  box.hidden = false;
})();
