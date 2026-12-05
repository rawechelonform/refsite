// product.js
// Dynamic product page driven by the Google Sheet CSV (loaded via products-data.js)
// URL format: product.html?id=101 (id = UniqueID column)
// Photos: assets/shop/products/<id>/<id>_1.webp, _2.webp ... found automatically
// (the zoom view swaps in the matching .png)

(function () {
  // Swatch colours for the COLOR row, matched to the sheet's ColorDescription
  // (case doesn't matter). Add a line here when you use a new colour name.
  const COLOR_SWATCHES = {
    "black": "#111111",
    "white": "#FFFFFF",
    "oat": "#D9CDB5",
    "dune": "#C2AE8F",
    "stone grey": "#9A9893",
    "acid washed black": "#2D2E33"
  };

  function swatchFor(colorName) {
    return COLOR_SWATCHES[(colorName || "").trim().toLowerCase()] || "#777777";
  }
  window.REFSwatchFor = swatchFor; // shared with product-similar.js (colour tiles)


  function findVariants(rows, product) {
    if (!product) return [];
    // Colours of the same item = same StyleCode + same Title
    const key = (p) => ((p["StyleCode"] || "") + "|" + (p["Title"] || "")).trim().toLowerCase();
    const k = key(product);
    return rows.filter((p) => key(p) === k);
  }

  // ----- Rendering -----

  // Favorite heart (favorites.js loads on demand; heart appears once it's ready)
  function addHeart(container, id) {
    const put = () => container.appendChild(window.refFavorites.heartButton(id));
    if (window.refFavorites) put();
    else window.addEventListener("ref-favorites-ready", put, { once: true });
  }
  import("./favorites.js?v=10").catch((e) => console.error("[favorites]", e));

  function renderImages(files, title, id) {
    const stack = document.getElementById("imageStack");
    if (!stack) return;

    stack.innerHTML = "";
    if (!files || !files.length) return;

    files.forEach((src, idx) => {
      const img = document.createElement("img");
      img.src = src;
      img.dataset.full = src.replace(/\.webp$/, ".png"); // zoom view
      img.alt = (title || "Product") + " view " + (idx + 1);
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => img.remove(), { once: true });
      stack.appendChild(img);
    });
    teaseSwipe(stack);
  }

  // Phones (photos swipe sideways): once the first photo has loaded, the
  // photos drift a little toward the next one and back, so people know they
  // can swipe. Once per page; skipped if they touch the photos first.
  // Look: product.css (.is-tease)
  function teaseSwipe(stack) {
    if (!window.matchMedia("(max-width: 800px)").matches || stack.children.length < 2) return;
    let touched = false;
    stack.addEventListener("touchstart", () => { touched = true; stack.classList.remove("is-tease"); }, { passive: true, once: true });
    const go = () => setTimeout(() => {
      if (touched || stack.scrollLeft > 5) return;
      stack.classList.add("is-tease");
      setTimeout(() => stack.classList.remove("is-tease"), 2400);
    }, 900);
    const first = stack.querySelector("img");
    if (first.complete) go();
    else first.addEventListener("load", go, { once: true });
  }

  // COLOR row – one chip per variant in StyleCode group
  function renderColorOptions(currentProduct, rows) {
    const row = document.getElementById("colorRow");
    if (!row || !currentProduct) return;

    const variants = findVariants(rows, currentProduct);
    // show the swatch even when there's only one colour
    if (!variants.length) {
      row.innerHTML = "";
      row.style.display = "none";
      return;
    }

    row.style.display = "flex";
    row.innerHTML = "";

    const currentId = (currentProduct["UniqueID"] || "").trim();

    variants.forEach((v) => {
      const variantId = (v["UniqueID"] || "").trim();
      if (!variantId) return;

      const colorDesc = v["ColorDescription"] || "";

      const a = document.createElement("a");
      a.href = `product.html?id=${encodeURIComponent(variantId)}`;
      a.className = "product-color-chip";
      a.title = colorDesc;
      a.style.backgroundColor = swatchFor(colorDesc);

      if (variantId === currentId) {
        a.classList.add("is-current");
        a.setAttribute("aria-current", "true");
      }

      row.appendChild(a);
    });
  }

  // chart = this product's size chart (matched by SourceItemNo), or null
  function renderSizeOptions(product, chart) {
    const row = document.getElementById("sizeRow");
    if (!row || !product) return;

    const available = new Set(window.REFProducts.availableSizes(product));
    // Show every size the blank comes in (from the size chart) plus any size
    // marked in stock — unmarked sizes show greyed out.
    const sizes = window.REFProducts.SIZE_ORDER.filter(
      (s) => available.has(s) || (chart && chart.sizes.includes(s))
    );

    row.innerHTML = "";

    sizes.forEach((size) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "product-size-pill";
      btn.textContent = size;
      btn.dataset.size = size;

      if (!available.has(size)) {
        btn.disabled = true;
        btn.classList.add("is-disabled");
      } else {
        btn.addEventListener("click", () => {
          document
            .querySelectorAll(".product-size-pill.is-selected")
            .forEach((b) => b.classList.remove("is-selected"));
          btn.classList.add("is-selected");
        });
      }

      row.appendChild(btn);
    });

    // [guide] — flush right on the same row, opens the size chart
    if (chart && chart.sizes.length) {
      const guide = document.createElement("button");
      guide.type = "button";
      guide.className = "size-guide-link";
      const bracket = (ch) => {
        const b = document.createElement("span");
        b.className = "bracket";
        b.textContent = ch;
        return b;
      };
      guide.append(bracket("["), "guide", bracket("]"));
      guide.addEventListener("click", () => openSizeGuide(chart, product));
      row.appendChild(guide);
    }
  }

  // ----- Size guide pop-up -----

  let guideUnit = "in";

  function openSizeGuide(chart, product) {
    let modal = document.getElementById("sizeGuide");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sizeGuide";
      modal.className = "size-guide";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "Size guide");
      modal.innerHTML = `
        <div class="size-guide-panel">
          <div class="size-guide-head">
            <div class="size-guide-title">SIZE GUIDE</div>
            <button type="button" class="size-guide-close" aria-label="Close size guide">CLOSE</button>
          </div>
          <div class="size-guide-units" role="tablist">
            <button type="button" data-unit="in">inches</button>
            <button type="button" data-unit="cm">cm</button>
          </div>
          <div class="size-guide-table-wrap"></div>
          <p class="size-guide-note"></p>
        </div>`;
      document.body.appendChild(modal);

      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest(".size-guide-close")) closeSizeGuide();
        const unitBtn = e.target.closest("[data-unit]");
        if (unitBtn) {
          guideUnit = unitBtn.dataset.unit;
          renderSizeGuide(modal, modal._chart);
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeSizeGuide();
      });
    }

    modal._chart = chart;
    renderSizeGuide(modal, chart);
    modal.classList.add("is-open");
    document.documentElement.classList.add("size-guide-lock");
    modal.querySelector(".size-guide-close").focus();
  }

  function closeSizeGuide() {
    const modal = document.getElementById("sizeGuide");
    if (!modal || !modal.classList.contains("is-open")) return;
    modal.classList.remove("is-open");
    document.documentElement.classList.remove("size-guide-lock");
    const link = document.querySelector(".size-guide-link");
    if (link) link.focus();
  }

  function renderSizeGuide(modal, chart) {
    // fall back to whichever unit this chart actually has
    if (!Object.keys(chart[guideUnit]).length) guideUnit = guideUnit === "in" ? "cm" : "in";
    const data = chart[guideUnit];

    modal.querySelectorAll("[data-unit]").forEach((b) => {
      const has = Object.keys(chart[b.dataset.unit]).length > 0;
      b.hidden = !has;
      b.classList.toggle("is-current", b.dataset.unit === guideUnit);
      b.setAttribute("aria-pressed", b.dataset.unit === guideUnit ? "true" : "false");
    });

    const table = document.createElement("table");
    const thead = table.createTHead().insertRow();
    ["Size", ...chart.measures].forEach((h) => {
      const th = document.createElement("th");
      th.textContent = h;
      thead.appendChild(th);
    });
    const tbody = table.createTBody();
    chart.sizes.forEach((size) => {
      if (!data[size]) return;
      const tr = tbody.insertRow();
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = size;
      tr.appendChild(th);
      chart.measures.forEach((m) => {
        tr.insertCell().textContent = data[size][m] || "–";
      });
    });

    const wrap = modal.querySelector(".size-guide-table-wrap");
    wrap.innerHTML = "";
    wrap.appendChild(table);

    const unitName = guideUnit === "in" ? "inches" : "cm";
    const note = modal.querySelector(".size-guide-note");
    note.textContent = `Garment measured flat, in ${unitName}.` + (chart.note ? " " + chart.note : "");
  }

  // Add to Cart button behaviour
  // How many of the current product are left (sales cap). Infinity = no cap.
  let productRemaining = Infinity;

  function showSoldOut() {
    document.querySelectorAll(".product-size-pill").forEach((b) => {
      b.disabled = true;
      b.classList.remove("is-selected");
      b.classList.add("is-disabled");
    });
    const btn = document.querySelector(".buy-button");
    if (btn && !btn.classList.contains("is-notify") && !btn.classList.contains("is-coming-soon")) {
      btn.disabled = true;
      btn.textContent = "SOLD OUT";
      btn.classList.add("is-sold-out");
    }
  }

  function setupAddToCart(product) {
    const btn = document.querySelector(".buy-button");
    if (!btn || !product) return;

    // Before the batch opens → sizes work as normal (so it feels like it's
    // coming), but the button is COMING SOON and can't be pressed
    if (window.REFProducts.orderingPhase() === "before") {
      btn.disabled = true;
      btn.textContent = "COMING SOON";
      btn.classList.add("is-sold-out", "is-coming-soon");
      return;
    }

    // After the batch closes → "TITLE - SOLD OUT", sizes greyed out
    // (product.css, .ordering-off), and the button becomes NOTIFY ME → the
    // Glitch Report sign-up
    if (!window.REFProducts.orderingOpen()) {
      document.documentElement.classList.add("ordering-off");
      const titleEl = document.getElementById("prodTitle");
      if (titleEl) {
        const tag = document.createElement("span");
        tag.className = "product-sold-out";
        tag.textContent = " - SOLD OUT";
        titleEl.append(tag);
      }
      btn.textContent = "NOTIFY ME";
      btn.classList.add("is-notify");
      btn.addEventListener("click", () => { location.href = "glitchreport.html?list=batch"; });
      return;
    }

    const errorEl = document.getElementById("productError");

    btn.addEventListener("click", () => {
      const selected = document.querySelector(".product-size-pill.is-selected");
      const size = selected ? selected.dataset.size : "";

      if (!size) {
        if (errorEl) errorEl.textContent = "please choose a size.";
        return;
      }
      // bag rules (sales cap etc.) live in cart.js
      const msg = window.refCart ? window.refCart.add(product, size, productRemaining) : "";
      if (errorEl) errorEl.textContent = msg;
      if (msg) return;

      btn.classList.add("is-success");
      setTimeout(() => btn.classList.remove("is-success"), 600);
    });
  }

  // DETAILS toggle with smooth open/close
  function setupDetails() {
    const toggle = document.getElementById("detailsToggle");
    const body   = document.getElementById("detailsBody");
    if (!toggle || !body) return;

    body.textContent = "";
    body.style.maxHeight = "0px";

    toggle.addEventListener("click", () => {
      const isOpen = body.classList.contains("is-open");

      if (isOpen) {
        const currentHeight = body.scrollHeight;
        body.style.maxHeight = currentHeight + "px";
        requestAnimationFrame(() => {
          body.classList.remove("is-open");
          body.style.maxHeight = "0px";
        });
      } else {
        body.classList.add("is-open");
        const targetHeight = body.scrollHeight;
        body.style.maxHeight = targetHeight + "px";
        body.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    });
  }

  // What's inside DETAILS: FABRIC and CARE from the size chart tabs
  // ("Fabric" / "Care Instruction" columns). The Products tab's "Details"
  // column isn't shown (it only held a "100% Cotton" placeholder).
  function fillDetails(chart) {
    const body = document.getElementById("detailsBody");
    if (!body) return;
    body.textContent = "";
    const section = (label, lines) => {
      if (!lines.length) return;
      const p = document.createElement("p");
      p.className = "details-section";
      const h = document.createElement("span");
      h.className = "product-policy-label";
      h.textContent = label;
      p.appendChild(h);
      lines.forEach((line) => {
        const l = document.createElement("span");
        l.className = "details-line";
        l.textContent = line;
        p.appendChild(l);
      });
      body.appendChild(p);
    };
    const split = (text, re) => (text || "").split(re).map((x) => x.trim()).filter(Boolean);
    section("FABRIC", split(chart.fabric, /;|\n/));   // "Outer…; Inner…" → 2 lines
    section("CARE", split(chart.care, /\n/));
    // already open → grow to fit the new lines
    if (body.classList.contains("is-open")) body.style.maxHeight = body.scrollHeight + "px";
  }

  function renderProduct(product, id, rows) {
    const titleEl     = document.getElementById("prodTitle");
    const priceEl     = document.getElementById("prodPrice");
    const colorLabelEl = document.getElementById("colorLabel");

    if (!product) {
      if (titleEl) titleEl.textContent = "PRODUCT NOT FOUND";
      if (priceEl) priceEl.textContent = "";
      if (colorLabelEl) colorLabelEl.textContent = "COLOR";
      renderImages([], "");
      setupDetails();
      return;
    }

    const title     = product["Title"]   || id || "Product";
    const colorName = product["ColorDescription"] || "";

    if (titleEl) {
      titleEl.textContent = title;
      // heart at the right end of the title row
      if (!titleEl.parentElement.classList.contains("product-title-row")) {
        const row = document.createElement("div");
        row.className = "product-title-row";
        titleEl.replaceWith(row);
        row.appendChild(titleEl);
        addHeart(row, product["UniqueID"]);
      }
    }
    if (priceEl) window.REFProducts.renderPrice(priceEl, product);

    if (colorLabelEl) {
      // just the colour name (e.g. "OAT"), in SF Mono
      colorLabelEl.textContent = "";
      colorLabelEl.hidden = !colorName;
      if (colorName) {
        const name = document.createElement("span");
        name.className = "product-color-name";
        name.textContent = colorName;
        colorLabelEl.appendChild(name);
      }
    }

    window.REFProducts.findImages(product["UniqueID"])
      .then((images) => renderImages(images, title, product["UniqueID"]));
    renderColorOptions(product, rows);
    renderSizeOptions(product, null);
    Promise.all([window.REFProducts.loadSizeCharts(), window.REFProducts.loadStock()])
      .then(([charts, stock]) => {
        const chart = charts[(product["SourceItemNo"] || "").trim().toUpperCase()] || null;
        if (chart) {
          renderSizeOptions(product, chart);
          fillDetails(chart);
        }
        productRemaining = window.REFProducts.remainingFor(stock, product);
        setupPolicy(product, productRemaining);
        if (productRemaining <= 0) showSoldOut();
      });
    setupAddToCart(product);
    setupPolicy(product, Infinity);
    setupDetails();
  }

  // ----- Limited release notice -----
  // quantity = this item's Max Items (sheet), date = shop-settings.js
  function setupPolicy(product, remaining) {
    const shipping = document.getElementById("policyShipping");
    if (!product) return;

    const max = parseInt((product["Max Items"] || "").trim(), 10);
    const settings = window.REFShopSettings || {};
    const date = (settings.batchCloses || "").trim();
    const batch = ((settings.allocation && settings.allocation.batch) || "").trim();

    // SHIPPING: "Each item is made to order. Pre-order for batch 001 closes on
    // February 15, 2027. Orders ship once the pre-order period closes."
    if (shipping) {
      const parts = ["Each item is made to order."];
      if (date) parts.push(`Pre-order${batch ? " for batch " + batch : ""} closes on ${date}.`);
      parts.push("Orders ship once the pre-order period closes.");
      shipping.textContent = parts.join(" ");
    }

    // "6 of 10 remaining" next to the title — only once some have sold, not when sold out
    const titleEl = document.getElementById("prodTitle");
    const row = titleEl && titleEl.parentElement;
    let tag = document.getElementById("titleRemaining");
    if (Number.isFinite(max) && Number.isFinite(remaining) && remaining > 0 && remaining < max) {
      if (!tag && row) {
        tag = document.createElement("span");
        tag.id = "titleRemaining";
        tag.className = "product-remaining";
        titleEl.after(tag);
      }
      if (tag) tag.textContent = `${remaining} of ${max} remaining`;
    } else if (tag) {
      tag.remove();
    }
  }

  // ----- Init -----

  function init() {
    const id = (new URLSearchParams(location.search).get("id") || "").trim();
    if (!id) {
      renderProduct(null, "", []);
      return;
    }

    window.REFProducts.loadProducts()
      .then((rows) => {
        const product = rows.find((r) => (r["UniqueID"] || "").trim() === id) || null;
        renderProduct(product, id, rows);
      })
      .catch((err) => {
        console.error("Error loading product data:", err);
        renderProduct(null, id, []);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
