/**
 * REF — Sync to Stripe  (Google Apps Script, bound to the products Google Sheet)
 *
 * Install: in the sheet, Extensions → Apps Script → replace Code.gs with this
 * file → Save → reload the sheet. A "REF" menu appears.
 *
 *   REF → Set Stripe key…   (once per key; stored in hidden script settings, never in a cell)
 *   REF → Sync to Stripe
 *
 * Charges the Discounted Price when it's filled in, otherwise the Original Price.
 *
 * For each row on the Products tab that has a UniqueID and a Price:
 *   - no StripePriceId  → creates a Stripe product + price, writes the price id into the cell
 *   - StripePriceId set → if the sheet Price changed, makes a new price on the same product,
 *                          archives the old one, and writes the new id into the cell
 *                          (Stripe never edits prices; sales-cap counts follow the product)
 *   - product name kept in sync: "Title Style [Color]" — same as the website grid
 *   - a price id shared by two rows: the later row gets its own product + price
 *
 * Use a RESTRICTED key (rk_test_… / rk_live_…) with Products: Write and Prices: Write.
 */

const SHEET_NAME = "Products";

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("REF")
    .addItem("Sync to Stripe", "syncToStripe")
    .addSeparator()
    .addItem("Set Stripe key…", "setStripeKey")
    .addToUi();
}

function setStripeKey() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt(
    "Stripe key",
    "Paste a restricted key (rk_test_… for sandbox, rk_live_… for live).\n" +
      "It is stored in this sheet's hidden script settings, not in any cell.",
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const key = res.getResponseText().trim();
  if (!/^(rk|sk)_(test|live)_/.test(key)) {
    ui.alert("That doesn't look like a Stripe key (should start with rk_test_ or rk_live_).");
    return;
  }
  PropertiesService.getScriptProperties().setProperty("STRIPE_KEY", key);
  ui.alert("Saved. Mode: " + (key.indexOf("_live_") > 0 ? "LIVE" : "SANDBOX / TEST"));
}

// ---------- Stripe API ----------

function stripe_(method, path, params) {
  const key = PropertiesService.getScriptProperties().getProperty("STRIPE_KEY");
  if (!key) throw new Error("No Stripe key yet — use REF → Set Stripe key… first.");
  const opts = {
    method: method,
    headers: { Authorization: "Bearer " + key },
    muteHttpExceptions: true,
  };
  if (params) opts.payload = formEncode_(params);
  const res = UrlFetchApp.fetch("https://api.stripe.com/v1/" + path, opts);
  const body = JSON.parse(res.getContentText() || "{}");
  if (res.getResponseCode() >= 400) {
    const err = new Error((body.error && body.error.message) || "Stripe error " + res.getResponseCode());
    err.code = res.getResponseCode();
    throw err;
  }
  return body;
}

function formEncode_(obj, prefix) {
  const parts = [];
  Object.keys(obj).forEach(function (k) {
    const v = obj[k];
    const name = prefix ? prefix + "[" + k + "]" : k;
    if (v === undefined || v === null) return;
    if (typeof v === "object") parts.push(formEncode_(v, name));
    else parts.push(encodeURIComponent(name) + "=" + encodeURIComponent(String(v)));
  });
  return parts.filter(String).join("&");
}

function getOrNull_(path) {
  try {
    return stripe_("get", path);
  } catch (e) {
    if (e.code === 404) return null;
    throw e;
  }
}

// ---------- Sync ----------

function syncToStripe() {
  const ui = SpreadsheetApp.getUi();
  const key = PropertiesService.getScriptProperties().getProperty("STRIPE_KEY") || "";
  const mode = key.indexOf("_live_") > 0 ? "LIVE" : "SANDBOX / TEST";
  if (ui.alert("Sync to Stripe (" + mode + ")?", ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;

  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('No tab named "' + SHEET_NAME + '"');
  const values = sheet.getDataRange().getDisplayValues();

  // header row = the one containing "UniqueID"
  const h = values.findIndex(function (r) { return r.indexOf("UniqueID") >= 0; });
  if (h < 0) throw new Error("Couldn't find the UniqueID header row.");
  const head = values[h].map(function (c) { return c.trim(); });
  const col = function (name) { return head.indexOf(name); };
  const cId = col("UniqueID"), cStyle = col("StyleCode"), cTitle = col("Title"),
        cColor = col("ColorDescription"), cPriceId = col("StripePriceId");
  // Two "Price" columns, told apart by the label above: Original / Discounted
  const above = h > 0 ? values[h - 1] : [];
  let cOriginal = -1, cDiscount = -1;
  head.forEach(function (n, i) {
    if (n !== "Price") return;
    if (/discount/i.test(above[i] || "")) cDiscount = i;
    else if (cOriginal < 0) cOriginal = i;
  });
  if (cId < 0 || cPriceId < 0 || cOriginal < 0) {
    throw new Error("Need UniqueID, Price and StripePriceId columns.");
  }

  const log = [];
  const seenPriceIds = {};   // price ids already claimed by an earlier row
  const seenProducts = {};   // Stripe products already claimed by an earlier row

  for (let r = h + 1; r < values.length; r++) {
    const row = values[r];
    const id = (row[cId] || "").trim();
    if (!id) continue;

    // charge the Discounted Price if there is one, else the Original Price
    // e.g. "$65" → 6500 cents
    const discText = cDiscount >= 0 ? (row[cDiscount] || "").trim() : "";
    const priceText = discText || (row[cOriginal] || "").trim();
    const cents = Math.round(parseFloat(priceText.replace(/[^0-9.]/g, "")) * 100);
    if (!cents) { log.push(id + ": skipped (no price)"); continue; }

    const style = (row[cStyle] || "").replace(/_/g, " ").trim();
    const color = (row[cColor] || "").trim();
    const name = [row[cTitle], style, color ? "[" + color + "]" : ""]
      .map(function (s) { return (s || "").trim(); }).filter(String).join(" ");

    let priceId = (row[cPriceId] || "").trim();
    if (priceId && seenPriceIds[priceId]) priceId = ""; // shared with an earlier row → give this row its own

    try {
      let price = priceId ? getOrNull_("prices/" + priceId) : null;
      let stray = null;
      // this row's price sits on a product another row already uses → give
      // this row its own product, and archive the misplaced price afterwards
      if (price && seenProducts[price.product]) {
        stray = price;
        price = null;
      }
      if (priceId) seenPriceIds[priceId] = true;

      if (price && price.unit_amount === cents && price.currency === "usd" && price.active) {
        // up to date — keep the product's name and default price in sync
        const product = stripe_("get", "products/" + price.product);
        if (product.name !== name || product.default_price !== price.id) {
          stripe_("post", "products/" + product.id, { name: name, default_price: price.id });
          log.push(id + ": " + (product.name !== name ? "renamed → " + name : "fixed default price"));
        } else {
          log.push(id + ": ok");
        }
        seenProducts[product.id] = id;
      } else {
        // which product? existing price's product, or our own ref_<id> product
        let productId = price ? price.product : "ref_" + id;
        if (!price) {
          const existing = getOrNull_("products/" + productId);
          if (!existing) {
            stripe_("post", "products", { id: productId, name: name, metadata: { uniqueId: id } });
          } else if (existing.name !== name) {
            stripe_("post", "products/" + productId, { name: name });
          }
        }
        const created = stripe_("post", "prices", {
          product: productId,
          unit_amount: cents,
          currency: "usd",
          metadata: { uniqueId: id },
        });
        stripe_("post", "products/" + productId, { default_price: created.id, name: name });
        if (price && price.active) {
          stripe_("post", "prices/" + price.id, { active: false }); // archive the old price
        }
        if (stray && stray.active) {
          try { stripe_("post", "prices/" + stray.id, { active: false }); } catch (e) {}
        }
        seenProducts[productId] = id;
        sheet.getRange(r + 1, cPriceId + 1).setValue(created.id);
        priceId = created.id;
        log.push(id + ": " + (price ? "new price " : "created ") + priceText + " → " + created.id);
      }
      seenPriceIds[priceId] = true;
    } catch (e) {
      log.push(id + ": ERROR — " + e.message);
    }
  }

  ui.alert("Stripe sync (" + mode + ")", log.join("\n"), ui.ButtonSet.OK);
}
