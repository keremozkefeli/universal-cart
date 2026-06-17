(function () {
  if (window.__ucLoaded) return;
  window.__ucLoaded = true;

  // ── Utilities ──────────────────────────────────────────────────────────────

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );
  }

  function safeUrl(url) {
    try {
      const u = new URL(url);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? url : '#';
    } catch { return '#'; }
  }

  function meta(prop) {
    return (
      document.querySelector(`meta[property="${prop}"]`)?.content ??
      document.querySelector(`meta[name="${prop}"]`)?.content ??
      null
    );
  }

  function fmtPrice(val, cur) {
    const sym = { USD: '$', EUR: '€', GBP: '£', TRY: '₺', JPY: '¥', CAD: 'CA$', AUD: 'A$' };
    const n = parseFloat(String(val).replace(/[^\d.]/g, ''));
    if (isNaN(n)) return String(val);
    const s = sym[cur] ?? (cur ? cur + ' ' : '');
    return s + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // ── JSON-LD extraction (Schema.org Product) ────────────────────────────────

  function fromJsonLd() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const prod = findProduct(JSON.parse(s.textContent));
        if (prod) return prod;
      } catch (_) {}
    }
    return null;
  }

  function extractImgUrl(img) {
    if (!img) return null;
    if (typeof img === 'string') return img;
    const first = Array.isArray(img) ? img[0] : img;
    if (!first) return null;
    if (typeof first === 'string') return first;
    return first.url ?? first.contentUrl ?? first['@id'] ?? null;
  }

  function findProduct(node) {
    if (!node || typeof node !== 'object') return null;
    const type = node['@type'];
    if (type === 'Product' || (Array.isArray(type) && type.includes('Product'))) {
      const offers = node.offers;
      const offer = Array.isArray(offers) ? offers[0] : offers;
      return {
        name: node.name ?? null,
        price: offer?.price ? fmtPrice(offer.price, offer.priceCurrency) : null,
        image: extractImgUrl(node.image),
        url: safeUrl(node.url ?? location.href),
        site: location.hostname.replace(/^www\./, '')
      };
    }
    if (node['@graph']) return findProduct(node['@graph']);
    if (Array.isArray(node)) {
      for (const item of node) { const r = findProduct(item); if (r) return r; }
    }
    return null;
  }

  // ── Open Graph + heuristic fallback ───────────────────────────────────────

  const PRICE_SELECTORS = [
    '[itemprop="price"]',
    '.a-price .a-offscreen',          // Amazon
    '[data-product-price]',
    '[data-price]',
    '#priceblock_ourprice',           // Amazon legacy
    '.product__price',                // Shopify
    '.price__current',
    '.woocommerce-Price-amount',      // WooCommerce
    '.price-item--regular',
    '.pdp-price',
    '.product-price',
    '.final-price',
    '#product-price',
    '[class*="ProductPrice"]',
    '[class*="product-price"]',
    '[class*="current-price"]',
    '[class*="price-amount"]',
  ];

  function heuristicPrice() {
    for (const sel of PRICE_SELECTORS) {
      try {
        const el = document.querySelector(sel);
        if (!el) continue;
        const txt = (
          el.getAttribute('content') ??
          el.getAttribute('data-price') ??
          el.textContent ??
          ''
        ).trim().replace(/\s+/g, ' ').slice(0, 40);
        if (txt && /\d/.test(txt)) return txt;
      } catch (_) {}
    }
    return null;
  }

  function fromMeta() {
    const name = meta('og:title') ?? meta('twitter:title') ?? document.title ?? null;
    if (!name) return null;
    const price =
      meta('product:price:amount') ??
      meta('og:price:amount') ??
      heuristicPrice();
    const currency = meta('product:price:currency') ?? meta('og:price:currency') ?? '';
    return {
      name,
      price: price ? (currency ? fmtPrice(price, currency) : price) : null,
      image: meta('og:image') ?? meta('twitter:image') ?? null,
      url: safeUrl(meta('og:url') ?? location.href),
      site: location.hostname.replace(/^www\./, '')
    };
  }

  function detect() {
    const jld = fromJsonLd();
    const og = fromMeta();
    if (jld?.name) {
      // JSON-LD wins for name/price/url, but use og:image as fallback if JSON-LD has none
      if (!jld.image && og?.image) jld.image = og.image;
      return jld;
    }
    if (og?.name) return og;
    return null;
  }

  // ── Screenshot fallback ────────────────────────────────────────────────────

  const PRODUCT_IMG_SELECTORS = [
    '#landingImage', '#main-image-container img',   // Amazon
    '[data-main-image]',
    '.product-image-main img', '.product__media img',
    '.product__image img', '.product-media img',
    '.pdp-image img', '.primary-image img',
    '[class*="ProductImage"] img', '[class*="product-image"] img',
    '[class*="gallery-image"] img', 'figure.product img',
  ];

  function findBestImageEl() {
    for (const sel of PRODUCT_IMG_SELECTORS) {
      try {
        const el = document.querySelector(sel);
        if (el?.tagName === 'IMG' && el.naturalWidth > 80) return el;
      } catch (_) {}
    }
    return [...document.querySelectorAll('img')]
      .filter(img => {
        if (img.naturalWidth < 80 || img.naturalHeight < 80) return false;
        const r = img.getBoundingClientRect();
        return r.width > 80 && r.top >= 0 && r.top < window.innerHeight;
      })
      .sort((a, b) => (b.naturalWidth * b.naturalHeight) - (a.naturalWidth * a.naturalHeight))[0] ?? null;
  }

  function getBestImageRect() {
    const el = findBestImageEl();
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    return {
      x: Math.round(r.left), y: Math.round(r.top),
      width: Math.round(r.width), height: Math.round(r.height),
      dpr: window.devicePixelRatio || 1,
    };
  }

  function captureImage() {
    return new Promise(resolve => {
      const rect = getBestImageRect();
      if (!rect) { resolve(null); return; }
      try {
        chrome.runtime.sendMessage({ type: 'CAPTURE_IMAGE', rect }, r => resolve(r?.dataUrl ?? null));
      } catch (_) { resolve(null); }
    });
  }

  // ── Shadow DOM floating button ─────────────────────────────────────────────

  const CSS = `
    :host {
      all: initial;
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    * { box-sizing: border-box; }

    .preview {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #fff;
      border-radius: 14px;
      padding: 10px 14px 10px 10px;
      box-shadow: 0 4px 24px rgba(0,0,0,.14), 0 1px 4px rgba(0,0,0,.07);
      max-width: 290px;
      opacity: 0;
      transform: translateY(6px) scale(0.97);
      transition: opacity .18s ease, transform .18s ease;
      pointer-events: auto;
    }
    :host(:hover) .preview { opacity: 1; transform: none; }

    .thumb {
      width: 52px;
      height: 52px;
      object-fit: cover;
      border-radius: 8px;
      flex-shrink: 0;
      background: #f3f4f6;
    }
    .thumb-ph {
      width: 52px;
      height: 52px;
      border-radius: 8px;
      background: #f3f4f6;
      flex-shrink: 0;
    }
    .info { flex: 1; min-width: 0; }
    .pname {
      font-size: 13px;
      font-weight: 600;
      color: #111;
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .pprice { font-size: 13px; font-weight: 700; color: #2563eb; margin-top: 3px; }
    .psite  { font-size: 11px; color: #9ca3af; margin-top: 2px; }

    .btn {
      all: unset;
      display: flex;
      align-items: center;
      gap: 8px;
      background: #111;
      color: #fff;
      border-radius: 100px;
      padding: 11px 20px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(0,0,0,.22);
      transition: background .15s, transform .12s, box-shadow .15s;
      pointer-events: auto;
      white-space: nowrap;
    }
    .btn:hover { background: #333; transform: scale(1.03); box-shadow: 0 6px 22px rgba(0,0,0,.28); }
    .btn:active { transform: scale(0.97); }
    .btn.done { background: #16a34a; }
  `;

  const CART_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>`;

  function inject(prod) {
    if (document.getElementById('uc-host')) return;
    const host = document.createElement('div');
    host.id = 'uc-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = CSS;

    const preview = document.createElement('div');
    preview.className = 'preview';
    preview.innerHTML = `
      ${prod.image
        ? `<img class="thumb" src="${esc(prod.image)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'thumb-ph'}))">`
        : '<div class="thumb-ph"></div>'
      }
      <div class="info">
        <div class="pname">${esc(prod.name)}</div>
        ${prod.price ? `<div class="pprice">${esc(prod.price)}</div>` : ''}
        <div class="psite">${esc(prod.site)}</div>
      </div>
    `;

    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.innerHTML = `${CART_ICON}<span>Add to Cart</span>`;

    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const span = btn.querySelector('span');
      span.textContent = 'Adding…';

      const item = { ...prod };
      const shot = await captureImage();
      if (!item.image) {
        item.image = shot;       // no URL — use screenshot as primary
      } else if (shot) {
        item.screenshot = shot;  // has URL — keep screenshot as onerror backup
      }

      try {
        chrome.runtime.sendMessage({ type: 'ADD_ITEM', item }, () => {
          span.textContent = 'Added!';
          btn.classList.add('done');
          btn.disabled = false;
          setTimeout(() => { span.textContent = 'Add to Cart'; btn.classList.remove('done'); }, 2200);
        });
      } catch (_) { btn.disabled = false; }
    });

    shadow.append(style, preview, btn);
    document.body.appendChild(host);
  }

  // Inject button when a product is detected
  const prod = detect();
  if (prod?.name) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => inject(prod), { once: true });
    } else {
      inject(prod);
    }
  }

  // Popup can request the current page's product data
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'GET_PAGE_PRODUCT') {
      const product = detect();
      // Include image element position so popup can request a screenshot crop if no URL
      if (product && !product.image) {
        product.imageRect = getBestImageRect();
      }
      reply({ product });
      return true;
    }
  });
})();
