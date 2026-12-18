// שרת פשוט לצ'ק-ליסט יומי לבר. ללא תלויות חיצוניות: מספיק Node.js 18 ומעלה.
// הרצה: node server.js   (ברירת מחדל: פורט 3000, קוד מנהל 1234)
// משתני סביבה: PORT, ADMIN_PIN, DATA_DIR

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || '1234';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PHOTO_DIR = path.join(DATA_DIR, 'photos');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 8 * 1024 * 1024; // 8MB (תמונה דחוסה בצד הלקוח)

fs.mkdirSync(PHOTO_DIR, { recursive: true });

// ---------- אחסון ----------
function loadDb() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return {
      tasks: [
        { id: id(), title: 'ניקוי וחיטוי משטח הבר', days: [0, 1, 2, 3, 4, 5, 6], date: null, photo: true, active: true },
        { id: id(), title: 'מילוי קרח במקררים', days: [0, 1, 2, 3, 4, 5, 6], date: null, photo: false, active: true },
        { id: id(), title: 'ספירת מלאי אלכוהול', days: [0], date: null, photo: true, active: true },
        { id: id(), title: 'ניקוי ברזי בירה', days: [2, 5], date: null, photo: true, active: true },
      ],
      completions: {}, // { "YYYY-MM-DD": { taskId: { by, at, photo, note } } }
    };
  }
}
let db = loadDb();
function saveDb() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
if (!fs.existsSync(DB_FILE)) saveDb();

function id() {
  return crypto.randomBytes(6).toString('hex');
}

// ---------- עזרים ----------
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const weekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay(); // 0 = ראשון

function tasksFor(date) {
  const wd = weekday(date);
  return db.tasks.filter((t) => t.active && (t.date ? t.date === date : t.days.includes(wd)));
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

function isAdmin(req) {
  const pin = String(req.headers['x-admin-pin'] || '');
  const a = Buffer.from(pin);
  const b = Buffer.from(ADMIN_PIN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function cleanTask(input, existing = {}) {
  const title = String(input.title ?? existing.title ?? '').trim().slice(0, 200);
  const days = Array.isArray(input.days ?? existing.days)
    ? [...new Set((input.days ?? existing.days).map(Number).filter((d) => d >= 0 && d <= 6))].sort()
    : [];
  const date = isDate(input.date) ? input.date : input.date === null ? null : existing.date ?? null;
  return {
    id: existing.id || id(),
    title,
    days,
    date,
    photo: Boolean(input.photo ?? existing.photo),
    active: input.active === undefined ? existing.active ?? true : Boolean(input.active),
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

function serveFile(res, baseDir, rel) {
  const file = path.join(baseDir, rel);
  if (!file.startsWith(baseDir + path.sep)) return send(res, 404, { error: 'not found' });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- נתיבים ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = req.method;

  // דף העובד: משימות של היום
  if (m === 'GET' && p === '/api/day') {
    const date = url.searchParams.get('date');
    if (!isDate(date)) return send(res, 400, { error: 'date' });
    const done = db.completions[date] || {};
    return send(res, 200, {
      date,
      tasks: tasksFor(date).map((t) => ({ id: t.id, title: t.title, photo: t.photo, done: done[t.id] || null })),
    });
  }

  // סימון משימה כבוצעה (עם תמונה אופציונלית)
  if (m === 'POST' && p === '/api/complete') {
    const body = await readJson(req);
    const { date, taskId } = body;
    const task = db.tasks.find((t) => t.id === taskId);
    if (!isDate(date) || !task) return send(res, 400, { error: 'bad request' });
    const by = String(body.by || '').trim().slice(0, 60);
    if (!by) return send(res, 400, { error: 'name' });

    let photo = null;
    if (body.photo) {
      const match = /^data:image\/(jpeg|png);base64,(.+)$/.exec(body.photo);
      if (!match) return send(res, 400, { error: 'photo' });
      photo = `${date}_${task.id}_${id()}.${match[1] === 'png' ? 'png' : 'jpg'}`;
      fs.writeFileSync(path.join(PHOTO_DIR, photo), Buffer.from(match[2], 'base64'));
    }
    if (task.photo && !photo) return send(res, 400, { error: 'photo required' });

    db.completions[date] = db.completions[date] || {};
    db.completions[date][task.id] = { by, at: new Date().toISOString(), photo, note: String(body.note || '').slice(0, 300) };
    saveDb();
    return send(res, 200, { ok: true, done: db.completions[date][task.id] });
  }

  // ביטול סימון (עובד שלחץ בטעות)
  if (m === 'POST' && p === '/api/uncomplete') {
    const { date, taskId } = await readJson(req);
    if (isDate(date) && db.completions[date]) {
      delete db.completions[date][taskId];
      saveDb();
    }
    return send(res, 200, { ok: true });
  }

  if (m === 'GET' && p.startsWith('/photos/')) {
    return serveFile(res, PHOTO_DIR, path.basename(p));
  }

  // ---- מנהל ----
  if (p.startsWith('/api/admin/')) {
    if (!isAdmin(req)) return send(res, 401, { error: 'pin' });

    if (m === 'GET' && p === '/api/admin/check') return send(res, 200, { ok: true });

    if (m === 'GET' && p === '/api/admin/tasks') return send(res, 200, { tasks: db.tasks });

    if (m === 'POST' && p === '/api/admin/tasks') {
      const t = cleanTask(await readJson(req));
      if (!t.title) return send(res, 400, { error: 'title' });
      db.tasks.push(t);
      saveDb();
      return send(res, 200, { task: t });
    }

    const tm = /^\/api\/admin\/tasks\/([a-f0-9]+)$/.exec(p);
    if (tm) {
      const i = db.tasks.findIndex((t) => t.id === tm[1]);
      if (i < 0) return send(res, 404, { error: 'not found' });
      if (m === 'PUT') {
        const t = cleanTask(await readJson(req), db.tasks[i]);
        if (!t.title) return send(res, 400, { error: 'title' });
        db.tasks[i] = t;
        saveDb();
        return send(res, 200, { task: t });
      }
      if (m === 'DELETE') {
        db.tasks.splice(i, 1);
        saveDb();
        return send(res, 200, { ok: true });
      }
    }

    if (m === 'GET' && p === '/api/admin/report') {
      const date = url.searchParams.get('date');
      if (!isDate(date)) return send(res, 400, { error: 'date' });
      const done = db.completions[date] || {};
      const planned = tasksFor(date);
      // משימות שבוצעו באותו יום אבל כבר לא משויכות אליו (למשל אחרי עריכה)
      const extra = Object.keys(done)
        .filter((tid) => !planned.some((t) => t.id === tid))
        .map((tid) => db.tasks.find((t) => t.id === tid))
        .filter(Boolean);
      return send(res, 200, {
        date,
        tasks: [...planned, ...extra].map((t) => ({ id: t.id, title: t.title, photo: t.photo, done: done[t.id] || null })),
      });
    }
  }

  // ---- קבצים סטטיים ----
  if (m === 'GET') {
    if (p === '/' ) return serveFile(res, PUBLIC_DIR, 'index.html');
    if (p === '/admin' || p === '/admin/') return serveFile(res, PUBLIC_DIR, 'admin.html');
    return serveFile(res, PUBLIC_DIR, p.slice(1));
  }

  send(res, 404, { error: 'not found' });
}

http
  .createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) send(res, err.message === 'too large' ? 413 : 400, { error: err.message });
    });
  })
  .listen(PORT, () => {
    console.log(`צ'ק-ליסט בר פועל: http://localhost:${PORT}  (מנהל: /admin)`);
  });
