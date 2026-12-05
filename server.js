'use strict';
/* PROCHAT server — Node.js backend (Railway uchun) */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');

const PORT = +process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const UP = path.join(__dirname, 'uploads');
[DATA, UP].forEach(d => fs.mkdirSync(d, { recursive: true }));
const DBF = path.join(DATA, 'db.json');

let db = { users: {}, chats: {}, sessions: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DBF, 'utf8'))); } catch (e) {}
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(DBF, JSON.stringify(db), () => {}), 200); };

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.m4a': 'audio/mp4', '.webm': 'video/webm', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};
const uid = (n = 8) => crypto.randomBytes(n).toString('hex');
const now = () => Date.now();

const send = (res, code, obj) => { 
  const b = JSON.stringify(obj); 
  res.writeHead(code, { 
    'Content-Type': 'application/json; charset=utf-8', 
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
  }); 
  res.end(b); 
};

const readBody = (req, limit) => new Promise((ok, no) => {
  const chunks = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > limit) { no(new Error('too_large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => ok(Buffer.concat(chunks)));
  req.on('error', no);
});
const readJSON = async req => { const b = await readBody(req, 2e6); if (!b.length) return {}; try { return JSON.parse(b.toString('utf8')); } catch { return {}; } };

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const clients = new Map();
const isOnline = id => id === 'ai' || (clients.get(id) && clients.get(id).size > 0);
const pub = u => u && ({ id: u.id, username: u.username, name: u.name, bio: u.bio || '', avatar: u.avatar || '', bot: !!u.bot, isAdmin: !!u.isAdmin, online: isOnline(u.id), lastSeen: u.lastSeen || 0, createdAt: u.createdAt });
const push = (id, ev, data) => { const s = clients.get(id); if (s) for (const r of s) { try { r.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); } catch (e) {} } };
const chatIdOf = (a, b) => [a, b].sort().join('~');
const contactsOf = id => { const s = new Set(); for (const c of Object.values(db.chats)) if (c.members.includes(id)) c.members.forEach(m => m !== id && s.add(m)); return [...s]; };
const broadcastPresence = id => { const u = db.users[id]; if (!u) return; for (const c of contactsOf(id)) push(c, 'presence', { userId: id, online: isOnline(id), lastSeen: u.lastSeen || 0 }); };

db.users.ai = db.users.ai || { id: 'ai', username: 'prochat_ai', name: 'PROCHAT AI', bio: 'Yordamchi bot', bot: true, createdAt: now() };
function getChat(a, b, create) {
  const id = chatIdOf(a, b);
  if (!db.chats[id] && create) { db.chats[id] = { id, isGroup: false, members: [a, b], messages: [], archived: {}, created: now() }; save(); }
  return db.chats[id];
}
function addMessage(chat, from, p) {
  const types = ['text', 'image', 'voice', 'file', 'video', 'call'];
  const type = types.includes(p.type) ? p.type : 'text';
  const m = { id: uid(6), from, type, text: String(p.text || '').slice(0, 4000), time: now(), readBy: [from], reactions: {}, pinned: false };
  if (p.url && String(p.url).startsWith('/uploads/')) { m.url = p.url; m.name = String(p.name || '').slice(0, 120); m.size = +p.size || 0; }
  if (p.duration) m.duration = +p.duration || 0;
  if (p.forwarded) m.forwarded = true;
  if (p.replyTo) { const r = chat.messages.find(x => x.id === p.replyTo); if (r) m.replyTo = { id: r.id, from: r.from, type: r.type, text: r.deleted ? '' : (r.text || '').slice(0, 120) }; }
  if (type === 'text' && !m.text.trim()) return null;
  chat.messages.push(m); save();
  chat.members.forEach(u => push(u, 'message', { chatId: chat.id, message: m }));
  const other = chat.members.find(x => x !== from);
  if (!chat.isGroup && other === 'ai' && type === 'text') botReply(chat, from, m.text);
  return m;
}
function botReply(chat, userId, text) {
  const t = text.toLowerCase().trim(); let r;
  if (/^[\d\s+\-*/().,%]+$/.test(t) && /\d/.test(t)) { try { const v = Function('"use strict";return (' + t.replace(/,/g, '.') + ')')(); r = 'Natija: ' + v; } catch { r = 'Ifodani hisoblab bo‘lmadi.'; } }
  else if (/salom|assalom|hello|hi\b/.test(t)) r = 'Salom! Men PROCHAT AI yordamchisiman. “yordam” deb yozing.';
  else if (/soat|vaqt/.test(t)) r = 'Hozir soat ' + new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
  else if (/sana|bugun/.test(t)) r = 'Bugun ' + new Date().toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
  else if (/yordam|help|nima qila/.test(t)) r = 'Men: matn, rasm, ovozli xabar, fayl, video/audio qo‘ng‘iroq, mahkamlash, javob berish, reaksiya va sozlamalarni qo‘llab-quvvatlayman.';
  else r = 'Qabul qildim: “' + text.slice(0, 80) + '”. Hisoblash uchun misol yozing yoki “yordam” deng.';
  [chat.members.find(x => x !== 'ai')].forEach(u => push(u, 'typing', { chatId: chat.id, userId: 'ai' }));
  setTimeout(() => addMessage(chat, 'ai', { type: 'text', text: r }), 700);
}

function chatView(c, me) {
  let peer;
  if (c.isGroup) {
    peer = { id: c.id, isGroup: true, name: c.name || 'Guruh suhbati', avatar: c.avatar || '', members: c.members.map(m => pub(db.users[m])).filter(Boolean), ownerId: c.ownerId };
  } else {
    const peerId = c.members.find(x => x !== me) || me;
    peer = pub(db.users[peerId]);
  }
  const vis = c.messages;
  const last = vis[vis.length - 1] || null;
  const unread = vis.filter(m => m.from !== me && !m.deleted && !m.readBy.includes(me)).length;
  return { id: c.id, isGroup: !!c.isGroup, peer, last, unread, archived: !!(c.archived && c.archived[me]), created: c.created };
}

const routes = [];
const R = (method, re, fn, auth = true) => routes.push({ method, re, fn, auth });
const authUser = req => {
  const h = req.headers.authorization || ''; let tok = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!tok) { try { tok = new URL(req.url, 'http://x').searchParams.get('token'); } catch {} }
  const s = tok && db.sessions[tok]; return s ? db.users[s.userId] : null;
};

R('POST', /^\/api\/register$/, async (req, res) => {
  const b = await readJSON(req);
  const username = String(b.username || '').toLowerCase().trim(), name = String(b.name || '').trim().slice(0, 40), pw = String(b.password || '');
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return send(res, 400, { error: 'Login 3–20 ta lotin harf, raqam yoki _ bo‘lsin.' });
  if (!name) return send(res, 400, { error: 'Ismni kiriting.' });
  if (pw.length < 4) return send(res, 400, { error: 'Parol kamida 4 belgi.' });
  if (Object.values(db.users).some(u => u.username === username)) return send(res, 409, { error: 'Bu login band.' });
  const first = !Object.values(db.users).some(u => !u.bot);
  const salt = uid(8), id = uid(6);
  db.users[id] = { id, username, name, salt, pass: hash(pw, salt), bio: '', avatar: '', isAdmin: first, createdAt: now(), lastSeen: now(), settings: {} };
  const ch = getChat(id, 'ai', true);
  addMessage(ch, 'ai', { type: 'text', text: 'PROCHAT ga xush kelibsiz, ' + name + '! Men yordamchi botman.' });
  const token = uid(24); db.sessions[token] = { userId: id, t: now() }; save();
  send(res, 200, { token, user: pub(db.users[id]) });
}, false);

R('POST', /^\/api\/login$/, async (req, res) => {
  const b = await readJSON(req);
  const u = Object.values(db.users).find(x => !x.bot && x.username === String(b.username || '').toLowerCase().trim());
  if (!u || hash(String(b.password || ''), u.salt) !== u.pass) return send(res, 401, { error: 'Login yoki parol noto‘g‘ri.' });
  getChat(u.id, 'ai', true);
  const token = uid(24); db.sessions[token] = { userId: u.id, t: now() }; save();
  send(res, 200, { token, user: pub(u), settings: u.settings || {} });
}, false);

R('POST', /^\/api\/logout$/, (req, res, u) => { const h = req.headers.authorization || ''; delete db.sessions[h.slice(7)]; save(); send(res, 200, { ok: true }); });

R('GET', /^\/api\/me$/, (req, res, u) => send(res, 200, { user: pub(u), settings: u.settings || {} }));
R('PUT', /^\/api\/me$/, async (req, res, u) => {
  const b = await readJSON(req);
  if (typeof b.name === 'string' && b.name.trim()) u.name = b.name.trim().slice(0, 40);
  if (typeof b.bio === 'string') u.bio = b.bio.slice(0, 200);
  if (typeof b.avatar === 'string' && (b.avatar === '' || b.avatar.startsWith('/uploads/'))) u.avatar = b.avatar;
  if (b.settings && typeof b.settings === 'object' && JSON.stringify(b.settings).length < 5000) u.settings = b.settings;
  if (b.newPassword) {
    if (hash(String(b.oldPassword || ''), u.salt) !== u.pass) return send(res, 400, { error: 'Eski parol noto‘g‘ri.' });
    if (String(b.newPassword).length < 4) return send(res, 400, { error: 'Yangi parol kamida 4 belgi.' });
    u.salt = uid(8); u.pass = hash(String(b.newPassword), u.salt);
  }
  save(); contactsOf(u.id).forEach(c => push(c, 'user', pub(u))); send(res, 200, { user: pub(u) });
});

R('GET', /^\/api\/users$/, (req, res, u) => {
  const q = (new URL(req.url, 'http://x').searchParams.get('q') || '').toLowerCase();
  const list = Object.values(db.users).filter(x => x.id !== u.id && (!q || x.name.toLowerCase().includes(q) || x.username.includes(q))).slice(0, 100).map(pub);
  send(res, 200, { users: list });
});

R('GET', /^\/api\/chats$/, (req, res, u) => {
  const list = Object.values(db.chats).filter(c => c.members.includes(u.id)).map(c => chatView(c, u.id));
  list.sort((a, b) => ((b.last && b.last.time) || b.created) - ((a.last && a.last.time) || a.created));
  send(res, 200, { chats: list });
});

R('POST', /^\/api\/chats$/, async (req, res, u) => {
  const b = await readJSON(req);
  if (b.isGroup) {
    const name = String(b.name || '').trim().slice(0, 50) || 'Yangi Guruh';
    const memberIds = Array.isArray(b.members) ? b.members.filter(m => db.users[m]) : [];
    if (!memberIds.includes(u.id)) memberIds.push(u.id);
    const gid = 'group_' + uid(8);
    const gchat = { id: gid, isGroup: true, name, avatar: '', members: memberIds, messages: [], archived: {}, created: now(), ownerId: u.id };
    db.chats[gid] = gchat; save();
    addMessage(gchat, u.id, { type: 'text', text: '🎉 Guruh yaratildi: ' + name });
    memberIds.forEach(m => push(m, 'chat', { chatId: gid }));
    return send(res, 200, { chat: chatView(gchat, u.id) });
  }
  const other = db.users[b.userId];
  if (!other || other.id === u.id) return send(res, 400, { error: 'Foydalanuvchi topilmadi.' });
  const c = getChat(u.id, other.id, true); push(other.id, 'chat', { chatId: c.id }); send(res, 200, { chat: chatView(c, u.id) });
});

R('GET', /^\/api\/chats\/([^/]+)\/messages$/, (req, res, u, m) => {
  const c = db.chats[decodeURIComponent(m[1])]; if (!c || !c.members.includes(u.id)) return send(res, 404, { error: 'Chat yo‘q.' });
  send(res, 200, { messages: c.messages.slice(-500) });
});
R('POST', /^\/api\/chats\/([^/]+)\/messages$/, async (req, res, u, m) => {
  const c = db.chats[decodeURIComponent(m[1])]; if (!c || !c.members.includes(u.id)) return send(res, 404, { error: 'Chat yo‘q.' });
  const msg = addMessage(c, u.id, await readJSON(req)); if (!msg) return send(res, 400, { error: 'Bo‘sh xabar.' }); send(res, 200, { message: msg });
});

R('POST', /^\/api\/chats\/([^/]+)\/read$/, (req, res, u, m) => {
  const c = db.chats[decodeURIComponent(m[1])]; if (!c || !c.members.includes(u.id)) return send(res, 404, {});
  let ch = false; c.messages.forEach(x => { if (!x.readBy.includes(u.id)) { x.readBy.push(u.id); ch = true; } });
  if (ch) { save(); c.members.forEach(o => o !== u.id && push(o, 'read', { chatId: c.id, userId: u.id })); }
  send(res, 200, { ok: true });
});

R('POST', /^\/api\/chats\/([^/]+)\/archive$/, (req, res, u, m) => {
  const c = db.chats[decodeURIComponent(m[1])]; if (!c || !c.members.includes(u.id)) return send(res, 404, {});
  c.archived = c.archived || {}; c.archived[u.id] = !c.archived[u.id]; save(); send(res, 200, { archived: c.archived[u.id] });
});

R('POST', /^\/api\/chats\/([^/]+)\/clear$/, (req, res, u, m) => {
  const c = db.chats[decodeURIComponent(m[1])]; if (!c || !c.members.includes(u.id)) return send(res, 404, {});
  c.messages.forEach(x => { if (x.from === u.id && !x.deleted) { x.deleted = true; x.text = ''; delete x.url; x.pinned = false; } });
  save(); c.members.forEach(o => push(o, 'chat', { chatId: c.id, reload: true })); send(res, 200, { ok: true });
});

const msgOp = (fn) => (req, res, u, m) => {
  const c = db.chats[decodeURIComponent(m[1])]; if (!c || !c.members.includes(u.id)) return send(res, 404, {});
  const msg = c.messages.find(x => x.id === m[2]); if (!msg) return send(res, 404, {});
  return Promise.resolve(fn(req, res, u, c, msg)).then(r => { if (r === false) return; save(); c.members.forEach(o => push(o, 'update', { chatId: c.id, message: msg })); send(res, 200, { message: msg }); });
};
R('DELETE', /^\/api\/chats\/([^/]+)\/messages\/([^/]+)$/, msgOp((req, res, u, c, msg) => {
  if (msg.from !== u.id && !u.isAdmin) { send(res, 403, { error: 'Ruxsat yo‘q.' }); return false; }
  msg.deleted = true; msg.text = ''; delete msg.url; msg.pinned = false; msg.reactions = {};
}));
R('POST', /^\/api\/chats\/([^/]+)\/messages\/([^/]+)\/pin$/, msgOp((req, res, u, c, msg) => { if (msg.deleted) { send(res, 400, {}); return false; } msg.pinned = !msg.pinned; }));
R('POST', /^\/api\/chats\/([^/]+)\/messages\/([^/]+)\/react$/, msgOp(async (req, res, u, c, msg) => {
  const e = String((await readJSON(req)).emoji || '').slice(0, 8); if (!e || msg.deleted) { send(res, 400, {}); return false; }
  for (const k of Object.keys(msg.reactions)) { const had = msg.reactions[k].includes(u.id); msg.reactions[k] = msg.reactions[k].filter(x => x !== u.id); if (!msg.reactions[k].length) delete msg.reactions[k]; if (had && k === e) return; }
  (msg.reactions[e] = msg.reactions[e] || []).push(u.id);
}));

R('POST', /^\/api\/typing$/, async (req, res, u) => {
  const c = db.chats[(await readJSON(req)).chatId]; if (c && c.members.includes(u.id)) c.members.forEach(o => o !== u.id && push(o, 'typing', { chatId: c.id, userId: u.id }));
  send(res, 200, { ok: true });
});
R('POST', /^\/api\/signal$/, async (req, res, u) => {
  const b = await readJSON(req); const delivered = !!(isOnline(b.to) && b.to !== 'ai');
  if (delivered) push(b.to, 'signal', { from: u.id, data: b.data });
  send(res, 200, { delivered });
});
R('GET', /^\/api\/calls$/, (req, res, u) => {
  const out = [];
  for (const c of Object.values(db.chats)) if (c.members.includes(u.id)) for (const m of c.messages) if (m.type === 'call') out.push({ chatId: c.id, peer: c.isGroup ? { id: c.id, name: c.name, isGroup: true } : pub(db.users[c.members.find(x => x !== u.id) || u.id]), message: m });
  out.sort((a, b) => b.message.time - a.message.time); send(res, 200, { calls: out.slice(0, 100) });
});
R('GET', /^\/api\/search$/, (req, res, u) => {
  const q = (new URL(req.url, 'http://x').searchParams.get('q') || '').toLowerCase().trim(); const out = [];
  if (q) for (const c of Object.values(db.chats)) if (c.members.includes(u.id)) for (const m of c.messages) if (!m.deleted && m.text && m.type !== 'call' && m.text.toLowerCase().includes(q)) out.push({ chatId: c.id, peer: c.isGroup ? { id: c.id, name: c.name, isGroup: true } : pub(db.users[c.members.find(x => x !== u.id) || u.id]), message: m });
  out.sort((a, b) => b.message.time - a.message.time); send(res, 200, { results: out.slice(0, 40) });
});

const BAD_EXT = ['.html', '.htm', '.xhtml', '.svg', '.js', '.mjs', '.php', '.exe', '.bat', '.cmd', '.sh'];
R('POST', /^\/api\/upload$/, async (req, res, u) => {
  const q = new URL(req.url, 'http://x').searchParams; const name = (q.get('name') || 'file').slice(0, 120);
  let ext = path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 8); if (BAD_EXT.includes(ext)) ext = '.bin';
  let body; try { body = await readBody(req, 30e6); } catch { return send(res, 413, { error: 'Fayl 30 MB dan katta.' }); }
  if (!body.length) return send(res, 400, { error: 'Bo‘sh fayl.' });
  const fn = uid(10) + ext; fs.writeFileSync(path.join(UP, fn), body);
  send(res, 200, { url: '/uploads/' + fn, name, size: body.length });
});

R('GET', /^\/api\/admin\/stats$/, (req, res, u) => {
  if (!u.isAdmin) return send(res, 403, { error: 'Faqat admin.' });
  let msgs = 0; Object.values(db.chats).forEach(c => msgs += c.messages.length);
  let bytes = 0; try { fs.readdirSync(UP).forEach(f => bytes += fs.statSync(path.join(UP, f)).size); } catch {}
  send(res, 200, { users: Object.values(db.users).filter(x => !x.bot).length, chats: Object.keys(db.chats).length, messages: msgs, online: [...clients.keys()].filter(k => clients.get(k).size).length, uploadsBytes: bytes, list: Object.values(db.users).filter(x => !x.bot).map(pub) });
});
R('DELETE', /^\/api\/admin\/users\/([^/]+)$/, (req, res, u, m) => {
  if (!u.isAdmin) return send(res, 403, { error: 'Faqat admin.' });
  const t = db.users[m[1]]; if (!t || t.bot || t.id === u.id) return send(res, 400, { error: 'O‘chirib bo‘lmaydi.' });
  delete db.users[t.id]; Object.keys(db.chats).forEach(k => db.chats[k].members.includes(t.id) && delete db.chats[k]);
  Object.keys(db.sessions).forEach(k => db.sessions[k].userId === t.id && delete db.sessions[k]); save(); send(res, 200, { ok: true });
});

/* ---------- SSE ---------- */
function sse(req, res, u) {
  res.writeHead(200, { 
    'Content-Type': 'text/event-stream', 
    'Cache-Control': 'no-cache, no-transform', 
    'Connection': 'keep-alive', 
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': '*'
  });
  res.write('retry: 2000\n\n');
  if (!clients.has(u.id)) clients.set(u.id, new Set());
  const set = clients.get(u.id); set.add(res);
  if (set.size === 1) broadcastPresence(u.id);
  const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch {} }, 20000);
  req.on('close', () => { clearInterval(hb); set.delete(res); if (!set.size) { u.lastSeen = now(); save(); broadcastPresence(u.id); } });
}

/* ---------- Statik fayllar va CORS ---------- */
function serveFile(req, res, file, isUpload) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); return res.end('404'); }
    const ext = path.extname(file).toLowerCase();
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
    if (isUpload) { h['Cache-Control'] = 'public, max-age=31536000, immutable'; if (!MIME[ext] || ext === '.bin') h['Content-Disposition'] = 'attachment'; }
    else h['Cache-Control'] = 'no-cache';
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (range) {
      let s = range[1] ? +range[1] : 0, e = range[2] ? +range[2] : st.size - 1; if (e >= st.size) e = st.size - 1;
      if (s > e) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size, 'Access-Control-Allow-Origin': '*' }); return res.end(); }
      h['Content-Range'] = `bytes ${s}-${e}/${st.size}`; h['Content-Length'] = e - s + 1; res.writeHead(206, h);
      return fs.createReadStream(file, { start: s, end: e }).pipe(res);
    }
    h['Content-Length'] = st.size; res.writeHead(200, h); fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
      });
      return res.end();
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pathname === '/api/events') { const u = authUser(req); if (!u) { res.writeHead(401, {'Access-Control-Allow-Origin': '*'}); return res.end(); } return sse(req, res, u); }
    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue; const m = r.re.exec(pathname); if (!m) continue;
        let u = null; if (r.auth) { u = authUser(req); if (!u) return send(res, 401, { error: 'Kirish talab qilinadi.' }); }
        return await r.fn(req, res, u, m);
      }
      return send(res, 404, { error: 'Topilmadi.' });
    }
    if (pathname.startsWith('/uploads/')) { const f = path.join(UP, path.basename(pathname)); return serveFile(req, res, f, true); }
    let rel = pathname === '/' ? '/index.html' : pathname;
    const f = path.normalize(path.join(PUB, rel));
    if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
    serveFile(req, res, f, false);
  } catch (e) { try { send(res, 500, { error: 'Server xatosi: ' + e.message }); } catch {} }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  PROCHAT Server Railway muhitida ishga tushdi!');
  console.log('  Port: ' + PORT);
});
process.on('SIGINT', () => { try { fs.writeFileSync(DBF, JSON.stringify(db)); } catch {} process.exit(0); });
