/* ============================================================
   sooq — لوحة التحكم
   ============================================================ */

(function () {
  const TOKEN_KEY = 'sooq_admin_token';
  let token = localStorage.getItem(TOKEN_KEY) || '';
  let products = [];
  let orders = [];
  let editingId = null;

  const $ = (id) => document.getElementById(id);

  async function api(path, opts) {
    opts = opts || {};
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers: Object.assign(
        { 'Content-Type': 'application/json' },
        token ? { Authorization: 'Bearer ' + token } : {},
        opts.headers || {}
      ),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (res.status === 401) {
      logout(true);
      throw new Error('محتاج تسجيل دخول تاني');
    }
    if (!res.ok) throw new Error(data.error || 'حصل خطأ');
    return data;
  }

  function showLogin() {
    $('loginView').classList.remove('hidden');
    $('panelView').classList.add('hidden');
    $('logoutBtn').classList.add('hidden');
  }

  function showPanel() {
    $('loginView').classList.add('hidden');
    $('panelView').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
  }

  function logout(silent) {
    token = '';
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
    if (!silent) App.toast('تم تسجيل الخروج');
  }

  /* ---------------- الدخول ---------------- */

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('pw').value;
    if (!pw) return App.toast('اكتب كلمة السر', true);
    try {
      const data = await api('/api/admin/login', { method: 'POST', body: { password: pw } });
      token = data.token;
      localStorage.setItem(TOKEN_KEY, token);
      $('pw').value = '';
      await boot();
      App.toast('أهلاً بيك');
    } catch (err) {
      App.toast(err.message, true);
    }
  });

  $('logoutBtn').addEventListener('click', () => logout());

  /* ---------------- التبويبات ---------------- */

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      ['orders', 'products', 'settings'].forEach((name) => {
        $('tab-' + name).classList.toggle('hidden', name !== tab.dataset.tab);
      });
      if (tab.dataset.tab === 'settings') loadSettingsForm();
    });
  });

  /* ---------------- الأوردرات ---------------- */

  const STATUS_LABEL = { new: 'جديد', confirmed: 'تم التأكيد', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغي' };

  async function loadOrders() {
    const [data, stats] = await Promise.all([api('/api/admin/orders'), api('/api/admin/stats')]);
    orders = data.orders;
    $('stats').innerHTML = `
      <div class="stat"><div class="k">إجمالي الأوردرات</div><div class="v">${stats.orders}</div></div>
      <div class="stat"><div class="k">أوردرات جديدة</div><div class="v">${stats.newOrders}</div></div>
      <div class="stat"><div class="k">إجمالي المبيعات</div><div class="v">${App.money(stats.revenue)}</div></div>
      <div class="stat"><div class="k">عدد المنتجات</div><div class="v">${stats.products}</div></div>
      <div class="stat"><div class="k">مخزون قرب يخلص</div><div class="v">${stats.lowStock}</div></div>`;
    renderOrders();
  }

  function renderOrders() {
    const q = $('orderSearch').value.trim().toLowerCase();
    const st = $('statusFilter').value;
    const list = orders.filter((o) => {
      const okSt = !st || o.status === st;
      const okQ = !q || o.number.toLowerCase().includes(q) || String(o.customer.phone).includes(q) || o.customer.name.toLowerCase().includes(q);
      return okSt && okQ;
    });

    $('ordersEmpty').hidden = list.length > 0;
    $('ordersBody').innerHTML = list.map((o) => {
      const date = new Date(o.createdAt);
      const dateStr = date.toLocaleString('ar-EG-u-nu-latn', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
      });
      return `<tr>
        <td style="direction:ltr;text-align:right;font-weight:600;white-space:nowrap">${App.esc(o.number)}</td>
        <td class="small muted" style="white-space:nowrap">${dateStr}</td>
        <td>${App.esc(o.customer.name)}</td>
        <td style="direction:ltr;text-align:right">${App.esc(o.customer.phone)}</td>
        <td style="font-weight:600;white-space:nowrap">${App.money(o.total)}</td>
        <td class="small">${App.paymentLabel(o.payment)}</td>
        <td>
          <select class="select" data-status="${App.esc(o.number)}" style="height:36px;font-size:13px;padding:0 8px;min-width:120px">
            ${Object.keys(STATUS_LABEL).map((k) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${STATUS_LABEL[k]}</option>`).join('')}
          </select>
        </td>
        <td><button class="btn btn-ghost btn-sm" type="button" data-order="${App.esc(o.number)}">تفاصيل</button></td>
      </tr>`;
    }).join('');

    $('ordersBody').querySelectorAll('[data-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await api('/api/admin/orders/' + encodeURIComponent(sel.getAttribute('data-status')), {
            method: 'PATCH', body: { status: sel.value },
          });
          App.toast('الحالة اتغيرت');
          await loadOrders();
        } catch (err) { App.toast(err.message, true); }
      });
    });

    $('ordersBody').querySelectorAll('[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => openOrder(btn.getAttribute('data-order')));
    });
  }

  function openOrder(number) {
    const o = orders.find((x) => x.number === number);
    if (!o) return;
    const waText = encodeURIComponent('أهلاً ' + o.customer.name + '، بخصوص أوردر ' + o.number + ' من المتجر.');
    $('orderDetail').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <div>
          <div style="direction:ltr;font-weight:700;font-size:16px">${App.esc(o.number)}</div>
          <div class="small muted">${new Date(o.createdAt).toLocaleString('ar-EG-u-nu-latn')}</div>
        </div>
        <span class="status-pill status-${App.esc(o.status)}">${STATUS_LABEL[o.status] || o.status}</span>
      </div>

      <div class="order-lines" style="border-top:1px solid var(--line);margin-top:0">
        ${o.items.map((it) => `<div class="order-line"><span class="t">${App.esc(it.title)} × ${it.qty}</span><span class="v">${App.money(it.price * it.qty)}</span></div>`).join('')}
        <div class="order-line"><span class="t">الشحن</span><span class="v">${o.shipping === 0 ? 'مجاني' : App.money(o.shipping)}</span></div>
        <div class="order-line" style="border-bottom:0"><span class="t" style="font-weight:700;color:var(--ink)">الإجمالي</span><span class="v" style="font-size:16px">${App.money(o.total)}</span></div>
      </div>

      <div class="panel mt-16" style="border-radius:12px;padding:14px">
        <div class="sum-row"><span>الاسم</span><span class="val">${App.esc(o.customer.name)}</span></div>
        <div class="sum-row"><span>الموبايل</span><span class="val" style="direction:ltr">${App.esc(o.customer.phone)}</span></div>
        <div class="sum-row"><span>المحافظة</span><span class="val">${App.esc(o.customer.governorate || '—')}</span></div>
        <div class="sum-row"><span>العنوان</span><span class="val" style="max-width:62%;text-align:left">${App.esc(o.customer.address || '—')}</span></div>
        <div class="sum-row"><span>الدفع</span><span class="val">${App.paymentLabel(o.payment)}</span></div>
        ${o.customer.notes ? `<div class="sum-row"><span>ملاحظات</span><span class="val" style="max-width:62%;text-align:left">${App.esc(o.customer.notes)}</span></div>` : ''}
      </div>

      <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
        <a class="btn btn-ghost btn-sm" target="_blank" href="https://wa.me/${String(o.customer.phone).replace(/\D/g, '').replace(/^0/, '20')}?text=${waText}">واتساب العميل</a>
        <a class="btn btn-ghost btn-sm" href="tel:${App.esc(o.customer.phone)}">اتصال</a>
      </div>`;
    $('orderModal').hidden = false;
  }

  $('statusFilter').addEventListener('change', renderOrders);
  $('orderSearch').addEventListener('input', renderOrders);

  /* ---------------- المنتجات ---------------- */

  async function loadProducts() {
    const data = await api('/api/admin/products');
    products = data.products;
    const cats = [...new Set(products.map((p) => p.category).filter(Boolean))];
    $('catList').innerHTML = cats.map((c) => `<option value="${App.esc(c)}"></option>`).join('');

    $('productsBody').innerHTML = products.map((p) => `
      <tr>
        <td>
          <div class="prod-cell">
            <img src="${App.esc(p.image || '/img/placeholder.svg')}" alt="">
            <span>${App.esc(p.title)}</span>
          </div>
        </td>
        <td class="small muted">${App.esc(p.category || '—')}</td>
        <td style="font-weight:600;white-space:nowrap">${App.money(p.price)}</td>
        <td>${p.stock > 3 ? p.stock : `<span style="color:var(--warn);font-weight:600">${p.stock}</span>`}</td>
        <td>${p.active ? '<span class="status-pill status-delivered">ظاهر</span>' : '<span class="status-pill">مخفي</span>'}</td>
        <td style="white-space:nowrap">
          <button class="btn btn-ghost btn-sm" type="button" data-edit="${App.esc(p.id)}">تعديل</button>
          <button class="btn btn-ghost btn-sm" type="button" data-del="${App.esc(p.id)}" style="color:var(--danger)">مسح</button>
        </td>
      </tr>`).join('');

    $('productsBody').querySelectorAll('[data-edit]').forEach((b) => {
      b.addEventListener('click', () => openProduct(b.getAttribute('data-edit')));
    });
    $('productsBody').querySelectorAll('[data-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const p = products.find((x) => x.id === b.getAttribute('data-del'));
        if (!p) return;
        if (!confirm('تمسح "' + p.title + '" نهائي؟')) return;
        try {
          await api('/api/admin/products/' + encodeURIComponent(p.id), { method: 'DELETE' });
          App.toast('المنتج اتمسح');
          await loadProducts();
        } catch (err) { App.toast(err.message, true); }
      });
    });
  }

  function openProduct(id) {
    editingId = id || null;
    const p = id ? products.find((x) => x.id === id) : null;
    $('productModalTitle').textContent = p ? 'تعديل المنتج' : 'منتج جديد';
    $('pTitle').value = p ? p.title : '';
    $('pCategory').value = p ? p.category : '';
    $('pPrice').value = p ? p.price : '';
    $('pOldPrice').value = p && p.oldPrice ? p.oldPrice : '';
    $('pStock').value = p ? p.stock : 0;
    $('pDesc').value = p ? p.description : '';
    $('pImage').value = p ? p.image : '';
    $('pActive').checked = p ? p.active !== false : true;
    $('pPreview').src = (p && p.image) ? p.image : '/img/placeholder.svg';
    $('pFile').value = '';
    $('productModal').hidden = false;
  }

  $('addProductBtn').addEventListener('click', () => openProduct(null));

  $('pImage').addEventListener('input', (e) => {
    $('pPreview').src = e.target.value || '/img/placeholder.svg';
  });

  function shrinkImage(file, maxSize, quality) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('مش قادر أقرا الصورة')); };
      img.src = url;
    });
  }

  $('pFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    $('pFileName').textContent = file.name;
    try {
      App.toast('جاري رفع الصورة…');
      const dataUrl = await shrinkImage(file, 1200, 0.86);
      const res = await api('/api/admin/uploads', { method: 'POST', body: { dataUrl } });
      $('pImage').value = res.url;
      $('pPreview').src = res.url;
      App.toast('الصورة اترفعت');
    } catch (err) {
      App.toast(err.message, true);
    }
  });

  $('productForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      title: $('pTitle').value.trim(),
      category: $('pCategory').value.trim(),
      price: Number($('pPrice').value),
      oldPrice: Number($('pOldPrice').value) || 0,
      stock: Number($('pStock').value) || 0,
      description: $('pDesc').value.trim(),
      image: $('pImage').value.trim(),
      active: $('pActive').checked,
    };
    if (payload.title.length < 2) return App.toast('اكتب اسم المنتج', true);
    if (!(payload.price >= 0) || $('pPrice').value === '') return App.toast('اكتب السعر', true);

    const btn = $('saveProductBtn');
    btn.disabled = true;
    try {
      if (editingId) {
        await api('/api/admin/products/' + encodeURIComponent(editingId), { method: 'PUT', body: payload });
      } else {
        await api('/api/admin/products', { method: 'POST', body: payload });
      }
      $('productModal').hidden = true;
      App.toast('تم الحفظ');
      await loadProducts();
    } catch (err) {
      App.toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------------- الإعدادات ---------------- */

  async function loadSettingsForm() {
    const s = await api('/api/settings');
    $('sName').value = s.siteName || '';
    $('sTagline').value = s.tagline || '';
    $('sCurrency').value = s.currency || 'ج.م';
    $('sShip').value = s.shippingFee || 0;
    $('sFree').value = s.freeShippingOver || 0;
    $('sWhats').value = s.whatsapp || '';
    $('sInsta').value = s.instapayNumber || '';
    $('sVodafone').value = s.vodafoneNumber || '';
    $('sCod').value = s.codNote || '';
    const p = s.payment || {};
    $('pCod').checked = p.cod !== false;
    $('pInsta').checked = !!p.instapay;
    $('pVodafone').checked = !!p.vodafone;
  }

  $('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/settings', {
        method: 'PUT',
        body: {
          siteName: $('sName').value,
          tagline: $('sTagline').value,
          currency: $('sCurrency').value,
          shippingFee: Number($('sShip').value) || 0,
          freeShippingOver: Number($('sFree').value) || 0,
          whatsapp: $('sWhats').value,
          instapayNumber: $('sInsta').value,
          vodafoneNumber: $('sVodafone').value,
          codNote: $('sCod').value,
          payment: { cod: $('pCod').checked, instapay: $('pInsta').checked, vodafone: $('pVodafone').checked },
        },
      });
      App.toast('الإعدادات اتحفظت');
      await App.loadSettings();
      await loadSettingsForm();
    } catch (err) { App.toast(err.message, true); }
  });

  $('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/password', {
        method: 'POST',
        body: { current: $('pwCur').value, next: $('pwNew').value },
      });
      $('pwCur').value = '';
      $('pwNew').value = '';
      App.toast('كلمة السر اتغيرت، سجّل دخول تاني');
      logout(true);
    } catch (err) { App.toast(err.message, true); }
  });

  /* ---------------- إغلاق المودالات ---------------- */

  document.querySelectorAll('[data-close]').forEach((b) => {
    b.addEventListener('click', () => { $('productModal').hidden = true; $('orderModal').hidden = true; });
  });

  document.querySelectorAll('.modal').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; });
  });

  /* ---------------- التشغيل ---------------- */

  async function boot() {
    await App.loadSettings();
    if (!token) return showLogin();
    try {
      await loadOrders();
      await loadProducts();
      showPanel();
    } catch (err) {
      showLogin();
    }
  }

  boot();
})();
