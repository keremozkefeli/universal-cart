# Universal Cart

A Chrome extension that works as a single shopping cart across every website. Add items from any product page — price, image, and a direct link are saved automatically.

---

## Features

- **Works everywhere** — detects products on any site using Schema.org structured data, Open Graph tags, and site-specific CSS selectors (Amazon, IKEA, Shopify, WooCommerce, and more)
- **Image grid view** — clean two/three-column popup with large product photos
- **Category filters** — Tops, Bottoms, Outerwear, Shoes, Bags chips let you filter saved items
- **Screenshot fallback** — if a site blocks its image URLs, the extension screenshots the product image at add-time and stores it locally
- **Persistent** — cart survives browser restarts and tab changes (`chrome.storage.local`)
- **Estimated total** — sums prices when items share a currency
- **Remove & clear** — remove individual items or wipe the whole cart

---

## Installation (Chrome)

This extension is not on the Chrome Web Store yet — load it manually in Developer Mode.

1. **Download** — clone or download this repo as a ZIP and unzip it
   ```
   git clone https://github.com/KikoKerem/universal-cart.git
   ```
   or click **Code → Download ZIP** on GitHub

2. **Open Chrome extensions** — go to `chrome://extensions`

3. **Enable Developer Mode** — toggle the switch in the top-right corner

4. **Load unpacked** — click **Load unpacked** and select the `universal-cart` folder

5. **Pin it** — click the puzzle-piece icon in the Chrome toolbar and pin Universal Cart for quick access

---

## Usage

### Adding items

Browse to any product page. A floating **Add to Cart** button appears in the bottom-right corner when a product is detected. Hover it to preview the item, click it to add.

If the button doesn't appear automatically, click the extension icon → **+ Add This Page**.

### Viewing your cart

Click the extension icon in the toolbar. Your saved items appear as a photo grid. Click any item to open its original product page in a new tab.

### Filtering

Use the category chips (Tops, Bottoms, Outerwear, Shoes, Bags) to filter. Tap a chip to select it, tap again to deselect.

### Removing items

Hover any card and click the **×** that appears in the corner. Use the **≡** menu → **Clear all items** to wipe the whole cart.

---

## How it works

The content script runs on every page and tries three strategies in order:

| Strategy | What it reads | Coverage |
|---|---|---|
| JSON-LD (`application/ld+json`) | Schema.org `Product` type | Most major retailers |
| Open Graph meta tags | `og:title`, `og:image`, `product:price:amount` | Almost every website |
| CSS heuristics | Common price/image selectors per platform | Amazon, IKEA, Shopify, WooCommerce |

If a product image can't be loaded (blocked CDN, missing meta tag), the extension captures a cropped screenshot of the product image area at the moment you click **Add to Cart** and stores it locally as a JPEG.

All data is stored in `chrome.storage.local` — nothing leaves your browser.

---

## File structure

```
universal-cart/
├── manifest.json       # Chrome extension config (Manifest V3)
├── background.js       # Service worker: storage, screenshot capture
├── content.js          # Injected into every page: product detection, floating button
└── popup/
    ├── popup.html      # Cart UI markup
    ├── popup.css       # Styles
    └── popup.js        # Cart rendering, filters, add/remove logic
```

---

## Supported sites (tested)

Amazon · IKEA · Farfetch · Shopify stores · WooCommerce stores · ASOS · Zara · Golden Goose · RIMOWA · Fenerium · and most sites with Open Graph tags

---

## Roadmap

- [ ] Chrome Web Store listing
- [ ] Export cart as list (copy, share link)
- [ ] Price drop alerts
- [ ] Side panel mode (`chrome.sidePanel`)
- [ ] Firefox / Safari port

---

## License

MIT
