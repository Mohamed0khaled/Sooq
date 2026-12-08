/* ============================================================
   sooq — كود مشترك لكل الصفحات
   ============================================================ */

const API = {
  async req(path, opts) {
    opts = opts || {};
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) throw new Error(data.error || 'حصل خطأ، جرب تاني');
    return data;
  },
  get(p) { return this.req(p); },
  post(p, b) { return this.req(p, { method: 'POST', body: b }); },
  put(p, b) { return this.req(p, { method: 'PUT', body: b }); },
  patch(p, b) { return this.req(p, { method: 'PATCH', body: b }); },
  del(p) { return this.req(p, { method: 'DELETE' }); },
};

const CART_KEY = 'sooq_cart';
const SETTINGS_KEY = 'sooq_settings';

const App = {
  settings: null,

  /* ---------- إعدادات المتجر ---------- */

  async loadSettings() {
    try {
      const cached = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (cached) this.settings = cached;
    } catch (e) { /* ignore */ }
    try {
      const data = await API.get('/api/settings');
      this.settings = data;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
    } catch (e) {
      if (!this.settings) this.settings = { siteName: 'sooq', currency: 'ج.م', shippingFee: 0, freeShippingOver: 0, payment: {} };
    }
    this.applyBrand();
    return this.settings;
  },

  applyBrand() {
    const s = this.settings || {};
    document.querySelectorAll('[data-site-name]').forEach((el) => {
      el.textContent = s.siteName || 'sooq';
    });
    document.querySelectorAll('[data-tagline]').forEach((el) => {
      el.textContent = s.tagline || '';
    });
    document.title = (document.title || '').replace(/^sooq/, s.siteName || 'sooq');
  },

  /* ---------- السلة ---------- */

  cart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); }
    catch (e) { return []; }
  },

  saveCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    this.renderCartCount();
  },

  addToCart(id, qty) {
    qty = Math.max(1, parseInt(qty, 10) || 1);
    const items = this.cart();
    const found = items.find((i) => i.id === id);
    if (found) found.qty = Math.min(99, found.qty + qty);
    else items.push({ id, qty });
    this.saveCart(items);
    this.toast('تمت الإضافة للسلة');
  },

  setQty(id, qty) {
    qty = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    const items = this.cart();
    const found = items.find((i) => i.id === id);
    if (found) found.qty = qty;
    this.saveCart(items);
  },

  removeFromCart(id) {
    this.saveCart(this.cart().filter((i) => i.id !== id));
  },

  clearCart() { this.saveCart([]); },

  cartCount() { return this.cart().reduce((n, i) => n + i.qty, 0); },

  renderCartCount() {
    const n = this.cartCount();
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = n;
      el.hidden = n === 0;
    });
  },

  /* ---------- أدوات عرض ---------- */

  money(n) {
    const cur = (this.settings && this.settings.currency) || 'ج.م';
    const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n) || 0);
    return num + ' ' + cur;
  },

  esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  productCard(p) {
    const hasOld = p.oldPrice && p.oldPrice > p.price;
    const off = hasOld ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const out = p.stock <= 0;
    return `
      <article class="card">
        <a class="card-media" href="/product.html?id=${encodeURIComponent(p.id)}">
          <img class="card-img" src="${App.esc(p.image || '/img/placeholder.svg')}" alt="${App.esc(p.title)}" loading="lazy">
          ${hasOld ? `<span class="badge-sale">-${off}%</span>` : ''}
          ${out ? '<span class="badge-out">خلص</span>' : ''}
        </a>
        <div class="card-body">
          ${p.category ? `<span class="card-cat">${App.esc(p.category)}</span>` : ''}
          <h3 class="card-title"><a href="/product.html?id=${encodeURIComponent(p.id)}">${App.esc(p.title)}</a></h3>
          <div class="card-foot">
            <div class="price-row">
              <span class="price">${App.money(p.price)}</span>
              ${hasOld ? `<span class="old-price">${App.money(p.oldPrice)}</span>` : ''}
            </div>
            <button class="icon-btn" type="button" data-add="${App.esc(p.id)}" ${out ? 'disabled' : ''} aria-label="أضف للسلة">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="9" cy="20" r="1.6"></circle><circle cx="18" cy="20" r="1.6"></circle>
                <path d="M2.5 3h2.2l2.4 11.2h11.1l2.1-8H6.2"></path>
              </svg>
            </button>
          </div>
        </div>
      </article>`;
  },

  bindAddButtons(root) {
    (root || document).querySelectorAll('[data-add]').forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        this.addToCart(btn.getAttribute('data-add'), 1);
      });
    });
  },

  toast(msg, isError) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'toast show' + (isError ? ' err' : '');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
  },

  statusLabel(s) {
    return {
      new: 'جديد',
      confirmed: 'تم التأكيد',
      shipped: 'تم الشحن',
      delivered: 'تم التسليم',
      cancelled: 'ملغي',
    }[s] || s;
  },

  paymentLabel(p) {
    return { cod: 'الدفع عند الاستلام', instapay: 'انستاباي', vodafone: 'فودافون كاش' }[p] || p;
  },

  init() {
    this.renderCartCount();
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href="/cart.html"]');
      if (a) return; /* عادي */
    });
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
