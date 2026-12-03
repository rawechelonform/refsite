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
  const phaseNow = () => P && P.orderingPhase ? P.orderingPhase()
    : (Date.now() < opens ? "before" : Date.now() < closes ? "during" : "after");
  if (phaseNow() === "during") return; // pre-order mode: no notice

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

  const pad = (n) => String(n).padStart(2, "0");
  let timer = null;

  // Load-in scramble: each number shows random digits, then locks onto the
  // real countdown one after another, left to right (days → seconds).
  const CELLS = ["[data-clock-d]", "[data-clock-h]", "[data-clock-m]", "[data-clock-s]"];
  const SCRAMBLE_MS = 700;   // how long everything scrambles before the first lock
  const STAGGER_MS = 220;    // gap between each number locking in
  const reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startAt = Date.now();
  const lockAt = (i) => reduceMotion ? 0 : startAt + SCRAMBLE_MS + i * STAGGER_MS;
  const randomPair = () => pad(Math.floor(Math.random() * 100));

  function values() {
    const now = Date.now();
    const phase = phaseNow();
    if (phase === "during") { location.reload(); return { phase, digits: ["00","00","00","00"] }; }
    const target = phase === "before" ? opens : closes;
    const left = Math.max(0, Math.floor((target - now) / 1000));
    return {
      phase,
      digits: [
        pad(Math.floor(left / 86400)),
        pad(Math.floor((left % 86400) / 3600)),
        pad(Math.floor((left % 3600) / 60)),
        pad(left % 60),
      ],
    };
  }

  function draw() {
    const { phase, digits } = values();
    const now = Date.now();
    CELLS.forEach((sel, i) => set(sel, now >= lockAt(i) ? digits[i] : randomPair()));
    set("[data-notice-until]", PHASES[phase].until);
    set("[data-notice-status]", PHASES[phase].status);
    box.dataset.phase = phase;
    return phase;
  }

  // fast frames while scrambling, then once a second
  const scrambleEnd = lockAt(CELLS.length - 1);
  const scrambler = setInterval(() => {
    draw();
    if (Date.now() >= scrambleEnd) clearInterval(scrambler);
  }, 45);

  draw();
  timer = setInterval(() => {
    if (Date.now() < scrambleEnd) return;
    if (draw() === "after") clearInterval(timer);
  }, 1000);
  box.hidden = false;
})();
