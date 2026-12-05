/* ===== cart.js =====
   Neocities-safe checkout:
   - No fetch() (blocked by CSP connect-src)
   - No form POST (blocked by CSP form-action 'self')
   - Uses GET navigation to Vercel with base64 payload, then Vercel redirects to Stripe
   - Clears cart on Stripe success return (session_id) or success.html
*/

(function () {
  const STORAGE_KEY = "ref_cart";
  const IMAGE_BASE = "assets/shop/";

  // Vercel endpoint (must support GET ?payload=... and redirect to Stripe)
  const PAYMENTS_URL = "https://ref-payments-backend.vercel.app/api/payments";

  const panel = document.getElementById("cartPanel");
  const overlay = document.querySelector(".cart-drawer-overlay");
  const listEl = document.getElementById("cartItems");
  const countEl = document.getElementById("cartItemsCount");
  const checkoutBtn = document.getElementById("cartCheckoutBtn");

  let autoCloseTimer = null;

  /* ---------- cart clearing (RUNS IMMEDIATELY) ---------- */

  function clearCart(reason) {
    saveCart([]);
    render();
    console.log("[cart] cleared", reason);
  }

  // Back from paying (Stripe adds ?session_id=…, lands on success.html —
  // "/success" on Neocities) → empty the bag
  (function clearCartOnStripeSuccessReturn() {
    const hasSessionId = new URLSearchParams(location.search).has("session_id");
    if (!hasSessionId && !location.pathname.toLowerCase().includes("success")) return;
    clearCart(hasSessionId ? "stripe session_id" : "success page");
    dropParam("session_id"); // so refresh/back doesn't re-trigger
  })();

  /* ---------- storage ---------- */

  function readCart() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart(items) {
    items = items || [];
    try {
      // empty → remove the key entirely (hard clear)
      if (items.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("ref-cart-changed", { detail: { items } }));
  }

  /* ---------- open / close ---------- */

  function openPanel() {
    if (!panel) return;
    panel.classList.add("open");
    if (overlay) overlay.classList.add("open");
    document.body.classList.add("cart-open");
  }

  function closePanel() {
    if (!panel) return;
    panel.classList.remove("open");
    if (overlay) overlay.classList.remove("open");
    document.body.classList.remove("cart-open");
  }

  function togglePanel() {
    if (!panel) return;
    if (panel.classList.contains("open")) closePanel();
    else openPanel();
  }

  function openPanelTemporarily(ms) {
    if (!panel) return;
    const dur = typeof ms === "number" ? ms : 3000;

    openPanel();

    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }

    autoCloseTimer = setTimeout(() => {
      autoCloseTimer = null;
      if (!panel.classList.contains("open")) return;
      closePanel();
    }, dur);
  }

  /* ---------- helpers ---------- */

  // how many of a bag line (at least 1)
  function qtyOf(it) { return Math.max(1, Math.floor(Number(it.quantity)) || 1); }
  function totalQty(items) { return items.reduce((sum, it) => sum + qtyOf(it), 0); }

  // remove ?name=… from the address bar (after handling it)
  function dropParam(name) {
    const params = new URLSearchParams(location.search);
    if (!params.has(name)) return;
    params.delete(name);
    const q = params.toString();
    history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
  }

  function parsePrice(str) {
    if (!str) return 0;
    const n = parseFloat(String(str).replace(/[^0-9.]+/g, ""));
    return Number.isFinite(n) ? n : 0;
  }

  function toBase64Url(str) {
    const b64 = btoa(unescape(encodeURIComponent(str)));
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  /* ---------- rendering ---------- */

  function renderRow(item, idx) {
    const row = document.createElement("div");
    row.className = "cart-drawer-item";
    row.dataset.index = String(idx);

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "cart-drawer-thumb-wrap";

    if (item.file) {
      // The back (<id>_2) first, like everywhere else; hover shows the front
      // (<id>_1, the file saved in the bag). No _2 → just the front.
      const m = item.file.match(/^(.*_)1(\.[a-z]+)$/i);
      const front = IMAGE_BASE + item.file;
      const img = document.createElement("img");
      img.className = "cart-drawer-thumb";
      img.src = m ? IMAGE_BASE + m[1] + "2" + m[2] : front;
      img.alt = item.title || "";
      img.loading = "lazy";
      img.decoding = "async";
      thumbWrap.appendChild(img);

      let hover = null;
      if (m) {
        hover = document.createElement("img");
        hover.className = "cart-drawer-thumb cart-drawer-thumb-hover";
        hover.src = front;
        hover.alt = "";
        hover.setAttribute("aria-hidden", "true");
        hover.decoding = "async";
        hover.addEventListener("error", () => hover.remove(), { once: true });
        thumbWrap.appendChild(hover);
      }
      img.addEventListener("error", () => {
        if (hover && img.src !== new URL(front, location.href).href) {
          hover.remove(); hover = null;  // no back photo → show the front
          img.src = front;
        } else {
          img.remove();
        }
      });
    }

    const main = document.createElement("div");
    main.className = "cart-drawer-item-main";

    const titleEl = document.createElement("div");
    titleEl.className = "cart-drawer-item-title";
    titleEl.textContent = item.title || "";

    const metaEl = document.createElement("div");
    metaEl.className = "cart-drawer-item-meta";

    const bits = [];
    if (item.color) bits.push(item.color);
    if (item.size) bits.push(item.size);
    metaEl.textContent = bits.join(" · ");

    main.appendChild(titleEl);
    main.appendChild(metaEl);

    const controls = document.createElement("div");
    controls.className = "cart-drawer-item-controls";

    const minusBtn = document.createElement("button");
    minusBtn.type = "button";
    minusBtn.textContent = "−";

    const qtyLabel = document.createElement("span");
    qtyLabel.textContent = String(qtyOf(item));

    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.textContent = "+";

    controls.appendChild(minusBtn);
    controls.appendChild(qtyLabel);
    controls.appendChild(plusBtn);

    row.appendChild(thumbWrap);
    row.appendChild(main);
    row.appendChild(controls);

    minusBtn.addEventListener("click", () => changeQuantity(idx, -1));
    plusBtn.addEventListener("click", () => changeQuantity(idx, +1));

    return row;
  }

  // BAG [n] in the menubar — works on every page, even ones without the drawer
  function render() {
    const items = readCart();
    const count = totalQty(items);

    // BAG [n] in the menubar — works on every page, even ones without the drawer
    const badge = document.getElementById("cartMenuCount");
    if (badge) badge.textContent = count ? ` [${count}]` : "";

    if (!listEl || !countEl) return;
    listEl.innerHTML = "";

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "cart-drawer-empty";
      empty.textContent = "your bag is empty.";
      listEl.appendChild(empty);
      countEl.textContent = "items: 0";
      return;
    }

    items.forEach((it, idx) => listEl.appendChild(renderRow(it, idx)));

    const subtotal = items.reduce((sum, it) => sum + parsePrice(it.displayPrice) * qtyOf(it), 0);
    const subtotalText = "$" + subtotal.toFixed(2).replace(/\.00$/, "");
    countEl.innerHTML =
      `items: ${count}
       <span class="cart-drawer-subtotal">
         <span class="cart-drawer-subtotal-label">subtotal</span>
         ${subtotalText}
       </span>`;
  }

  /* ---------- add (product page + favorites) ---------- */

  // Add one of this product (a row from the sheet) in this size. All sizes of
  // an item count together toward what's left (sales cap). Returns "" when
  // added, or a short message saying why it couldn't be.
  function addItem(row, size, remaining = Infinity) {
    const closed = closedMessage();
    if (closed) return closed;
    const items = readCart();
    const priceId = row["StripePriceId"] || "";
    const inBag = totalQty(items.filter((it) => it.priceId === priceId));
    if (inBag + 1 > remaining) {
      return remaining <= 0 ? "sold out." : `only ${remaining} left — your bag already has ${inBag}.`;
    }

    const color = row["ColorDescription"] || "";
    const existing = items.find((it) => it.priceId === priceId && it.size === size && (it.color || "") === color);
    if (existing) existing.quantity = qtyOf(existing) + 1;
    else items.push({
      id: row["UniqueID"] || "",
      priceId,
      title: row["Title"] || "",
      displayPrice: row["Price"] || "",
      file: window.REFProducts.cartImageFile(row["UniqueID"]),
      size,
      color,
      quantity: 1,
    });

    saveCart(items);
    render();
    openPanelTemporarily(3000);
    return "";
  }

  /* ---------- quantity ---------- */

  function changeQuantity(index, delta) {
    const items = readCart();
    if (index < 0 || index >= items.length) return;

    const item = items[index];
    const next = qtyOf(item) + delta;

    if (next <= 0) items.splice(index, 1);
    else item.quantity = next;

    saveCart(items);
    render();
  }

  // Outside the pre-order window (shop-settings.js) → why buying is off,
  // or "" while it's open. Pages without the shop settings say "".
  function closedMessage() {
    const P = window.REFProducts;
    if (!P || P.orderingOpen()) return "";
    return P.orderingPhase() === "after"
      ? "pre-orders for this batch are closed."
      : "pre-orders haven't opened yet.";
  }

  /* ---------- checkout (GET navigation) ---------- */

  async function handleCheckoutClick() {
    const items = readCart();
    if (!items.length) return;

    const closed = closedMessage();
    if (closed) {
      alert(`sorry — ${closed}`);
      return;
    }

    if (items.some((it) => !it.priceId)) {
      alert("one or more items are missing a stripe price id.");
      return;
    }

    if (checkoutBtn) {
      checkoutBtn.disabled = true;
      checkoutBtn.textContent = "LOADING…";
    }

    try {
      const payload = {
        items: items.map((it) => ({
          id: it.id || "",
          priceId: it.priceId,
          quantity: qtyOf(it),
          title: it.title || "",
          size: it.size || "",
          color: it.color || "",
        })),
        cancelUrl: window.location.href,
      };

      // Signed in? Send proof of who it is, so the order is saved to their
      // account's order history. Guests check out exactly as before.
      try {
        const token = window.refAccount && (await window.refAccount.getIdToken());
        if (token) payload.idToken = token;
      } catch (e) {
        console.warn("[cart] couldn't attach account, checking out as guest", e);
      }

      const encoded = toBase64Url(JSON.stringify(payload));
      window.location.href = `${PAYMENTS_URL}?payload=${encodeURIComponent(encoded)}`;
    } catch (err) {
      console.error("[cart] checkout error", err);
      alert("checkout error.");

      if (checkoutBtn) {
        checkoutBtn.disabled = false;
        checkoutBtn.textContent = "CHECKOUT";
      }
    }
  }

  /* ---------- init ---------- */

  // Checkout sends people back with ?soldout=<priceIds> when an item in the
  // bag has fewer left than they asked for (sales cap). Tell them which.
  function handleSoldOutReturn() {
    const params = new URLSearchParams(window.location.search);
    const ids = (params.get("soldout") || "").split(",").filter(Boolean);
    dropParam("soldout");
    if (!ids.length) return;

    const names = readCart()
      .filter((it) => ids.includes(it.priceId))
      .map((it) => it.title || "an item");
    const list = [...new Set(names)].join(", ") || "an item in your bag";
    alert(`sorry — ${list} is sold out or doesn't have enough left. please update your bag.`);
  }

  // Checkout refused because the batch has closed (?closed=1, payments backend)
  function handleClosedReturn() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("closed")) return;
    dropParam("closed");
    alert("sorry — pre-orders for this batch are closed.");
  }

  // Checkout bounced back with ?checkout_error=1 → short friendly note
  function handleCheckoutErrorReturn() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("checkout_error")) return;
    dropParam("checkout_error");
    alert("sorry — checkout didn't go through. please try again in a moment.");
  }

  // Keep bag prices current: if an item's price changed since it was added
  // (e.g. a discount), update it from the shop's product list.
  function refreshFromCatalog() {
    if (!window.REFProducts || !readCart().length) return;
    window.REFProducts.loadProducts().then((rows) => {
      const byId = Object.fromEntries(rows.map((r) => [String(r["UniqueID"]), r]));
      const items = readCart();
      let changed = false;
      items.forEach((it) => {
        const row = byId[String(it.id)];
        if (!row) return;
        const priceId = row["StripePriceId"] || it.priceId;
        const price = row["Price"] || it.displayPrice;
        if (priceId !== it.priceId || price !== it.displayPrice) {
          it.priceId = priceId;
          it.displayPrice = price;
          changed = true;
        }
      });
      if (changed) { saveCart(items); render(); }
    }).catch(() => {});
  }

  function init() {
    handleSoldOutReturn();
    handleCheckoutErrorReturn();
    handleClosedReturn();
    refreshFromCatalog();
    // BAG button in menubar — event delegation
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const toggle = target.closest("[data-cart-toggle]");
      if (toggle) {
        e.preventDefault();
        togglePanel();
      }
    });

    // Drawer close button
    if (panel) {
      const closeBtn = panel.querySelector("[data-cart-close]");
      if (closeBtn) {
        closeBtn.addEventListener("click", (e) => {
          e.preventDefault();
          closePanel();
        });
      }
    }

    // Overlay click closes drawer
    if (overlay) overlay.addEventListener("click", () => closePanel());

    // Checkout
    if (checkoutBtn) {
      checkoutBtn.addEventListener("click", (e) => {
        e.preventDefault();
        handleCheckoutClick();
      });
    }

    window.addEventListener("ref-menubar-ready", () => render());

    // Bag changed in another tab (e.g. cleared after paying) → refresh this one
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY || e.key === null) render();
    });

    render();

    window.refCart = {
      add: addItem,
      openPanel,
      closePanel,
      openPanelTemporarily,
      render,
      clearCart: () => clearCart("manual"),
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
