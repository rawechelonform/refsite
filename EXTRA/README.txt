EXTRA — pages and files the live site does NOT use (nothing links to them).
Kept here so they're out of the way but not lost: unfinished pages
(Girls' Room, Room, Thoughts, Archive) and old test/experiment pages.

Their links to shared files (menubar, fonts, images) point one folder up
("../"), so they still open from here. The Girls' Room images stay in the
main girlsroom/ folder.

To bring a page back into the site: move it (and its .js/.css) back to
the main folder and remove the "../" from its links.

Also here: package.json / package-lock.json (installed the Stripe library,
which the site never used — Stripe runs in ref-payments-backend) and
netlify.toml (old Netlify setup; the site is on Neocities now).
ARCHIVE/ — the old bag + checkout pages (replaced by the slide-out bag and Stripe Checkout).
fonts/coral-pixels/ — Coral Pixels font; no page uses it (the pages pointed at a .woff2 that never existed).
