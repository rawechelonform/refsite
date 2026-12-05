#!/usr/bin/env python3
# Downloads the Google Sheet tabs the shop uses into this folder.
# Run:  python3 assets/productdescriptions/update_REFsiteproductdescriptions.py
import urllib.request, os

SHEET_ID = "1ChEJHOebdtZLAgGKED-1c0kLeO6OvsthxqLEgJ0tXXM"
FOLDER = os.path.dirname(os.path.abspath(__file__))

# tab gid (number after #gid= in the sheet URL)  ->  local file
TABS = {
    "0":          "REFsiteproductdescriptions.csv",  # Products
    "865304466":  "REFsite_tops_sizechart.csv",      # Top Details (size chart + fabric + care)
    "1143724013": "REFsite_bottoms_sizechart.csv",   # Bottom Details (size chart + fabric + care)
}

for gid, filename in TABS.items():
    url = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=csv&gid={gid}"
    path = os.path.join(FOLDER, filename)
    print(f"updating {filename}...")
    with urllib.request.urlopen(url) as r, open(path, "wb") as f:
        f.write(r.read())
print("done.")
