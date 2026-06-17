// ── DOM ────────────────────────────────────────────────────────────────────

const $subtitle  = document.getElementById('subtitle');
const $totalPill = document.getElementById('total-pill');
const $btnMenu   = document.getElementById('btn-menu');
const $menuPanel = document.getElementById('menu-panel');
const $btnAdd    = document.getElementById('btn-add');
const $btnClear  = document.getElementById('btn-clear');
const $btnAddEmpty = document.getElementById('btn-add-empty');
const $btnFab    = document.getElementById('btn-fab');
const $fabWrap   = document.getElementById('fab-wrap');
const $toast     = document.getElementById('toast');
const $filters   = document.getElementById('filters');
const $empty     = document.getElementById('empty');
const $grid      = document.getElementById('grid');

// ── State ──────────────────────────────────────────────────────────────────

let activeFilter = 'All';
let currentCart  = [];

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

let toastTimer;
function showToast(msg, type = 'success') {
  $toast.textContent = msg;
  $toast.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.add('hidden'), 3200);
}

// ── Category detection ─────────────────────────────────────────────────────

const CATEGORIES = [
  { label: 'Tops',      re: /\b(t[\s-]?shirt|tee\b|tank|jersey|polo|blouse|top\b|sweater|sweatshirt|hoodie|knitwear|pullover|crop)\b/ },
  { label: 'Bottoms',   re: /\b(pant|trouser|jean|denim|short|skirt|legging|jogger)\b/ },
  { label: 'Outerwear', re: /\b(jacket|coat|blazer|parka|puffer|trench|raincoat|windbreaker|anorak)\b/ },
  { label: 'Shoes',     re: /\b(shoe|sneaker|boot|heel|loafer|sandal|trainer|runner|slipper|mule|oxford)\b/ },
  { label: 'Bags',      re: /\b(bag|handbag|tote|backpack|purse|clutch|wallet|pouch|satchel)\b/ },
  { label: 'Travel',    re: /\b(suitcase|luggage|carry[\s-]?on|cabin bag|trolley)\b/ },
];

function getCategory(item) {
  const text = `${item.name ?? ''} ${item.url ?? ''}`.toLowerCase();
  for (const { label, re } of CATEGORIES) {
    if (re.test(text)) return label;
  }
  return null;
}

// ── Price total ────────────────────────────────────────────────────────────

function computeTotal(cart) {
  let total = 0, counted = 0, symbol = null, mixed = false;
  for (const item of cart) {
    if (!item.price) continue;
    const sym = item.price.match(/^[^\d\s,]+/)?.[0] ?? item.price.match(/[€$£₺¥]/)?.[0] ?? null;
    if (sym) { symbol === null ? (symbol = sym) : symbol !== sym && (mixed = true); }
    const n = parseFloat(item.price.replace(/[^\d.]/g, ''));
    if (!isNaN(n)) { total += n * (item.qty || 1); counted++; }
  }
  if (!counted) return null;
  if (mixed) return 'Mixed';
  return (symbol ?? '') + total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ── Card rendering ─────────────────────────────────────────────────────────

const NO_IMG_ICON = `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;

function renderCard(item) {
  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.id = item.id;

  const link = document.createElement('a');
  link.className = 'card-link';
  link.href = safeUrl(item.url);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const imgWrap = document.createElement('div');
  imgWrap.className = 'card-img-wrap';

  if (item.image || item.screenshot) {
    const img = document.createElement('img');
    img.className = 'card-img';
    img.src = item.image || item.screenshot;
    img.alt = '';
    img.addEventListener('error', () => {
      // Try screenshot backup if the URL failed
      if (item.screenshot && img.src !== item.screenshot) {
        img.src = item.screenshot;
      } else {
        const ph = document.createElement('div');
        ph.className = 'card-img-ph';
        ph.innerHTML = NO_IMG_ICON;
        img.replaceWith(ph);
      }
    });
    imgWrap.appendChild(img);
  } else {
    const ph = document.createElement('div');
    ph.className = 'card-img-ph';
    ph.innerHTML = NO_IMG_ICON;
    imgWrap.appendChild(ph);
  }

  const info = document.createElement('div');
  info.className = 'card-info';
  info.innerHTML = `
    <span class="card-site">${esc(item.site ?? '')}</span>
    <span class="card-name">${esc(item.name ?? 'Untitled')}</span>
    <div>
      ${item.price ? `<span class="card-price">${esc(item.price)}</span>` : ''}
      ${(item.qty ?? 1) > 1 ? `<span class="card-qty">×${item.qty}</span>` : ''}
    </div>
  `;

  link.append(imgWrap, info);

  const removeBtn = document.createElement('button');
  removeBtn.className = 'card-remove';
  removeBtn.textContent = '×';
  removeBtn.title = 'Remove';
  removeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    chrome.runtime.sendMessage({ type: 'REMOVE_ITEM', id: item.id }, () => loadCart());
  });

  card.append(link, removeBtn);
  return card;
}

// ── Load & render ──────────────────────────────────────────────────────────

const FIXED_CHIPS = ['All', 'Tops', 'Bottoms', 'Outerwear', 'Shoes', 'Bags'];

function buildFilters() {
  $filters.innerHTML = '';
  FIXED_CHIPS.forEach(label => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (label === activeFilter ? ' active' : '');
    btn.textContent = label;
    btn.addEventListener('click', () => {
      // Tapping the active non-All chip deselects → back to All
      activeFilter = (label !== 'All' && label === activeFilter) ? 'All' : label;
      $filters.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      const activeBtn = [...$filters.querySelectorAll('.chip')].find(c => c.textContent === activeFilter);
      if (activeBtn) activeBtn.classList.add('active');
      renderGrid(currentCart);
    });
    $filters.appendChild(btn);
  });
  $filters.classList.remove('hidden');
}

function renderGrid(cart) {
  $grid.innerHTML = '';
  const filtered = activeFilter === 'All'
    ? cart
    : cart.filter(item => getCategory(item) === activeFilter);
  for (const item of filtered) {
    $grid.appendChild(renderCard(item));
  }
}

function loadCart() {
  chrome.runtime.sendMessage({ type: 'GET_CART' }, ({ cart }) => {
    currentCart = cart;
    const count = cart.reduce((s, i) => s + (i.qty || 1), 0);

    $subtitle.textContent = `${count} item${count !== 1 ? 's' : ''}`;

    const total = computeTotal(cart);
    if (total) {
      $totalPill.textContent = total;
      $totalPill.classList.remove('hidden');
    } else {
      $totalPill.classList.add('hidden');
    }

    buildFilters(); // always rebuild chips (fixed list, always visible)

    if (!cart.length) {
      $empty.classList.remove('hidden');
      $grid.innerHTML = '';
      $fabWrap.classList.add('hidden');
      return;
    }

    $empty.classList.add('hidden');
    $fabWrap.classList.remove('hidden');
    renderGrid(cart);
  });
}

// ── Add current page ───────────────────────────────────────────────────────

function addCurrentPage(feedbackEl) {
  if (feedbackEl) { feedbackEl.textContent = 'Detecting…'; feedbackEl.disabled = true; }

  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab) {
      if (feedbackEl) { feedbackEl.textContent = originalText(feedbackEl); feedbackEl.disabled = false; }
      showToast('Could not access the current tab', 'error');
      return;
    }

    chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_PRODUCT' }, (response) => {
      if (feedbackEl) { feedbackEl.textContent = originalText(feedbackEl); feedbackEl.disabled = false; }

      if (chrome.runtime.lastError || !response?.product?.name) {
        showToast('No product detected — try a specific product listing page', 'error');
        return;
      }

      const product = response.product;

      function save(item) {
        chrome.runtime.sendMessage({ type: 'ADD_ITEM', item }, () => {
          loadCart();
          showToast(`Added: ${item.name.slice(0, 48)}`, 'success');
        });
      }

      if (!product.image && product.imageRect) {
        chrome.runtime.sendMessage(
          { type: 'CAPTURE_IMAGE', rect: product.imageRect, windowId: tab.windowId },
          (r) => { if (r?.dataUrl) product.image = r.dataUrl; save(product); }
        );
      } else {
        save(product);
      }
    });
  });
}

function originalText(el) {
  const map = {
    'btn-add': '+ Add current page',
    'btn-add-empty': '+ Add This Page',
    'btn-fab': '+',
  };
  return map[el.id] ?? el.textContent;
}

// ── Menu toggle ────────────────────────────────────────────────────────────

$btnMenu.addEventListener('click', (e) => {
  e.stopPropagation();
  $menuPanel.classList.toggle('hidden');
});

document.addEventListener('click', () => $menuPanel.classList.add('hidden'));
$menuPanel.addEventListener('click', (e) => e.stopPropagation());

// ── Button wiring ──────────────────────────────────────────────────────────

$btnAdd.addEventListener('click', () => {
  $menuPanel.classList.add('hidden');
  addCurrentPage($btnAdd);
});

$btnClear.addEventListener('click', () => {
  $menuPanel.classList.add('hidden');
  chrome.runtime.sendMessage({ type: 'CLEAR_CART' }, () => loadCart());
});

$btnAddEmpty.addEventListener('click', () => addCurrentPage($btnAddEmpty));
$btnFab.addEventListener('click', () => addCurrentPage($btnFab));

// ── Init ───────────────────────────────────────────────────────────────────

loadCart();
