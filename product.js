// product.js
// Dynamic product page driven by the Google Sheet CSV (loaded via products-data.js)
// URL format: product.html?id=101 (id = UniqueID column)
// Photos: assets/shop/products/<id>/<id>_1.png, _2.png ... found automatically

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

  function getIdParam() {
    const params = new URLSearchParams(window.location.search);
    return params.get("id");
  }

  function findProductById(rows, id) {
    if (!id) return null;
    const target = String(id).trim();
    return (
      rows.find(
        (r) =>
          (r["UniqueID"] || "").trim() === target
      ) || null
    );
  }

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
  import("./favorites.js?v=9").catch((e) => console.error("[favorites]", e));

  function renderImages(files, title, id) {
    const stack = document.getElementById("imageStack");
    if (!stack) return;

    stack.innerHTML = "";
    if (!files || !files.length) return;

    files.forEach((src, idx) => {
      const img = document.createElement("img");
      img.src = src;
      img.alt = (title || "Product") + " view " + (idx + 1);
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => img.remove(), { once: true });
      stack.appendChild(img);
    });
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

  // Sizes: columns XS / S / M / L / XL / 2XL / 3XL in the Products tab.
  // Any mark (e.g. "x") = in stock. An old "XXL" column counts as 2XL.
  function getAvailableSizes(product) {
    const available = new Set();
    Object.keys(product).forEach((col) => {
      const size = window.REFProducts.normSize(col);
      const val = (product[col] || "").trim();
      if (window.REFProducts.SIZE_ORDER.includes(size) && val && val !== "0") {
        available.add(size);
      }
    });
    return available;
  }

  // chart = this product's size chart (matched by SourceItemNo), or null
  function renderSizeOptions(product, chart) {
    const row = document.getElementById("sizeRow");
    if (!row || !product) return;

    const available = getAvailableSizes(product);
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
    if (chart) {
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
    if (btn && !btn.classList.contains("is-coming-soon")) {
      btn.disabled = true;
      btn.textContent = "SOLD OUT";
      btn.classList.add("is-sold-out");
    }
  }

  function setupAddToCart(product) {
    const btn = document.querySelector(".buy-button");
    if (!btn || !product) return;

    // Outside the allocation window (shop-settings.js) → COMING SOON, can't add
    if (!window.REFProducts.orderingOpen()) {
      btn.disabled = true;
      btn.textContent = "COMING SOON";
      btn.classList.add("is-sold-out", "is-coming-soon");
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
      if (errorEl) errorEl.textContent = "";

      const priceId      = product["StripePriceId"] || "";
      const displayPrice = product["Price"] || "";
      const title        = product["Title"] || "";
      const uniqueId     = product["UniqueID"] || "";
      const mainImage    = window.REFProducts.cartImageFile(uniqueId);
      const color        = product["ColorDescription"] || "";
      const colorCode    = swatchFor(color).replace(/^#/, "");

      const newItem = {
        id: uniqueId,
        priceId,
        title,
        displayPrice,
        file: mainImage,
        size,
        color,
        colorCode,
        quantity: 1
      };

      let cart;
      try {
        cart = JSON.parse(localStorage.getItem("ref_cart") || "[]");
        if (!Array.isArray(cart)) cart = [];
      } catch {
        cart = [];
      }

      const existing = cart.find(
        (item) =>
          item.priceId === newItem.priceId &&
          item.size === newItem.size &&
          (item.color || "") === (newItem.color || "")
      );

      // Sales cap: all sizes of this item in the bag count together
      const inBag = cart
        .filter((item) => item.priceId === newItem.priceId)
        .reduce((n, item) => n + (Number(item.quantity) || 1), 0);
      if (inBag + 1 > productRemaining) {
        if (errorEl) {
          errorEl.textContent = productRemaining <= 0
            ? "sold out."
            : `only ${productRemaining} left — your bag already has ${inBag}.`;
        }
        return;
      }

      if (existing) {
        existing.quantity = (existing.quantity || 1) + 1;
      } else {
        cart.push(newItem);
      }

      localStorage.setItem("ref_cart", JSON.stringify(cart));

      btn.classList.add("is-success");
      setTimeout(() => btn.classList.remove("is-success"), 600);

      if (window.refCart) {
        if (typeof window.refCart.render === "function") {
          window.refCart.render();           // refresh contents
        }
        if (typeof window.refCart.openPanelTemporarily === "function") {
          window.refCart.openPanelTemporarily(3000); // 3s
        }
      }
    });
  }

  // DETAILS toggle with smooth open/close
  function setupDetails(detailsText) {
    const toggle = document.getElementById("detailsToggle");
    const body   = document.getElementById("detailsBody");
    if (!toggle || !body) return;

    body.textContent = detailsText || "";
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

  function renderProduct(product, id, rows) {
    const titleEl     = document.getElementById("prodTitle");
    const priceEl     = document.getElementById("prodPrice");
    const colorLabelEl = document.getElementById("colorLabel");

    if (!product) {
      if (titleEl) titleEl.textContent = "PRODUCT NOT FOUND";
      if (priceEl) priceEl.textContent = "";
      if (colorLabelEl) colorLabelEl.textContent = "COLOR";
      renderImages([], "");
      setupDetails("");
      return;
    }

    const title     = product["Title"]   || id || "Product";
    const price     = product["Price"]   || "";
    const details   = product["Details"] || "";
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
        if (chart) renderSizeOptions(product, chart);
        productRemaining = window.REFProducts.remainingFor(stock, product);
        setupPolicy(product, productRemaining);
        if (productRemaining <= 0) showSoldOut();
      });
    setupAddToCart(product);
    setupPolicy(product, Infinity);
    setupDetails(details);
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
    // Product pages are closed outside the allocation window → back to the hall
    if (!window.REFProducts.orderingOpen()) {
      location.replace("shop.html");
      return;
    }
    const id = getIdParam();
    if (!id) {
      renderProduct(null, "", []);
      return;
    }

    window.REFProducts.loadProducts()
      .then((rows) => {
        const product = findProductById(rows, id);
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
