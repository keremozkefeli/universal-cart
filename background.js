chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  switch (msg.type) {
    case 'ADD_ITEM':
      addItem(msg.item).then(() => reply({ ok: true }));
      return true;
    case 'REMOVE_ITEM':
      removeItem(msg.id).then(() => reply({ ok: true }));
      return true;
    case 'GET_CART':
      getCart().then(cart => reply({ cart }));
      return true;
    case 'CLEAR_CART':
      chrome.storage.local.set({ cart: [] }).then(() => reply({ ok: true }));
      return true;
    case 'CAPTURE_IMAGE':
      captureAndCrop(msg.rect, msg.windowId)
        .then(dataUrl => reply({ dataUrl }))
        .catch(() => reply({ dataUrl: null }));
      return true;
  }
});

async function getCart() {
  const { cart } = await chrome.storage.local.get({ cart: [] });
  return cart;
}

async function addItem(item) {
  const cart = await getCart();
  const existing = cart.find(i => i.url === item.url);
  if (existing) {
    existing.qty = (existing.qty || 1) + 1;
  } else {
    cart.unshift({ ...item, id: Date.now() + Math.random(), qty: 1 });
  }
  await chrome.storage.local.set({ cart });
}

async function removeItem(id) {
  const { cart } = await chrome.storage.local.get({ cart: [] });
  await chrome.storage.local.set({ cart: cart.filter(i => i.id !== id) });
}

async function captureAndCrop(rect, windowId) {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId ?? null, { format: 'jpeg', quality: 88 });
  if (!rect) return dataUrl;
  const resp = await fetch(dataUrl);
  const blob = await resp.blob();
  const bitmap = await createImageBitmap(blob);
  const { x, y, width, height, dpr = 1 } = rect;
  // Cap output at 320px on longest side to keep storage footprint small (~8–20 KB each)
  const MAX = 320;
  const scale = Math.min(1, MAX / Math.max(width, height));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));
  const canvas = new OffscreenCanvas(outW, outH);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, x * dpr, y * dpr, width * dpr, height * dpr, 0, 0, outW, outH);
  const outBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.78 });
  return blobToDataUrl(outBlob);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
