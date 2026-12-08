'use strict';

/**
 * متجر بسيط - سيرفر كامل بدون أي مكتبات خارجية.
 * يشغّل الموقع + API + حفظ البيانات في ملف JSON.
 * التشغيل:  node server.js   (أو npm start)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 3000);
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/*  كلمات السر                                                        */
/* ------------------------------------------------------------------ */

const INITIAL_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const MIN_ADMIN_PASSWORD_LENGTH = 12;

function requireStrongPassword(password) {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters long');
  }
  return password;
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return 'scrypt$' + salt + '$' + hash;
}

function verifyPassword(pw, stored) {
  try {
    const parts = String(stored).split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const calc = crypto.scryptSync(String(pw), parts[1], 64);
    const known = Buffer.from(parts[2], 'hex');
    return known.length === calc.length && crypto.timingSafeEqual(known, calc);
  } catch (e) {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/*  البيانات الافتراضية                                               */
/* ------------------------------------------------------------------ */

function seedDb() {
  const initialPassword = requireStrongPassword(INITIAL_ADMIN_PASSWORD);
  return {
    catalogVersion: 1,
    settings: {
      siteName: 'sooq',
      tagline: 'منتجات مختارة وتوصيل لباب بيتك.',
      currency: 'ج.م',
      shippingFee: 50,
      freeShippingOver: 1500,
      whatsapp: '201227277205',
      payment: { cod: true, instapay: true, vodafone: true },
      instapayNumber: 'sooq@instapay',
      vodafoneNumber: '010 0000 0000',
      codNote: 'الدفع كاش للمندوب وقت التسليم.',
      adminPasswordHash: hashPassword(initialPassword),
    },
    products: [],
    orders: [],
  };
}

function loadDb() {
  if (!fs.existsSync(DB_FILE)) {
    const db = seedDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return db;
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  db.settings = db.settings || {};
  db.products = db.products || [];
  db.orders = db.orders || [];
  if (db.settings.adminPasswordHash && verifyPassword('admin1234', db.settings.adminPasswordHash)) {
    const initialPassword = requireStrongPassword(INITIAL_ADMIN_PASSWORD);
    db.settings.adminPasswordHash = hashPassword(initialPassword);
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  }
  if (db.catalogVersion !== 1) {
    db.catalogVersion = 1;
    db.products = [];
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  }
  return db;
}

let db = loadDb();

/* كتابة متسلسلة وآمنة للملف */
let writeChain = Promise.resolve();
function persist() {
  const snapshot = JSON.stringify(db, null, 2);
  writeChain = writeChain.then(
    () =>
      new Promise((resolve, reject) => {
        const tmp = DB_FILE + '.tmp';
        fs.writeFile(tmp, snapshot, (err) => {
          if (err) return reject(err);
          fs.rename(tmp, DB_FILE, (e2) => (e2 ? reject(e2) : resolve()));
        });
      })
  );
  return writeChain;
}

/* ------------------------------------------------------------------ */
/*  أدوات                                                             */
/* ------------------------------------------------------------------ */

function httpError(status, message, headers) {
  const e = new Error(message);
  e.status = status;
  e.headers = headers || {};
  return e;
}

function sendJson(res, status, data, headers) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...(headers || {}),
  });
  res.end(body);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function serveFile(res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - الصفحة غير موجودة');
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=86400';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': cache,
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.startsWith('/uploads/')) {
    const safe = path.normalize(path.join(UPLOAD_DIR, rel.slice('/uploads/'.length)));
    if (!safe.startsWith(UPLOAD_DIR)) return serveFile(res, path.join(PUBLIC_DIR, '404.html'));
    return serveFile(res, safe);
  }
  const safe = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!safe.startsWith(PUBLIC_DIR)) return serveFile(res, path.join(PUBLIC_DIR, '404.html'));
  return serveFile(res, safe);
}

function readBody(req, limit) {
  limit = limit || 9 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(httpError(413, 'الملف أكبر من المسموح'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(httpError(400, 'بيانات غير صالحة'));
      }
    });
    req.on('error', reject);
  });
}

/* ------------------------------------------------------------------ */
/*  الجلسات (لوحة التحكم)                                             */
/* ------------------------------------------------------------------ */

const sessions = new Map();
const SESSION_TTL = 2 * 60 * 60 * 1000;
const loginAttempts = new Map();
const LOGIN_ATTEMPT_LIMIT = 5;
const LOGIN_ATTEMPT_WINDOW = 15 * 60 * 1000;

function clientAddress(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (TRUST_PROXY && typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkLoginAttempts(address) {
  const now = Date.now();
  for (const [key, record] of loginAttempts) {
    if (record.resetAt <= now) loginAttempts.delete(key);
  }
  const record = loginAttempts.get(address);
  if (record && record.attempts >= LOGIN_ATTEMPT_LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
    throw httpError(429, 'محاولات دخول كثيرة. حاول بعد 15 دقيقة.', { 'Retry-After': retryAfter });
  }
}

function recordFailedLogin(address) {
  const now = Date.now();
  const record = loginAttempts.get(address);
  if (record && record.resetAt > now) {
    record.attempts++;
  } else {
    loginAttempts.set(address, { attempts: 1, resetAt: now + LOGIN_ATTEMPT_WINDOW });
  }
  if (loginAttempts.size > 10000) {
    loginAttempts.delete(loginAttempts.keys().next().value);
  }
}

function createSession() {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { expires: Date.now() + SESSION_TTL });
  return token;
}

function requireAdmin(req) {
  const header = req.headers.authorization || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const s = sessions.get(token);
  if (!s || s.expires < Date.now()) {
    sessions.delete(token);
    throw httpError(401, 'محتاج تسجيل دخول تاني');
  }
  s.expires = Date.now() + SESSION_TTL;
  return token;
}

/* ------------------------------------------------------------------ */
/*  منطق المتجر                                                       */
/* ------------------------------------------------------------------ */

function publicSettings() {
  const s = db.settings;
  return {
    siteName: s.siteName,
    tagline: s.tagline,
    currency: s.currency,
    shippingFee: Number(s.shippingFee) || 0,
    freeShippingOver: Number(s.freeShippingOver) || 0,
    whatsapp: s.whatsapp || '',
    payment: s.payment || { cod: true, instapay: false, vodafone: false },
    instapayNumber: s.instapayNumber || '',
    vodafoneNumber: s.vodafoneNumber || '',
    codNote: s.codNote || '',
  };
}

function publicProduct(p) {
  return {
    id: p.id,
    title: p.title,
    price: Number(p.price),
    oldPrice: Number(p.oldPrice) || 0,
    image: p.image || '',
    description: p.description || '',
    stock: Number(p.stock) || 0,
    active: p.active !== false,
  };
}

function normalizePhone(v) {
  return String(v || '').replace(/\D/g, '');
}

function samePhone(a, b) {
  const x = normalizePhone(a);
  const y = normalizePhone(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return x.slice(-9) === y.slice(-9);
}

function nextOrderNumber() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');
  for (let i = 0; i < 50; i++) {
    const n = 'ORD-' + ymd + '-' + String(crypto.randomInt(1000, 9999));
    if (!db.orders.some((o) => o.number === n)) return n;
  }
  return 'ORD-' + ymd + '-' + Date.now().toString().slice(-6);
}

function computeTotals(items) {
  const s = db.settings;
  const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
  const freeOver = Number(s.freeShippingOver) || 0;
  const fee = Number(s.shippingFee) || 0;
  const shipping = freeOver > 0 && subtotal >= freeOver ? 0 : fee;
  return { subtotal, shipping, total: subtotal + shipping };
}

const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

function createOrder(body) {
  const customer = body.customer || {};
  const name = String(customer.name || '').trim();
  const phone = String(customer.phone || '').trim();
  const address = String(customer.address || '').trim();
  const governorate = String(customer.governorate || '').trim();
  const notes = String(customer.notes || '').trim().slice(0, 600);
  const payment = String(body.payment || 'cod');

  if (name.length < 3) throw httpError(400, 'اكتب الاسم بالكامل');
  if (normalizePhone(phone).length < 10) throw httpError(400, 'رقم الموبايل مش صحيح');
  if (!governorate) throw httpError(400, 'اختار المحافظة');
  if (address.length < 8) throw httpError(400, 'اكتب العنوان بالتفصيل');
  if (!db.settings.payment || db.settings.payment[payment] === false) {
    throw httpError(400, 'طريقة الدفع غير متاحة');
  }
  if (!Array.isArray(body.items) || !body.items.length) throw httpError(400, 'السلة فاضية');

  const items = [];
  for (const raw of body.items) {
    const product = db.products.find((p) => p.id === raw.id);
    if (!product || product.active === false) {
      throw httpError(400, 'فيه منتج في السلة مش متاح خلاص');
    }
    const qty = Math.max(1, Math.min(99, parseInt(raw.qty, 10) || 1));
    if (Number(product.stock) < qty) {
      throw httpError(409, 'الكمية المطلوبة من "' + product.title + '" مش متوفرة');
    }
    items.push({
      id: product.id,
      title: product.title,
      price: Number(product.price),
      qty,
      image: product.image || '',
    });
  }

  for (const it of items) {
    const product = db.products.find((p) => p.id === it.id);
    product.stock = Number(product.stock) - it.qty;
  }

  const totals = computeTotals(items);
  const order = {
    number: nextOrderNumber(),
    createdAt: new Date().toISOString(),
    status: 'new',
    items,
    customer: { name, phone, governorate, address, notes },
    payment,
    subtotal: totals.subtotal,
    shipping: totals.shipping,
    total: totals.total,
  };
  db.orders.unshift(order);
  return order;
}

/* ------------------------------------------------------------------ */
/*  الراوتر                                                           */
/* ------------------------------------------------------------------ */

const routes = [];

function route(method, pattern, handler, opts) {
  routes.push({ method, pattern, handler, admin: !!(opts && opts.admin) });
}

function matchPath(pattern, pathname) {
  const p = pattern.split('/').filter(Boolean);
  const u = pathname.split('/').filter(Boolean);
  if (p.length !== u.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].charAt(0) === ':') params[p[i].slice(1)] = decodeURIComponent(u[i]);
    else if (p[i] !== u[i]) return null;
  }
  return params;
}

/* --- عام --- */

route('GET', '/api/health', () => ({ ok: true, time: new Date().toISOString() }));

route('GET', '/api/settings', () => publicSettings());

route('GET', '/api/products', () => ({
  products: db.products.filter((p) => p.active !== false).map(publicProduct),
}));

route('GET', '/api/products/:id', (ctx) => {
  const p = db.products.find((x) => x.id === ctx.params.id);
  if (!p || p.active === false) throw httpError(404, 'المنتج مش موجود');
  return { product: publicProduct(p) };
});

route('POST', '/api/orders', async (ctx) => {
  const order = createOrder(ctx.body);
  await persist();
  return {
    order: {
      number: order.number,
      createdAt: order.createdAt,
      status: order.status,
      items: order.items,
      customer: { name: order.customer.name, phone: order.customer.phone },
      payment: order.payment,
      subtotal: order.subtotal,
      shipping: order.shipping,
      total: order.total,
    },
    settings: publicSettings(),
  };
});

route('GET', '/api/orders/:number', (ctx) => {
  const order = db.orders.find((o) => o.number === ctx.params.number);
  const phone = ctx.query.get('phone');
  if (!order || !samePhone(order.customer.phone, phone)) {
    throw httpError(404, 'مفيش أوردر بالرقم ده');
  }
  return { order };
});

/* --- لوحة التحكم --- */

route('POST', '/api/admin/login', (ctx) => {
  const address = clientAddress(ctx.req);
  const pw = String((ctx.body && ctx.body.password) || '');
  if (!verifyPassword(pw, db.settings.adminPasswordHash)) {
    recordFailedLogin(address);
    throw httpError(401, 'كلمة السر غلط');
  }
  loginAttempts.delete(address);
  return { token: createSession() };
}, { admin: false });

route('POST', '/api/admin/password', async (ctx) => {
  const current = String((ctx.body && ctx.body.current) || '');
  const next = String((ctx.body && ctx.body.next) || '');
  if (!verifyPassword(current, db.settings.adminPasswordHash)) {
    throw httpError(401, 'كلمة السر الحالية غلط');
  }
  if (next.length < MIN_ADMIN_PASSWORD_LENGTH) throw httpError(400, 'كلمة السر الجديدة 12 حرف على الأقل');
  db.settings.adminPasswordHash = hashPassword(next);
  sessions.clear();
  await persist();
  return { ok: true };
}, { admin: true });

route('GET', '/api/admin/products', () => ({
  products: db.products.map(publicProduct),
}), { admin: true });

route('POST', '/api/admin/products', async (ctx) => {
  const p = sanitizeProduct(ctx.body);
  const product = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    active: true,
    ...p,
  };
  db.products.unshift(product);
  await persist();
  return { product: publicProduct(product) };
}, { admin: true });

route('PUT', '/api/admin/products/:id', async (ctx) => {
  const product = db.products.find((p) => p.id === ctx.params.id);
  if (!product) throw httpError(404, 'المنتج مش موجود');
  Object.assign(product, sanitizeProduct(ctx.body));
  await persist();
  return { product: publicProduct(product) };
}, { admin: true });

route('DELETE', '/api/admin/products/:id', async (ctx) => {
  const idx = db.products.findIndex((p) => p.id === ctx.params.id);
  if (idx === -1) throw httpError(404, 'المنتج مش موجود');
  db.products.splice(idx, 1);
  await persist();
  return { ok: true };
}, { admin: true });

route('GET', '/api/admin/orders', () => ({
  orders: db.orders,
  statuses: ORDER_STATUSES,
}), { admin: true });

route('PATCH', '/api/admin/orders/:number', async (ctx) => {
  const order = db.orders.find((o) => o.number === ctx.params.number);
  if (!order) throw httpError(404, 'الأوردر مش موجود');
  const status = String(ctx.body.status || '');
  if (!ORDER_STATUSES.includes(status)) throw httpError(400, 'حالة غير معروفة');

  /* لو اتلغى أوردر نرجّع الكميات للمخزن */
  if (status === 'cancelled' && order.status !== 'cancelled') {
    for (const it of order.items) {
      const p = db.products.find((x) => x.id === it.id);
      if (p) p.stock = Number(p.stock) + it.qty;
    }
  }
  if (order.status === 'cancelled' && status !== 'cancelled') {
    for (const it of order.items) {
      const p = db.products.find((x) => x.id === it.id);
      if (p) p.stock = Math.max(0, Number(p.stock) - it.qty);
    }
  }
  order.status = status;
  order.updatedAt = new Date().toISOString();
  await persist();
  return { order };
}, { admin: true });

route('GET', '/api/admin/stats', () => {
  const active = db.orders.filter((o) => o.status !== 'cancelled');
  return {
    orders: db.orders.length,
    newOrders: db.orders.filter((o) => o.status === 'new').length,
    revenue: active.reduce((s, o) => s + o.total, 0),
    products: db.products.length,
    lowStock: db.products.filter((p) => Number(p.stock) <= 3).length,
  };
}, { admin: true });

route('POST', '/api/admin/uploads', async (ctx) => {
  const dataUrl = String((ctx.body && ctx.body.dataUrl) || '');
  const m = /^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/.exec(dataUrl);
  if (!m) throw httpError(400, 'الصورة لازم تكون PNG أو JPG أو WebP');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 4 * 1024 * 1024) throw httpError(413, 'الصورة أكبر من 4 ميجا');
  const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
  const name = crypto.randomBytes(8).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return { url: '/uploads/' + name };
}, { admin: true });

route('PUT', '/api/admin/settings', async (ctx) => {
  const b = ctx.body || {};
  const s = db.settings;
  if (typeof b.siteName === 'string') s.siteName = b.siteName.trim().slice(0, 60);
  if (typeof b.tagline === 'string') s.tagline = b.tagline.trim().slice(0, 160);
  if (typeof b.currency === 'string') s.currency = b.currency.trim().slice(0, 10);
  if (b.shippingFee !== undefined) s.shippingFee = Math.max(0, Number(b.shippingFee) || 0);
  if (b.freeShippingOver !== undefined) s.freeShippingOver = Math.max(0, Number(b.freeShippingOver) || 0);
  if (typeof b.whatsapp === 'string') s.whatsapp = b.whatsapp.replace(/[^\d]/g, '');
  if (typeof b.instapayNumber === 'string') s.instapayNumber = b.instapayNumber.trim().slice(0, 80);
  if (typeof b.vodafoneNumber === 'string') s.vodafoneNumber = b.vodafoneNumber.trim().slice(0, 40);
  if (typeof b.codNote === 'string') s.codNote = b.codNote.trim().slice(0, 200);
  if (b.payment && typeof b.payment === 'object') {
    s.payment = {
      cod: b.payment.cod !== false,
      instapay: b.payment.instapay === true,
      vodafone: b.payment.vodafone === true,
    };
  }
  await persist();
  return { settings: publicSettings() };
}, { admin: true });

function sanitizeProduct(body) {
  const b = body || {};
  const title = String(b.title || '').trim();
  if (title.length < 2) throw httpError(400, 'اسم المنتج مطلوب');
  const price = Number(b.price);
  if (!(price >= 0)) throw httpError(400, 'السعر مش صحيح');
  return {
    title: title.slice(0, 120),
    price: Math.round(price * 100) / 100,
    oldPrice: Math.max(0, Number(b.oldPrice) || 0),
    image: String(b.image || '').trim().slice(0, 500),
    description: String(b.description || '').trim().slice(0, 3000),
    stock: Math.max(0, parseInt(b.stock, 10) || 0),
    active: b.active !== false,
  };
}

/* ------------------------------------------------------------------ */
/*  المعالجة                                                          */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  let matched = null;
  let params = null;
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = matchPath(r.pattern, pathname);
    if (m) {
      matched = r;
      params = m;
      break;
    }
  }
  if (!matched) throw httpError(404, 'المسار مش موجود');

  if (matched.admin) requireAdmin(req);
  if (matched.pattern === '/api/admin/login') checkLoginAttempts(clientAddress(req));

  let body = {};
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    body = await readBody(req, matched.pattern === '/api/admin/login' ? 4096 : undefined);
  }

  const ctx = { params, query: url.searchParams, body, db, req };
  const result = await matched.handler(ctx);
  sendJson(res, 200, result || { ok: true });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((err) => {
      const status = err.status || 500;
      if (status >= 500) console.error(err);
      sendJson(res, status, { error: err.message || 'حصل خطأ في السيرفر' }, err.headers);
    });
    return;
  }
  serveStatic(res, url.pathname);
});

server.listen(PORT, () => {
  console.log('');
  console.log('  ✅ المتجر شغال على:  http://localhost:' + PORT);
  console.log('  📦 البيانات محفوظة في: ' + DB_FILE);
  console.log('');
});
