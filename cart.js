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

  function safeDispatchCartChanged(items) {
    try {
      window.dispatchEvent(
        new CustomEvent("ref-cart-changed", { detail: { items } })
      );
    } catch (_) {}
  }

  function clearCart(reason) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}

    safeDispatchCartChanged([]);
    // If cart UI exists on this page, re-render it
    try {
      if (typeof render === "function") render();
    } catch (_) {}

    // Visible proof in console that this ran
    try {
      console.log("[cart] cleared", reason);
    } catch (_) {}
  }

  (function clearCartOnStripeSuccessReturn() {
    try {
      const params = new URLSearchParams(window.location.search);
      const path = (window.location.pathname || "").toLowerCase();

      const hasSessionId = params.has("session_id");
      const isSuccessPage = path.endsWith("/success.html") || path.includes("success");

      if (hasSessionId || isSuccessPage) {
        clearCart(hasSessionId ? "stripe session_id" : "success page");

        // Remove session_id so refresh/back doesn’t keep re-triggering
        if (hasSessionId) {
          const url = new URL(window.location.href);
          url.searchParams.delete("session_id");
          window.history.replaceState({}, "", url.toString());
        }
      }
    } catch (_) {}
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
    // IMPORTANT: if empty, remove the key entirely (hard clear)
    try {
      if (!items || items.length === 0) {
        localStorage.removeItem(STORAGE_KEY);
        safeDispatchCartChanged([]);
        return;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (_) {}

    safeDispatchCartChanged(items);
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

  function getMenuBadgeEl() {
    return document.getElementById("cartMenuCount");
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
      const img = document.createElement("img");
      img.className = "cart-drawer-thumb";
      img.src = IMAGE_BASE + item.file;
      img.alt = item.title || "";
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => img.remove(), { once: true });
      thumbWrap.appendChild(img);

      // Hover: swap to the 2nd photo (products/<id>/<id>_1.png → <id>_2.png)
      const m = item.file.match(/^(.*_)1(\.[a-z]+)$/i);
      if (m) {
        const back = document.createElement("img");
        back.className = "cart-drawer-thumb cart-drawer-thumb-hover";
        back.src = IMAGE_BASE + m[1] + "2" + m[2];
        back.alt = "";
        back.setAttribute("aria-hidden", "true");
        back.decoding = "async";
        back.addEventListener("error", () => back.remove(), { once: true }); // no _2 → no swap
        thumbWrap.appendChild(back);
      }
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
    qtyLabel.textContent = String(item.quantity || 1);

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
  function updateBadge(items) {
    const badge = getMenuBadgeEl();
    if (!badge) return;
    const totalQty = (items || readCart()).reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
    badge.textContent = totalQty ? ` [${totalQty}]` : "";
  }

  function render() {
    updateBadge();
    if (!listEl || !countEl) return;

    const items = readCart();
    listEl.innerHTML = "";

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "cart-drawer-empty";
      empty.textContent = "your bag is empty.";
      listEl.appendChild(empty);

      countEl.textContent = "items: 0";

      const badgeEmpty = getMenuBadgeEl();
      if (badgeEmpty) badgeEmpty.textContent = "";
      return;
    }

    items.forEach((it, idx) => listEl.appendChild(renderRow(it, idx)));

    const totalQty = items.reduce((sum, it) => sum + (it.quantity || 0), 0);

    let subtotal = 0;
    items.forEach((it) => {
      const q = it.quantity || 0;
      subtotal += parsePrice(it.displayPrice) * q;
    });

    const subtotalText = "$" + subtotal.toFixed(2).replace(/\.00$/, "");

    countEl.innerHTML =
      `items: ${totalQty}
       <span class="cart-drawer-subtotal">
         <span class="cart-drawer-subtotal-label">subtotal</span>
         ${subtotalText}
       </span>`;

    const badge = getMenuBadgeEl();
    if (badge) badge.textContent = totalQty ? ` [${totalQty}]` : "";
  }

  /* ---------- quantity ---------- */

  function changeQuantity(index, delta) {
    const items = readCart();
    if (index < 0 || index >= items.length) return;

    const item = items[index];
    const next = (item.quantity || 0) + delta;

    if (next <= 0) items.splice(index, 1);
    else item.quantity = next;

    saveCart(items);
    render();
  }

  /* ---------- checkout (GET navigation) ---------- */

  async function handleCheckoutClick() {
    const items = readCart();
    if (!items.length) return;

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
          quantity: Number(it.quantity) > 0 ? Number(it.quantity) : 1,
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
    if (!ids.length) return;

    const names = readCart()
      .filter((it) => ids.includes(it.priceId))
      .map((it) => it.title || "an item");
    const list = [...new Set(names)].join(", ") || "an item in your bag";
    alert(`sorry — ${list} is sold out or doesn't have enough left. please update your bag.`);

    params.delete("soldout");
    const q = params.toString();
    history.replaceState(null, "", window.location.pathname + (q ? "?" + q : "") + window.location.hash);
  }

  // Checkout bounced back with ?checkout_error=1 → short friendly note
  function handleCheckoutErrorReturn() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("checkout_error")) return;
    alert("sorry — checkout didn't go through. please try again in a moment.");
    params.delete("checkout_error");
    const q = params.toString();
    history.replaceState(null, "", window.location.pathname + (q ? "?" + q : "") + window.location.hash);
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
