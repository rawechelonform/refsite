// shop-settings.js — small shop-wide settings you can change any time.
//
// batchCloses: when the current pre-order batch closes, written the way you
//   want it shown, e.g. "December 20" or "Dec 20, 2026".
//   Leave it "" (empty) to hide the date — the notice then just says orders
//   ship once production is complete.
//
// allocation: the DISTRIBUTION NOTICE pop-up on the Common Hall page
//   (hall-notice.js). All times are Eastern Time (ET, New York):
//   -05:00 is EST (winter); use -04:00 for dates in summer (EDT).
//   - opens / closes: when pre-orders open and close
//   - notice / batch: the numbers shown on the notice
//   Set show: false to hide the pop-up (nothing is deleted; true brings it back).
//   The dates still control everything else (COMING SOON, product pages, and
//   the "TIME UNTIL PRE-ORDER CLOSES" bar).
//
// After closes: product pages stay viewable but buying is off, and the
//   Common Hall + product pages show "BATCH 001 — CLOSED. NOTIFY ME OF
//   BATCH 002." at the top.
//   The payments backend also refuses checkout after the close date — for a
//   new batch, update PREORDER_CLOSES there too (ref-payments-backend,
//   api/payments.js, or the PREORDER_CLOSES setting in Vercel).
//
// PREVIEW: add ?preview=open to any shop/product page address to see the
//   site as if pre-orders were open (or ?preview=closed: as if the batch
//   had closed) — only in your browser, until you close
//   the tab (or add ?preview=off). Visitors are not affected.

window.REFShopSettings = {
  batchCloses: "February 15, 2027",

  allocation: {
    show: true,
    notice: "571",
    batch: "001",
    opens:  "2027-02-01T00:00:00-05:00",
    closes: "2027-02-15T23:59:59-05:00",
  },
};
