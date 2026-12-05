// products-data.js — shared by the common hall grid (shop.js) and product pages (product.js)
//
// Product info comes from the Google Sheet export:
//   assets/productdescriptions/REFsiteproductdescriptions.csv
//   (refresh it with assets/productdescriptions/update_REFsiteproductdescriptions.py)
//
// Photos are found automatically by UniqueID — no image columns needed:
//   assets/shop/products/<id>/<id>_1.webp, <id>_2.webp ... (small, shown on
//   the site) plus a .png of each (full quality, used by the zoom view)
//   _1 is the main photo (used on the grid + in the bag). Numbers must not skip.

(function () {
  const CSV_URL = "assets/productdescriptions/REFsiteproductdescriptions.csv";
  const MAX_IMAGES = 12;

  // ----- CSV -----

  // Whole file -> rows of cells. Handles quoted cells that contain commas
  // or line breaks (e.g. multi-line "Care Instruction" cells).
  function csvRows(text) {
    const rows = [];
    let row = [], cur = "", inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = false;
        } else cur += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === ",") { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cur); rows.push(row); row = []; cur = "";
      } else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  const isBlankRow = (r) => r.length === 1 && !r[0].trim();

  function parseCSV(text) {
    const lines = csvRows(text.trim()).filter((r) => !isBlankRow(r));
    if (!lines.length) return [];
    // The header row is the one with "UniqueID" (there may be group labels
    // like "Override" / "Displayed on Site" above it).
    let h = lines.findIndex((r) => r.some((c) => c.trim() === "UniqueID"));
    if (h < 0) h = 0;
    // If a header name repeats (sizes under Override AND Displayed on Site,
    // or a spare Price column), the last NON-EMPTY value wins. So the site
    // reads "Displayed on Site", and an Override "0" still counts as sold out.
    const headers = lines[h].map((x) => x.trim());
    // The two "Price" columns are told apart by the label above them
    // ("Original" / "Discounted").
    const above = h > 0 ? lines[h - 1].map((x) => x.trim()) : [];
    headers.forEach((name, i) => {
      if (name !== "Price") return;
      if (/discount/i.test(above[i] || "")) headers[i] = "Discounted Price";
      else if (/original/i.test(above[i] || "")) headers[i] = "Original Price";
    });

    return lines.slice(h + 1).map((cols) => {
      const obj = {};
      headers.forEach((name, i) => {
        const val = (cols[i] || "").trim();
        if (!name) return;
        if (val || !(name in obj)) obj[name] = val;
      });
      // "Max" sits above "Items" in the sheet
      if (obj["Max Items"] === undefined) obj["Max Items"] = obj["Items"] || obj["Max"] || "";
      // Price = what's charged: the discount if there is one, else the original
      obj["Original Price"] = obj["Original Price"] || obj["Price"] || "";
      obj["Discounted Price"] = obj["Discounted Price"] || "";
      obj["Price"] = obj["Discounted Price"] || obj["Original Price"];
      return obj;
    });
  }

  function isProductsRow(row) {
    const page = (row["Site Page"] || row["SitePage"] || "").trim().toLowerCase();
    return !!(row["UniqueID"] || "").trim() && (!page || page === "products");
  }

  let cache = null;
  function loadProducts() {
    if (!cache) {
      cache = fetch(CSV_URL, { cache: "no-store" })
        .then((res) => {
          if (!res.ok) throw new Error("Failed to load product CSV");
          return res.text();
        })
        .then((text) => parseCSV(text).filter(isProductsRow));
    }
    return cache;
  }

  // ----- Images -----

  // Path relative to the site root. WebP everywhere on the site (small,
  // fast); ext "png" = the full-quality copy (zoom view).
  function imagePath(id, n, ext = "webp") {
    const safe = encodeURIComponent(String(id).trim());
    return `assets/shop/products/${safe}/${safe}_${n}.${ext}`;
  }

  // The back of a shirt is where the art is, so it's shown FIRST everywhere:
  // main photo = back (_2), with the front (_1) stacked on it, shown on hover
  // (the CSS for altClass does the swap). No _2 → the main photo falls back
  // to _1 and there's nothing to swap to. Returns [main, alt] — the caller
  // decides what happens when there's no photo at all (main's "error").
  function photoPair(id, alt, altClass) {
    const make = (n) => {
      const img = document.createElement("img");
      img.src = imagePath(id, n);
      img.loading = "lazy";
      img.decoding = "async";
      return img;
    };
    const main = make(2);
    main.alt = alt || "";
    const other = make(1);
    other.className = altClass;
    other.alt = "";
    other.setAttribute("aria-hidden", "true");
    other.addEventListener("error", () => other.remove(), { once: true });
    main.addEventListener("error", (e) => {
      if (main.dataset.fallback) return; // _1 missing too → the caller's handler runs
      main.dataset.fallback = "1";
      e.stopImmediatePropagation();      // not missing yet — try the front
      other.remove();
      main.src = imagePath(id, 1);
    });
    return [main, other];
  }

  // Same path, relative to assets/shop/ (what the bag/cart expects)
  function cartImageFile(id) {
    return imagePath(id, 1).replace(/^assets\/shop\//, "");
  }

  function imageExists(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = src;
    });
  }

  // Finds <id>_1, <id>_2, ... in order and stops at the first missing number
  // All of a product's photos in order — the back (_2) first, then the
  // front (_1), then _3, _4…
  async function findImages(id) {
    const found = [];
    for (let n = 1; n <= MAX_IMAGES; n++) {
      const src = imagePath(id, n);
      if (!(await imageExists(src))) break;
      found.push(src);
    }
    if (found.length > 1) found.unshift(found.splice(1, 1)[0]);
    return found;
  }

  // ----- Size charts (Tops / Bottoms tabs) -----
  //
  // Both tabs have 3 header rows. Each column's headers name a unit
  // (inches / cm), a size (XS…3XL) and a measurement (Length, Chest…), in
  // any order — so tops (unit/size/measure) and bottoms (size/measure/unit)
  // both work. Rows are matched to products by SourceItemNo.
  // "Fabric" and "Care Instruction" columns are read too (shown under
  // DETAILS on the product page).

  const SIZE_CHART_URLS = [
    "assets/productdescriptions/REFsite_tops_sizechart.csv",
    "assets/productdescriptions/REFsite_bottoms_sizechart.csv"
  ];
  const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

  function normSize(s) {
    const v = String(s || "").trim().toUpperCase();
    return v === "XXL" ? "2XL" : v === "XXXL" ? "3XL" : v;
  }
  function normUnit(s) {
    const v = String(s || "").trim().toLowerCase();
    if (v === "inches" || v === "inch" || v === "in") return "in";
    if (v === "cm" || v === "centimeters") return "cm";
    return "";
  }

  function parseSizeChart(text) {
    const lines = csvRows(text.trim());
    if (lines.length < 4) return {};
    const head = lines.slice(0, 3);
    const width = Math.max(...lines.map((l) => l.length));

    // Work out what each column is
    const cols = [];
    let idCol = -1, noteCol = -1, fabricCol = -1, careCol = -1;
    for (let c = 0; c < width; c++) {
      let unit = "", size = "", measure = "";
      head.forEach((row) => {
        const raw = (row[c] || "").trim();
        if (!raw) return;
        if (normUnit(raw)) unit = normUnit(raw);
        else if (SIZE_ORDER.includes(normSize(raw))) size = normSize(raw);
        else measure = raw;
      });
      const m = measure.toLowerCase();
      if (m === "sourceitemno") idCol = c;
      else if (m === "note" || m === "notes") noteCol = c;
      else if (m === "fabric" || m === "composition") fabricCol = c;
      else if (m.startsWith("care")) careCol = c;
      else if (unit && size && measure) cols[c] = { unit, size, measure };
    }
    if (idCol < 0) return {};

    const charts = {};
    lines.slice(3).forEach((row) => {
      const id = (row[idCol] || "").trim().toUpperCase();
      if (!id) return;
      const cell = (c) => (c >= 0 ? (row[c] || "").trim() : "");
      const chart = { measures: [], sizes: [], in: {}, cm: {}, note: cell(noteCol),
                      fabric: cell(fabricCol), care: cell(careCol) };
      cols.forEach((col, c) => {
        if (!col) return;
        if (!chart.measures.includes(col.measure)) chart.measures.push(col.measure);
        const val = (row[c] || "").trim();
        if (!val) return;
        (chart[col.unit][col.size] = chart[col.unit][col.size] || {})[col.measure] = val;
        if (!chart.sizes.includes(col.size)) chart.sizes.push(col.size);
      });
      chart.sizes.sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b));
      if (chart.sizes.length || chart.fabric || chart.care) charts[id] = chart;
    });
    return charts;
  }

  // Sizes marked in stock on the Products tab (columns XS…3XL; any mark,
  // e.g. "x", = in stock, "0" or empty = not). An old "XXL" column = 2XL.
  function availableSizes(row) {
    const marked = new Set();
    Object.keys(row).forEach((col) => {
      const v = (row[col] || "").trim();
      if (v && v !== "0") marked.add(normSize(col));
    });
    return SIZE_ORDER.filter((s) => marked.has(s));
  }

  let chartCache = null;
  function loadSizeCharts() {
    if (!chartCache) {
      chartCache = Promise.all(
        SIZE_CHART_URLS.map((url) =>
          fetch(url, { cache: "no-store" })
            .then((r) => (r.ok ? r.text() : ""))
            .then(parseSizeChart)
            .catch(() => ({}))
        )
      ).then((list) => Object.assign({}, ...list));
    }
    return chartCache;
  }

  // ----- Stock (sales cap from "Max Items", counted by the payments backend) -----
  // -> { [StripePriceId]: { remaining } }. Items without a cap aren't listed.
  // If the backend can't be reached, returns {} (checkout still enforces the cap).
  const STOCK_URL = "https://ref-payments-backend.vercel.app/api/stock";
  let stockCache = null;
  function loadStock() {
    if (!stockCache) {
      stockCache = fetch(STOCK_URL, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
    }
    return stockCache;
  }
  // remaining for a product row, or Infinity if uncapped / unknown
  function remainingFor(stock, row) {
    const s = stock[(row["StripePriceId"] || "").trim()];
    return s && Number.isFinite(s.remaining) ? s.remaining : Infinity;
  }

  // Fills el with the price: "$45 $65" with the original crossed out when
  // there's a discount, otherwise just the original price.
  function renderPrice(el, row) {
    el.textContent = "";
    const now = row["Discounted Price"];
    const was = row["Original Price"];
    if (now && was && now !== was) {
      const a = document.createElement("span");
      a.className = "price-now";
      a.textContent = now;
      const b = document.createElement("s");
      b.className = "price-was";
      b.textContent = was;
      el.append(a, " ", b);
    } else {
      el.textContent = was || now || "";
    }
  }

  // Private preview, in this browser tab only. Visitors never see it.
  //   ?preview=open   → act as if pre-orders are open
  //   ?preview=closed → act as if the batch has closed
  //   ?preview=off    → back to normal (closing the tab ends it too)
  const PREVIEW_KEY = "ref_preview";
  try {
    const p = new URLSearchParams(location.search).get("preview");
    if (p === "open" || p === "closed" || p === "off") sessionStorage.setItem(PREVIEW_KEY, p);
  } catch {}
  function previewMode() {
    try { return sessionStorage.getItem(PREVIEW_KEY); } catch { return null; }
  }
  const previewOpen = () => previewMode() === "open";

  // "before" | "during" | "after" the allocation window (shop-settings.js),
  // or "always" when no dates are set. Preview counts as "during".
  function orderingPhase() {
    const a = (window.REFShopSettings || {}).allocation;
    if (!a) return "always";
    const opens = new Date(a.opens), closes = new Date(a.closes);
    if (isNaN(opens) || isNaN(closes)) return "always";
    const now = Date.now();
    if (previewMode() === "closed") return "after";
    if (previewOpen() && now < closes) return "during";
    return now < opens ? "before" : now < closes ? "during" : "after";
  }

  // ----- Countdown clocks (hall-notice.js + preorder-bar.js) -----

  // Time left until `target` → { left (seconds), d, h, m, s }
  function timeLeft(target) {
    const left = Math.max(0, Math.floor((target - Date.now()) / 1000));
    return {
      left,
      d: Math.floor(left / 86400),
      h: Math.floor((left % 86400) / 3600),
      m: Math.floor((left % 3600) / 60),
      s: left % 60,
    };
  }
  const pad2 = (n) => String(n).padStart(2, "0");

  // Runs a countdown with the load-in scramble: for a moment every number
  // shows random digits, then they lock onto the real time one after another,
  // left to right. draw(locked) paints the clock; locked(i) says whether
  // number i (0 = leftmost) shows its real value yet. Return false from draw
  // to stop the clock.
  const SCRAMBLE_MS = 700;   // all scrambling before the first number locks
  const STAGGER_MS = 220;    // gap between each number locking in
  function runCountdown(cells, draw) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = Date.now();
    const end = reduce ? start : start + SCRAMBLE_MS + (cells - 1) * STAGGER_MS;
    const locked = (i) => reduce || Date.now() >= start + SCRAMBLE_MS + i * STAGGER_MS;
    const fast = setInterval(() => {               // fast frames while scrambling…
      draw(locked);
      if (Date.now() >= end) clearInterval(fast);
    }, 45);
    draw(locked);
    const slow = setInterval(() => {               // …then once a second
      if (Date.now() < end) return;
      if (draw(locked) === false) clearInterval(slow);
    }, 1000);
  }
  const randomDigits = (len) => Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join("");

  // Ordering is open only during the window (or with no dates set).
  function orderingOpen() {
    const ph = orderingPhase();
    return ph === "during" || ph === "always";
  }

  window.REFProducts = {
    renderPrice, orderingOpen, orderingPhase, previewOpen,
    timeLeft, pad2, runCountdown, randomDigits,
    loadProducts, imagePath, photoPair, cartImageFile, findImages,
    loadSizeCharts, SIZE_ORDER, normSize, availableSizes, loadStock, remainingFor
  };
})();
