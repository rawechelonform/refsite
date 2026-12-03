// products-data.js — shared by the common hall grid (shop.js) and product pages (product.js)
//
// Product info comes from the Google Sheet export:
//   assets/productdescriptions/REFsiteproductdescriptions.csv
//   (refresh it with assets/productdescriptions/update_REFsiteproductdescriptions.py)
//
// Photos are found automatically by UniqueID — no image columns needed:
//   assets/shop/products/<id>/<id>_1.png, <id>_2.png, <id>_3.png ...
//   _1 is the main photo (used on the grid + in the bag). Numbers must not skip.

(function () {
  const CSV_URL = "assets/productdescriptions/REFsiteproductdescriptions.csv";
  const MAX_IMAGES = 12;

  // ----- CSV -----

  function splitCSVLine(line) {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  }

  function parseCSV(text) {
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    // The header row is the one with "UniqueID" (there may be group labels
    // like "Override" / "Displayed on Site" above it).
    let h = lines.findIndex((l) => splitCSVLine(l).some((c) => c.trim() === "UniqueID"));
    if (h < 0) h = 0;
    // If a header name repeats (sizes under Override AND Displayed on Site,
    // or a spare Price column), the last NON-EMPTY value wins. So the site
    // reads "Displayed on Site", and an Override "0" still counts as sold out.
    const headers = splitCSVLine(lines[h]).map((x) => x.trim());
    // The two "Price" columns are told apart by the label above them
    // ("Original" / "Discounted").
    const above = h > 0 ? splitCSVLine(lines[h - 1]).map((x) => x.trim()) : [];
    headers.forEach((name, i) => {
      if (name !== "Price") return;
      if (/discount/i.test(above[i] || "")) headers[i] = "Discounted Price";
      else if (/original/i.test(above[i] || "")) headers[i] = "Original Price";
    });

    return lines.slice(h + 1).map((line) => {
      const cols = splitCSVLine(line);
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

  // Path relative to the site root
  function imagePath(id, n) {
    const safe = encodeURIComponent(String(id).trim());
    return `assets/shop/products/${safe}/${safe}_${n}.png`;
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
  async function findImages(id) {
    const found = [];
    for (let n = 1; n <= MAX_IMAGES; n++) {
      const src = imagePath(id, n);
      if (!(await imageExists(src))) break;
      found.push(src);
    }
    return found;
  }

  // ----- Size charts (Tops / Bottoms tabs) -----
  //
  // Both tabs have 3 header rows. Each column's headers name a unit
  // (inches / cm), a size (XS…3XL) and a measurement (Length, Chest…), in
  // any order — so tops (unit/size/measure) and bottoms (size/measure/unit)
  // both work. Rows are matched to products by SourceItemNo.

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
    const lines = text.trim().split(/\r?\n/).map(splitCSVLine);
    if (lines.length < 4) return {};
    const head = lines.slice(0, 3);
    const width = Math.max(...lines.map((l) => l.length));

    // Work out what each column is
    const cols = [];
    let idCol = -1, noteCol = -1;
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
      else if (unit && size && measure) cols[c] = { unit, size, measure };
    }
    if (idCol < 0) return {};

    const charts = {};
    lines.slice(3).forEach((row) => {
      const id = (row[idCol] || "").trim().toUpperCase();
      if (!id) return;
      const chart = { measures: [], sizes: [], in: {}, cm: {}, note: noteCol >= 0 ? (row[noteCol] || "").trim() : "" };
      cols.forEach((col, c) => {
        if (!col) return;
        if (!chart.measures.includes(col.measure)) chart.measures.push(col.measure);
        const val = (row[c] || "").trim();
        if (!val) return;
        (chart[col.unit][col.size] = chart[col.unit][col.size] || {})[col.measure] = val;
        if (!chart.sizes.includes(col.size)) chart.sizes.push(col.size);
      });
      chart.sizes.sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b));
      if (chart.sizes.length) charts[id] = chart;
    });
    return charts;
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

  // Private preview → act as if pre-orders are open, in this browser tab only:
  //   - automatic when you open the site from your computer (file:// or localhost)
  //   - on the live site: add ?preview=open to the address
  //   - ?preview=off turns it off (also locally, to see the "closed" look)
  const PREVIEW_KEY = "ref_preview";
  // your computer: file://, localhost, or a home-network address (192.168.x.x,
  // 10.x.x.x, 172.16–31.x.x) — e.g. VS Code Live Server on port 5500
  const isLocal = location.protocol === "file:" ||
    /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
  try {
    const p = new URLSearchParams(location.search).get("preview");
    if (p === "open" || p === "off") sessionStorage.setItem(PREVIEW_KEY, p);
  } catch {}
  function previewOpen() {
    let v = null;
    try { v = sessionStorage.getItem(PREVIEW_KEY); } catch {}
    return v ? v === "open" : isLocal;
  }

  // "before" | "during" | "after" the allocation window (shop-settings.js),
  // or "always" when no dates are set. Preview counts as "during".
  function orderingPhase() {
    const a = (window.REFShopSettings || {}).allocation;
    if (!a) return "always";
    const opens = new Date(a.opens), closes = new Date(a.closes);
    if (isNaN(opens) || isNaN(closes)) return "always";
    const now = Date.now();
    if (previewOpen() && now < closes) return "during";
    return now < opens ? "before" : now < closes ? "during" : "after";
  }

  // Ordering is open only during the window (or with no dates set).
  function orderingOpen() {
    const ph = orderingPhase();
    return ph === "during" || ph === "always";
  }

  window.REFProducts = {
    renderPrice, orderingOpen, orderingPhase, previewOpen,
    loadProducts, imagePath, cartImageFile, findImages,
    loadSizeCharts, SIZE_ORDER, normSize, loadStock, remainingFor
  };
})();
