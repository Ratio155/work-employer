// Messages, announcements, alert settings and attendance checks. Used by the app and the Owner page.
import { collection, doc, query, orderBy, limit, onSnapshot, writeBatch, setDoc, deleteDoc, serverTimestamp, getDoc, getDocs, addDoc, updateDoc, where as whereIs } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const AR = {
  'My team': 'فريقي', 'My team manager': 'مدير فريقي', 'Company admin': 'إدارة الشركة', 'Manager role': 'صلاحيات المدير',
  'Make this employee a manager': 'اجعل هذا الموظف مديرًا', 'Which employees?': 'أي موظفين؟', 'Everyone in the company': 'كل موظفي الشركة', 'Only this department': 'هذا القسم فقط',
  'Choose a department for this employee first (edit the employee).': 'اختر قسمًا لهذا الموظف أولاً (عدّل بيانات الموظف).',
  'Can see salaries and advances of the team': 'يرى رواتب وسلف الفريق', 'Can add and switch work places': 'يضيف أماكن العمل ويشغلها', 'Can post announcements': 'ينشر إعلانات',
  'A manager always sees the team attendance and can message them. They cannot edit employees, attendance or salaries.': 'المدير يرى دائمًا حضور الفريق ويمكنه مراسلتهم، ولا يستطيع تعديل الموظفين أو الحضور أو الرواتب.',
  'The manager uses their own connected phone.': 'يستخدم المدير هاتفه المربوط.', Save: 'حفظ', Saved: 'تم الحفظ', 'Could not save.': 'تعذر الحفظ.', 'Could not load.': 'تعذر التحميل.', Loading: 'جارٍ التحميل',
  'No team members yet.': 'لا يوجد أعضاء في الفريق بعد.', Message: 'مراسلة', 'Working now': 'يعمل الآن', 'Not clocked in': 'لم يسجل حضورًا', 'This month': 'هذا الشهر', Salary: 'الراتب', Advances: 'السلف', Net: 'الصافي',
  'Last records': 'آخر التسجيلات', In: 'حضور', Out: 'انصراف', 'Work places': 'أماكن العمل', On: 'مفعل', Off: 'متوقف', 'Add a work place': 'إضافة مكان عمل', Name: 'الاسم', 'Distance in metres': 'المسافة بالمتر',
  'Only allow clock in inside this distance': 'السماح بالحضور داخل هذه المسافة فقط', 'Use my position now': 'استخدم موقعي الآن', 'Position taken': 'تم تحديد الموقع', 'Could not get your position.': 'تعذر تحديد موقعك.',
  Messages: 'الرسائل', Announcements: 'الإعلانات', 'Team chat': 'محادثة الفريق', Manager: 'المدير', 'Platform support': 'دعم المنصة',
  Checks: 'المراجعة', Alerts: 'التنبيهات', Close: 'إغلاق', Back: 'رجوع', Send: 'إرسال', 'Write a message': 'اكتب رسالة', 'Attach a file': 'إرفاق ملف',
  'Search messages': 'ابحث في الرسائل', 'No messages yet.': 'لا توجد رسائل بعد.', Read: 'تمت القراءة', Sent: 'تم الإرسال', Delete: 'حذف', 'Delete this message?': 'حذف هذه الرسالة؟',
  'Only the manager can write here.': 'المدير فقط يكتب هنا.', 'Team chat is turned off.': 'محادثة الفريق متوقفة.', 'Allow team chat': 'السماح بمحادثة الفريق',
  'The file is too big (500 KB at most).': 'الملف كبير جدًا (500 كيلوبايت كحد أقصى).', 'Could not send.': 'تعذر الإرسال.', 'Could not load messages.': 'تعذر تحميل الرسائل.',
  'New message': 'رسالة جديدة', 'Notification sound': 'صوت الإشعارات', 'Button click sound': 'صوت الضغط على الأزرار', Vibration: 'الاهتزاز', 'Quiet mode (no sound, no vibration)': 'الوضع الصامت',
  Volume: 'مستوى الصوت', 'Show phone / computer notifications': 'إظهار إشعارات الهاتف أو الكمبيوتر', 'These choices are saved on this device only.': 'هذه الاختيارات محفوظة على هذا الجهاز فقط.',
  'Notifications work while WorkTrack is open, also in the background. Nothing arrives after you close it.': 'تصل الإشعارات أثناء فتح التطبيق أو تشغيله في الخلفية، ولا تصل بعد إغلاقه.',
  'Notifications are blocked in your browser settings.': 'الإشعارات محظورة في إعدادات المتصفح.',
  'Last 30 days': 'آخر 30 يومًا', 'Things to check': 'أمور تحتاج مراجعة', 'Nothing unusual found.': 'لا يوجد شيء غير معتاد.', 'Hours worked': 'ساعات العمل', 'Attendance rate': 'نسبة الحضور',
  'Late arrivals': 'مرات التأخير', 'Average shift': 'متوسط الوردية', 'Hours per day': 'الساعات لكل يوم', 'Most hours': 'الأكثر ساعات', 'Export CSV': 'تصدير CSV', Employee: 'الموظف', Date: 'التاريخ', Check: 'الملاحظة',
  'Clock-out is missing': 'لم يسجل الانصراف', 'Very long shift': 'وردية طويلة جدًا', 'Very short shift': 'وردية قصيرة جدًا', 'Two clock-ins in a row': 'تسجيلا حضور متتاليان', 'Clock-out without clock-in': 'انصراف بدون حضور',
  'Late 3 times or more': 'تأخر 3 مرات أو أكثر', 'Weak phone location': 'موقع الهاتف غير دقيق', 'Moved very far in minutes': 'انتقال بعيد جدًا خلال دقائق', 'One phone used by two employees': 'هاتف واحد استخدمه موظفان',
  'These are automatic rules, not proof. Talk to the employee before you act. Salaries are not changed.': 'هذه قواعد آلية وليست دليلًا. تحدث مع الموظف قبل أي إجراء. لا تتغير الرواتب.'
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ms = (v) => !v ? 0 : typeof v.toMillis === 'function' ? v.toMillis() : new Date(v).getTime() || 0;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

/* ---------- sound, vibration and notifications (kept on this device) ---------- */
export function soundPrefs() {
  const p = { notify: true, click: false, vibrate: true, quiet: false, volume: 70, popup: false };
  try { Object.assign(p, JSON.parse(store.get('wt-sound') || '{}')); } catch {}
  return p;
}
let audio;
function beep(freq, length, level) {
  const p = soundPrefs();
  if (p.quiet) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume?.();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.connect(gain); gain.connect(audio.destination);
    osc.frequency.value = freq;
    gain.gain.value = level * p.volume / 100;
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
    osc.start(); osc.stop(audio.currentTime + length);
  } catch { /* no sound on this device */ }
}
function notify(title, body) {
  const p = soundPrefs();
  if (p.notify) { beep(880, 0.18, 0.18); setTimeout(() => beep(1180, 0.2, 0.15), 130); }
  if (p.vibrate && !p.quiet) navigator.vibrate?.([40, 40, 40]);
  if (!p.popup || !document.hidden || window.Notification?.permission !== 'granted') return;
  navigator.serviceWorker?.getRegistration().then((reg) => reg ? reg.showNotification(title, { body }) : new Notification(title, { body }))
    .catch(() => {});
}
addEventListener('click', (e) => { if (soundPrefs().click && e.target.closest?.('button')) beep(520, 0.05, 0.08); }, true);

/* ---------- look ---------- */
const CSS = `
#wt-hub-btn{position:fixed;bottom:calc(18px + env(safe-area-inset-bottom));inset-inline-end:18px;z-index:45;width:54px;height:54px;border-radius:50%;border:0;background:#f97c0a;color:#1c0d02;box-shadow:0 10px 24px rgba(0,0,0,.35);cursor:pointer;display:grid;place-items:center}
#wt-hub-btn svg{width:26px;height:26px}.wt-n{position:absolute;top:-3px;inset-inline-end:-3px;min-width:20px;border-radius:99px;background:#d92d4c;color:#fff;font:700 11px/20px system-ui;padding:0 5px;text-align:center}
.wt-hub{position:fixed;inset-block:0;inset-inline-end:0;width:min(440px,100vw);z-index:60;background:#0c2330;color:#e7f2f8;display:flex;flex-direction:column;box-shadow:0 0 40px rgba(0,0,0,.45);padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);font:14px/1.5 system-ui,'Cairo',Arial,sans-serif;height:100dvh}
.wt-hub button,.wt-chat button{font:inherit;color:inherit;cursor:pointer;border:0;border-radius:10px;background:rgba(127,170,195,.18);padding:7px 12px}
.wt-hub h2{font-size:17px;margin:0}.wt-top{display:flex;align-items:center;gap:8px;padding:12px 14px}.wt-top h2{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.wt-tabs{display:flex;gap:6px;padding:0 14px 10px}.wt-tabs button.on,.wt-chat .wt-send,.wt-hub .wt-main{background:#8ad1fa;color:#0a1d29;font-weight:700}
.wt-body{flex:1;overflow-y:auto;padding:0 14px 14px;min-height:0}.wt-body.flush{display:flex;flex-direction:column;overflow:hidden}
.wt-hub .wt-row{display:flex;width:100%;gap:10px;align-items:center;text-align:start;padding:11px 12px;margin-bottom:7px}.wt-row>span:nth-child(1){flex:1;min-width:0}.wt-row small{display:block;opacity:.65;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.wt-row .wt-n{position:static}
.wt-chat{display:flex;flex-direction:column;flex:1;min-height:0;gap:8px}.wt-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:7px;padding:4px 0;min-height:120px}
.wt-msg{align-self:flex-start;max-width:85%;background:rgba(127,170,195,.18);border-radius:14px;padding:7px 11px;overflow-wrap:anywhere;white-space:pre-wrap}.wt-msg.me{align-self:flex-end;background:#0987cf;color:#fff}
.wt-msg b{display:block;font-size:11px;opacity:.75}.wt-msg small{display:block;font-size:10px;opacity:.7}.wt-msg img{display:block;max-width:100%;max-height:220px;border-radius:9px;margin:3px 0}.wt-msg a{color:inherit}
.wt-chat .wt-msg button{font-size:10px;padding:0 6px;background:none;opacity:.7;text-decoration:underline}
.wt-write{display:flex;gap:6px;align-items:flex-end}.wt-write textarea{flex:1;min-width:0;resize:none}
.wt-chat input,.wt-chat textarea{font:inherit;color:inherit;background:rgba(127,170,195,.14);border:1px solid rgba(127,170,195,.3);border-radius:10px;padding:8px 10px}
.wt-form{display:flex;flex-direction:column;gap:8px}.wt-hub hr{border:0;border-top:1px solid rgba(127,170,195,.3)}
.wt-hub label{display:flex;align-items:center;gap:10px;padding:9px 0}.wt-hub input[type=range]{flex:1}
.wt-cards{display:grid;grid-template-columns:1fr 1fr;gap:8px}.wt-card{background:rgba(127,170,195,.14);border-radius:14px;padding:10px 12px}.wt-card b{display:block;font-size:21px}.wt-card small,.wt-note{opacity:.7;font-size:12px}
.wt-bars{display:flex;align-items:flex-end;gap:2px;height:90px;margin:8px 0}.wt-bars i{flex:1;background:#8ad1fa;border-radius:3px 3px 0 0;min-height:2px}
.wt-flag{border-inline-start:3px solid #f97c0a;padding:5px 10px;margin:7px 0;background:rgba(127,170,195,.1);border-radius:6px}
html[data-theme=light] .wt-hub{background:#fff;color:#0e2837}
@media(max-width:600px){#wt-hub-btn{bottom:calc(12px + env(safe-area-inset-bottom));inset-inline-end:12px}}
@media print{#wt-hub-btn,.wt-hub{display:none!important}}`;
export function addStyles() {
  if (document.getElementById('wt-hub-css')) return;
  const el = document.createElement('style');
  el.id = 'wt-hub-css'; el.textContent = CSS;
  document.head.appendChild(el);
}

/* ---------- one conversation ---------- */
const readFile = (file) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(file); });
// Photos are made smaller; other files must already be small (the free plan has no file storage)
async function prepareFile(file) {
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
    const img = await new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = URL.createObjectURL(file); });
    const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(img.src);
    const data = canvas.toDataURL('image/jpeg', 0.75);
    if (data.length <= 700000) return { fileName: file.name.slice(0, 120), fileType: 'image/jpeg', fileData: data };
  }
  if (file.size > 500 * 1024) throw new Error('big');
  return { fileName: file.name.slice(0, 120), fileType: (file.type || 'application/octet-stream').slice(0, 100), fileData: await readFile(file) };
}

/* o: { db, path: [...thread document], from, senderId, name, canWrite, canDelete, readField, peerField, meta, note, t } Returns a stop function. */
export function chat(box, o) {
  addStyles();
  const t = o.t || ((k) => k);
  const threadRef = doc(o.db, ...o.path);
  const messages = collection(o.db, ...o.path, 'messages');
  let list = [], thread = {}, search = '', file = null;
  box.innerHTML = `<div class="wt-chat"><input type="search" data-search placeholder="${esc(t('Search messages'))}" aria-label="${esc(t('Search messages'))}">
    <div class="wt-list" aria-live="polite"></div>
    ${o.canWrite ? `<div data-file class="wt-note"></div><form class="wt-write"><button type="button" data-attach aria-label="${esc(t('Attach a file'))}">📎</button><input type="file" hidden>
      <textarea rows="2" maxlength="2000" placeholder="${esc(t('Write a message'))}" aria-label="${esc(t('Write a message'))}"></textarea><button class="wt-send">${esc(t('Send'))}</button></form>`
      : `<div class="wt-note">${esc(t(o.note || 'Only the manager can write here.'))}</div>`}</div>`;
  const view = box.querySelector('.wt-list');
  const markRead = () => {
    if (o.readField && thread.lastFrom && thread.lastFrom !== o.from && ms(thread.lastAt) > ms(thread[o.readField])) {
      setDoc(threadRef, { [o.readField]: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    if (o.localRead && thread.lastAt) { store.set(o.localRead, String(ms(thread.lastAt))); o.onRead?.(); }
  };
  const draw = () => {
    const q = search.toLowerCase();
    const shown = list.filter((m) => !q || `${m.text} ${m.name} ${m.fileName || ''}`.toLowerCase().includes(q));
    view.innerHTML = shown.map((m) => {
      const mine = m.from === o.from && m.senderId === o.senderId;
      const safe = /^data:[\w.+-]+\/[\w.+-]+;base64,/.test(m.fileData || '');
      const picture = safe && /^data:image\/(jpeg|png|webp);/.test(m.fileData);
      const when = ms(m.at) ? new Date(ms(m.at)).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '…';
      const receipt = mine && o.peerField ? ` · ${esc(t(ms(thread[o.peerField]) >= ms(m.at) ? 'Read' : 'Sent'))}` : '';
      return `<div class="wt-msg ${mine ? 'me' : ''}">${mine ? '' : `<b>${esc(m.name)}</b>`}${picture ? `<a download="${esc(m.fileName)}" href="${esc(m.fileData)}"><img alt="${esc(m.fileName)}" src="${esc(m.fileData)}"></a>` : safe ? `<a download="${esc(m.fileName)}" href="${esc(m.fileData)}">📄 ${esc(m.fileName)}</a>\n` : ''}${esc(m.text)}<small>${when}${receipt}${o.canDelete ? ` <button type="button" data-del="${esc(m.id)}">${esc(t('Delete'))}</button>` : ''}</small></div>`;
    }).join('') || `<div class="wt-note">${esc(t('No messages yet.'))}</div>`;
    view.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { if (confirm(t('Delete this message?'))) deleteDoc(doc(o.db, ...o.path, 'messages', b.dataset.del)).catch(() => {}); }; });
  };
  const stops = [
    onSnapshot(query(messages, orderBy('at', 'desc'), limit(60)), (snap) => {
      list = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).reverse();
      draw(); view.scrollTop = view.scrollHeight;
    }, () => { view.innerHTML = `<div class="wt-note">${esc(t('Could not load messages.'))}</div>`; }),
    onSnapshot(threadRef, (snap) => { thread = snap.data({ serverTimestamps: 'estimate' }) || {}; markRead(); draw(); }, () => {})
  ];
  box.querySelector('[data-search]').oninput = (e) => { search = e.target.value.trim(); draw(); };
  const form = box.querySelector('form');
  if (form) {
    const input = form.querySelector('input[type=file]'), area = form.querySelector('textarea'), label = box.querySelector('[data-file]');
    const showFile = () => { label.textContent = file ? `📎 ${file.fileName} ✕` : ''; };
    label.onclick = () => { file = null; showFile(); };
    form.querySelector('[data-attach]').onclick = () => input.click();
    input.onchange = async () => {
      const picked = input.files?.[0]; input.value = '';
      if (!picked) return;
      try { file = await prepareFile(picked); } catch { file = null; label.textContent = t('The file is too big (500 KB at most).'); return; }
      showFile();
    };
    area.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); form.requestSubmit(); } };
    form.onsubmit = (e) => {
      e.preventDefault();
      const text = area.value.trim();
      if (!text && !file) return;
      const sending = file;
      const batch = writeBatch(o.db);
      batch.set(doc(messages), { from: o.from, senderId: o.senderId, name: String(o.name).slice(0, 120), text, at: serverTimestamp(), ...(sending || {}) });
      batch.set(threadRef, { ...(o.meta || {}), lastAt: serverTimestamp(), lastFrom: o.from, lastText: (text || sending.fileName).slice(0, 80) }, { merge: true });
      area.value = ''; file = null; showFile();
      batch.commit().catch(() => { label.textContent = t('Could not send.'); if (!area.value) area.value = text; file = sending; });
    };
  }
  return () => stops.forEach((s) => s());
}

/* ---------- attendance checks and figures (never touches salaries) ---------- */
export function insights({ employees, attendance, isLate }, now = Date.now()) {
  const from = now - 30 * 86400000;
  const name = new Map(employees.map((e) => [e.id, e.name]));
  const flags = [], perDay = new Map(), perPerson = new Map();
  let late = 0, hours = 0, shifts = 0;
  const day = (v) => { const d = new Date(v); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const flag = (id, at, check) => { if (at >= from) flags.push({ who: name.get(id), at, check }); };
  const worked = new Set();
  const devices = new Map();
  employees.forEach((emp) => {
    const logs = attendance.filter((l) => l.employeeUid === emp.id && ms(l.timestamp)).sort((a, b) => ms(a.timestamp) - ms(b.timestamp));
    let open = null, previous = null, lates = 0, lastLate = 0;
    const seen = new Set();
    logs.forEach((l) => {
      const at = ms(l.timestamp);
      if (l.type === 'in') {
        if (open && at - open < 16 * 3600000) flag(emp.id, at, 'Two clock-ins in a row');
        else if (open) flag(emp.id, open, 'Clock-out is missing');
        open = at;
        if (at >= from) {
          worked.add(`${emp.id}|${day(at)}`);
          if (!seen.has(day(at))) { seen.add(day(at)); if (isLate?.(emp.id, new Date(at))) { late++; lates++; lastLate = at; } }
        }
      } else if (l.type === 'out') {
        if (!open) flag(emp.id, at, 'Clock-out without clock-in');
        else {
          const length = (at - open) / 3600000;
          if (length > 16) flag(emp.id, open, 'Clock-out is missing');
          else {
            if (open >= from) { hours += length; shifts++; perDay.set(day(open), (perDay.get(day(open)) || 0) + length); perPerson.set(emp.id, (perPerson.get(emp.id) || 0) + length); }
            if (length > 12) flag(emp.id, open, 'Very long shift');
            else if (length < 5 / 60) flag(emp.id, open, 'Very short shift');
          }
          open = null;
        }
      }
      if (l.source === 'phone' && l.accuracy > 100) flag(emp.id, at, 'Weak phone location');
      if (previous && l.lat != null && previous.lat != null && at - ms(previous.timestamp) < 5 * 60000) {
        const km = Math.hypot((l.lat - previous.lat) * 111, (l.lng - previous.lng) * 111 * Math.cos(l.lat * Math.PI / 180));
        if (km > 2) flag(emp.id, at, 'Moved very far in minutes');
      }
      if (l.source === 'phone' && l.deviceId && at >= from) {
        if (devices.has(l.deviceId) && devices.get(l.deviceId) !== emp.id) flag(emp.id, at, 'One phone used by two employees');
        devices.set(l.deviceId, emp.id);
      }
      previous = l;
    });
    if (open && now - open > 16 * 3600000) flag(emp.id, open, 'Clock-out is missing');
    if (lates >= 3) flag(emp.id, lastLate, 'Late 3 times or more');
  });
  const active = employees.filter((e) => e.active !== false).length;
  const workDays = new Set([...perDay.keys()]).size;
  const days = Array.from({ length: 30 }, (_, i) => perDay.get(day(now - (29 - i) * 86400000)) || 0);
  return {
    flags: flags.sort((a, b) => b.at - a.at), late, hours, average: shifts ? hours / shifts : 0, days,
    rate: active && workDays ? Math.min(100, Math.round(worked.size / (active * workDays) * 100)) : null,
    top: [...perPerson].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, h]) => [name.get(id), h])
  };
}

/* ---------- the panel inside the company app and on employee phones ---------- */
export function createHub(getContext, { onTeamChat } = {}) {
  addStyles();
  let key = '', watchers = [], stopChat = null, panel = null, button = null, threads = {}, where = null, tab = 'chats', c = null;
  // manager: what this employee may do; team: the people they may see; person: the member open in "My team"
  let manager = null, team = [], teamWatchers = [], person = null;
  const org = (...path) => [c.db, 'organizations', c.orgId, ...path];
  const stopTeam = () => { teamWatchers.forEach((s) => s()); teamWatchers = []; team = []; person = null; Object.keys(threads).forEach((k) => { if (k.startsWith('mt-')) delete threads[k]; }); };
  const t = (k) => (c?.lang === 'ar' && AR[k]) || k;
  const close = () => { stopChat?.(); stopChat = null; panel?.remove(); panel = null; where = null; if (tab === 'form') tab = 'chats'; };
  const stop = () => { close(); stopTeam(); manager = null; watchers.forEach((s) => s()); watchers = []; threads = {}; button?.remove(); button = null; };

  // Which person is using the panel, and which conversations they get
  function who() {
    if (!c.orgId || !c.uid) return null;
    if (c.role === 'admin' && c.adminOpen) return 'admin';
    if (['locked', 'blocked'].includes(c.role) && !c.phoneMode && c.uid === c.orgId) return 'locked';
    if (c.role === 'employee' && c.phoneMode && c.employee) return 'employee';
    return null;
  }
  const base = () => ['organizations', c.orgId, 'threads'];
  function conversations() {
    const role = who();
    const support = { id: 'support', path: ['platformSupport', c.orgId], title: t('Platform support'), mine: 'readAdmin', peer: 'readOwner', from: 'admin' };
    if (role === 'locked') return [support];
    const shared = [
      { id: 'announcements', title: t('Announcements'), local: true },
      { id: 'team', title: t('Team chat'), local: true, off: c.settings?.teamChat === false }
    ];
    if (role === 'employee') {
      const own = threads.mgr?.lastAt ? [{ id: 'mgr', path: ['organizations', c.orgId, 'managerThreads', c.employee.id], title: t('My team manager'), mine: 'readUser', peer: 'readMgr', from: 'employee' }] : [];
      const theirs = team.map((m) => memberChat(m)).filter((x) => threads[x.id]?.lastAt);
      return [{ id: c.employee.id, title: t('Company admin'), mine: 'readUser', peer: 'readAdmin' }, ...own, ...theirs,
        ...shared.filter((x) => !x.off).map((x) => (x.id === 'announcements' && manager?.announce ? { ...x, from: 'manager' } : x))];
    }
    const people = c.employees.filter((e) => e.active !== false)
      .map((e) => ({ id: e.id, title: e.name, mine: 'readAdmin', peer: 'readUser' }))
      .sort((a, b) => ms(threads[b.id]?.lastAt) - ms(threads[a.id]?.lastAt));
    return [...shared, support, ...people];
  }
  const memberChat = (m) => ({ id: `mt-${m.id}`, path: ['organizations', c.orgId, 'managerThreads', m.id], title: m.name, mine: 'readMgr', peer: 'readUser', from: 'manager' });
  const me = () => who() === 'employee' ? 'employee' : 'admin';
  const sender = (x) => x?.from || me();
  const localKey = (id) => `wt-read-${c.orgId}-${c.uid}-${id}`;
  function unread(x) {
    const data = threads[x.id];
    if (!data?.lastAt || data.lastFrom === sender(x) && (who() !== 'employee' || !x.local)) return false;
    return ms(data.lastAt) > (x.local ? Number(store.get(localKey(x.id))) || 0 : ms(data[x.mine]));
  }
  function badge() {
    if (!button) return;
    const n = conversations().filter(unread).length;
    const el = button.querySelector('.wt-n');
    el.textContent = n; el.hidden = !n;
  }
  const known = new Map();
  function arrived(id, data) {
    const before = known.get(id);
    const now = ms(data?.lastAt);
    known.set(id, now);
    threads[id] = data || {};
    const x = conversations().find((v) => v.id === id);
    const someoneElse = data?.lastFrom !== sender(x) || (who() === 'employee' && !!x?.local);
    if (before !== undefined && now > before && someoneElse && where !== id && x && !x.off) notify(x.title, t('New message'));
    badge();
    if (panel && !where && tab === 'chats') draw();
  }
  function watch() {
    const role = who();
    const options = { serverTimestamps: 'estimate' };
    const one = (id, ...path) => watchers.push(onSnapshot(doc(c.db, ...path), (s) => arrived(id, s.data(options)), () => {}));
    if (role !== 'employee') one('support', 'platformSupport', c.orgId);
    if (role === 'admin') {
      const first = { done: false };
      watchers.push(onSnapshot(collection(c.db, ...base()), (snap) => {
        snap.docs.forEach((d) => { if (!first.done) known.set(d.id, ms(d.data(options).lastAt)); else if (!known.has(d.id)) known.set(d.id, 0); arrived(d.id, d.data(options)); });
        first.done = true;
      }, () => {}));
    }
    if (role === 'employee') {
      [c.employee.id, 'announcements', 'team'].forEach((id) => one(id, ...base(), id));
      one('mgr', 'organizations', c.orgId, 'managerThreads', c.employee.id);
      watchers.push(onSnapshot(doc(...org('managers', c.employee.id)), (s) => setManager(s.exists() ? s.data() : null), () => setManager(null)));
    }
  }

  function setManager(data) {
    const changed = JSON.stringify(data) !== JSON.stringify(manager);
    if (!changed) return;
    stopTeam(); manager = data;
    if (manager && (manager.allTeam || manager.department)) {
      const people = collection(...org('directory'));
      teamWatchers.push(onSnapshot(manager.allTeam ? people : query(people, whereIs('department', '==', manager.department)), (snap) => {
        const next = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => m.id !== c.employee.id && m.active !== false)
          .sort((a, b) => String(a.name).localeCompare(String(b.name)));
        next.filter((m) => !team.some((o) => o.id === m.id)).forEach((m) => {
          teamWatchers.push(onSnapshot(doc(...org('managerThreads', m.id)), (s) => arrived(`mt-${m.id}`, s.data({ serverTimestamps: 'estimate' })), () => {}));
        });
        team = next;
        if (panel && !where && tab === 'team' && !person) draw();
      }, () => {}));
    }
    if (!manager && tab === 'team') tab = 'chats';
    if (panel) { where = null; draw(); }
    badge();
  }

  function draw() {
    const role = who();
    const tabs = role === 'admin' ? [['chats', 'Messages'], ['checks', 'Checks'], ['alerts', 'Alerts']]
      : [['chats', 'Messages'], ...(role === 'employee' && manager ? [['team', 'My team']] : []), ['alerts', 'Alerts']];
    const member = where?.startsWith('mt-') && team.find((m) => `mt-${m.id}` === where);
    if (!tabs.some((v) => v[0] === tab)) tab = 'chats';
    const x = where && (member ? memberChat(member) : conversations().find((v) => v.id === where));
    stopChat?.(); stopChat = null;
    panel.dir = c.lang === 'ar' ? 'rtl' : 'ltr';
    panel.innerHTML = `<div class="wt-top">${x ? `<button data-back aria-label="${esc(t('Back'))}">${c.lang === 'ar' ? '→' : '←'}</button>` : ''}<h2>${esc(x ? x.title : t(tabs.find((v) => v[0] === tab)[1]))}</h2><button data-close aria-label="${esc(t('Close'))}">✕</button></div>
      ${x ? '' : `<div class="wt-tabs">${tabs.map(([k, v]) => `<button data-view="${k}" class="${k === tab ? 'on' : ''}">${esc(t(v))}</button>`).join('')}</div>`}<div class="wt-body ${x ? 'flush' : ''}"></div>`;
    panel.querySelector('[data-close]').onclick = close;
    const back = panel.querySelector('[data-back]');
    if (back) back.onclick = () => { where = null; draw(); badge(); };
    panel.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { tab = b.dataset.view; person = null; draw(); }; });
    const body = panel.querySelector('.wt-body');
    if (x) {
      const employee = role === 'employee';
      stopChat = chat(body, {
        db: c.db, t, path: x.path || [...base(), x.id], from: employee ? sender(x) : 'admin', senderId: employee ? c.employee.id : c.uid,
        name: employee ? (sender(x) === 'manager' ? String(manager?.name || c.employee.name) : c.employee.name) : (c.companyName || 'Manager'), canWrite: !(x.off || employee && x.id === 'announcements' && !manager?.announce), note: x.off ? 'Team chat is turned off.' : undefined,
        canDelete: !employee && x.id !== 'support', readField: x.mine, peerField: x.peer, localRead: x.local ? localKey(x.id) : '', onRead: badge,
        meta: x.id === 'support' ? { companyName: String(c.companyName || '').slice(0, 120) } : {}
      });
      return;
    }
    if (tab === 'chats') {
      body.innerHTML = conversations().map((v) => `<button class="wt-row" data-open="${esc(v.id)}"><span>${esc(v.title)}<small>${esc(threads[v.id]?.lastText || '')}</small></span>${unread(v) ? '<span class="wt-n">•</span>' : ''}</button>`).join('')
        + (role === 'admin' ? `<label><input type="checkbox" data-team ${c.settings?.teamChat === false ? '' : 'checked'}> ${esc(t('Allow team chat'))}</label>` : '');
      body.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => { where = b.dataset.open; draw(); badge(); }; });
      const team = body.querySelector('[data-team]');
      if (team) team.onchange = () => onTeamChat?.(team.checked);
    } else if (tab === 'alerts') drawAlerts(body);
    else if (tab === 'team') (person ? drawPerson(body, person) : drawTeam(body));
    else drawChecks(body);
  }

  const when = (v) => new Date(ms(v)).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function drawTeam(body) {
    const sites = (c.locations || []).filter((l) => manager.locations && (manager.allTeam || (l.departments || []).join('|') === manager.department));
    body.innerHTML = (team.map((m) => `<button class="wt-row" data-person="${esc(m.id)}"><span>${esc(m.name)}<small>${esc([m.jobTitle, m.department].filter(Boolean).join(' · '))}</small></span></button>`).join('')
      || `<p class="wt-note">${esc(t('No team members yet.'))}</p>`)
      + (manager.locations ? `<h3>${esc(t('Work places'))}</h3>${sites.map((l) => `<div class="wt-row"><span>${esc(l.name)}<small>${esc(l.radius)} m</small></span><button data-site="${esc(l.id)}">${esc(t(l.active ? 'On' : 'Off'))}</button></div>`).join('')}
        <h3>${esc(t('Add a work place'))}</h3><form data-add class="wt-form"><input name="name" required maxlength="60" placeholder="${esc(t('Name'))}" aria-label="${esc(t('Name'))}">
        <label>${esc(t('Distance in metres'))}<input name="radius" type="number" min="10" max="5000" value="100" required></label>
        <label><input type="checkbox" name="restrict" checked> ${esc(t('Only allow clock in inside this distance'))}</label>
        <button type="button" data-here>📍 ${esc(t('Use my position now'))}</button><button class="wt-main">${esc(t('Save'))}</button><p class="wt-note" data-status></p></form>` : '');
    body.querySelectorAll('[data-person]').forEach((b) => { b.onclick = () => { person = b.dataset.person; draw(); }; });
    body.querySelectorAll('[data-site]').forEach((b) => {
      b.onclick = () => {
        const site = (c.locations || []).find((l) => l.id === b.dataset.site);
        updateDoc(doc(...org('locations', site.id)), { active: !site.active }).then(() => { b.textContent = t(site.active ? 'Off' : 'On'); }).catch(() => { b.textContent = t('Could not save.'); });
      };
    });
    const form = body.querySelector('[data-add]');
    if (!form) return;
    let spot = null;
    const status = form.querySelector('[data-status]');
    form.querySelector('[data-here]').onclick = () => navigator.geolocation.getCurrentPosition(
      ({ coords }) => { spot = coords; status.textContent = `${t('Position taken')} (±${Math.round(coords.accuracy)} m)`; },
      () => { status.textContent = t('Could not get your position.'); }, { enableHighAccuracy: true, timeout: 20000 });
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(form);
      if (!spot) { status.textContent = t('Use my position now'); return; }
      addDoc(collection(...org('locations')), { name: String(f.get('name')).trim(), address: '', lat: spot.latitude, lng: spot.longitude, radius: Number(f.get('radius')),
        restrict: f.get('restrict') === 'on', active: true, departments: manager.allTeam ? [] : [manager.department] })
        .then(() => { form.reset(); spot = null; status.textContent = t('Saved'); }).catch(() => { status.textContent = t('Could not save.'); });
    };
  }

  async function drawPerson(body, id) {
    const m = team.find((x) => x.id === id);
    if (!m) { person = null; return drawTeam(body); }
    body.innerHTML = `<p class="wt-note">${esc(t('Loading'))}…</p>`;
    const mine = (name) => getDocs(query(collection(...org(name)), whereIs('employeeUid', '==', id))).then((s) => s.docs.map((d) => d.data()));
    let logs, advances = [], record = {};
    try {
      logs = await mine('attendance');
      if (manager.payroll) {
        const [list, pay] = await Promise.all([mine('advances'), getDoc(doc(...org('payrates', id)))]);
        advances = list; record = pay.exists() ? pay.data() : {};
      }
    } catch { body.innerHTML = `<p class="wt-note">${esc(t('Could not load.'))}</p>`; return; }
    if (!body.isConnected || person !== id) return;
    const now = new Date(), month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const pay = c.teamPay(logs, record, advances, month);
    const last = logs.filter((l) => ms(l.timestamp)).sort((a, b) => ms(b.timestamp) - ms(a.timestamp));
    const working = last[0]?.type === 'in' && now - ms(last[0].timestamp) < 16 * 3600000;
    const money = (v) => `${v.toFixed(2)} ${esc(c.settings?.currency || '')}`;
    const card = (label, value) => `<div class="wt-card"><small>${esc(t(label))}</small><b>${value}</b></div>`;
    body.innerHTML = `<button data-list aria-label="${esc(t('Back'))}">${c.lang === 'ar' ? '→' : '←'} ${esc(t('My team'))}</button><h3>${esc(m.name)}</h3>
      <p>${working ? '🟢 ' + esc(t('Working now')) : '⚪ ' + esc(t('Not clocked in'))}</p><button class="wt-main" data-say>💬 ${esc(t('Message'))}</button>
      <h3>${esc(t('This month'))}</h3><div class="wt-cards">${card('Hours worked', pay.hours.toFixed(1))}${manager.payroll ? card('Salary', money(pay.gross)) + card('Advances', money(pay.advance)) + card('Net', money(pay.net)) : ''}</div>
      <h3>${esc(t('Last records'))}</h3>${last.slice(0, 14).map((l) => `<div class="wt-flag"><b>${esc(t(l.type === 'in' ? 'In' : 'Out'))}</b> · ${esc(when(l.timestamp))}${l.locationName ? ' · ' + esc(l.locationName) : ''}</div>`).join('') || '<p>—</p>'}`;
    body.querySelector('[data-list]').onclick = () => { person = null; draw(); };
    body.querySelector('[data-say]').onclick = () => { where = `mt-${id}`; draw(); };
  }

  // The company admin's form: who is a manager and what they may do
  async function editManager(emp) {
    c = getContext();
    if (who() !== 'admin') return;
    tab = 'chats';
    open();
    tab = 'form'; // stops new messages from redrawing over the form
    const body = panel.querySelector('.wt-body');
    panel.querySelector('.wt-tabs')?.remove();
    panel.querySelector('h2').textContent = t('Manager role');
    body.innerHTML = `<p class="wt-note">${esc(t('Loading'))}…</p>`;
    const ref = doc(...org('managers', emp.id));
    let now = null;
    try { const s = await getDoc(ref); now = s.exists() ? s.data() : null; } catch { body.innerHTML = `<p class="wt-note">${esc(t('Could not load.'))}</p>`; return; }
    const department = String(emp.department || '').slice(0, 80);
    const tick = (name, label, on) => `<label><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${esc(t(label))}</label>`;
    const radio = (value, label, on, off) => `<label><input type="radio" name="scope" value="${value}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}> ${esc(label)}</label>`;
    const dept = !!department && !now?.allTeam;
    body.innerHTML = `<h3>${esc(emp.name)}</h3><form>${tick('on', 'Make this employee a manager', now)}
      <p><b>${esc(t('Which employees?'))}</b></p>${radio('department', `${t('Only this department')}${department ? ': ' + department : ''}`, dept, !department)}${radio('all', t('Everyone in the company'), !dept)}
      ${department ? '' : `<p class="wt-note">${esc(t('Choose a department for this employee first (edit the employee).'))}</p>`}
      <hr>${tick('payroll', 'Can see salaries and advances of the team', now?.payroll)}${tick('locations', 'Can add and switch work places', now?.locations)}${tick('announce', 'Can post announcements', now?.announce)}
      <p class="wt-note">${esc(t('A manager always sees the team attendance and can message them. They cannot edit employees, attendance or salaries.'))} ${esc(t('The manager uses their own connected phone.'))}</p>
      <button class="wt-main">${esc(t('Save'))}</button> <span data-status class="wt-note"></span></form>`;
    const form = body.querySelector('form');
    // a new manager starts with the smallest scope
    if (!now && department) form.scope.value = 'department';
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const save = f.get('on') ? setDoc(ref, { name: String(emp.name || '').slice(0, 120), allTeam: f.get('scope') === 'all', department, payroll: !!f.get('payroll'), locations: !!f.get('locations'), announce: !!f.get('announce'), updatedAt: serverTimestamp() }) : deleteDoc(ref);
      const status = form.querySelector('[data-status]');
      save.then(() => { status.textContent = t('Saved'); }).catch(() => { status.textContent = t('Could not save.'); });
    };
  }

  function open() {
    if (panel) { stopChat?.(); stopChat = null; } else {
      panel = document.createElement('section');
      panel.className = 'wt-hub'; panel.setAttribute('aria-label', 'Messages');
      document.body.appendChild(panel);
    }
    person = null; where = null; draw();
  }

  function drawAlerts(body) {
    const p = soundPrefs();
    const check = (k, label) => `<label><input type="checkbox" data-pref="${k}" ${p[k] ? 'checked' : ''}> ${esc(t(label))}</label>`;
    body.innerHTML = check('notify', 'Notification sound') + check('click', 'Button click sound') + check('vibrate', 'Vibration') + check('quiet', 'Quiet mode (no sound, no vibration)')
      + `<label>${esc(t('Volume'))}<input type="range" min="0" max="100" step="10" value="${p.volume}" data-pref="volume"></label>` + check('popup', 'Show phone / computer notifications')
      + `<p class="wt-note">${esc(t('Notifications work while WorkTrack is open, also in the background. Nothing arrives after you close it.'))}<br>${esc(t('These choices are saved on this device only.'))}</p><p class="wt-note" data-blocked></p>`;
    body.querySelectorAll('[data-pref]').forEach((el) => {
      el.onchange = async () => {
        const next = soundPrefs();
        next[el.dataset.pref] = el.type === 'range' ? Number(el.value) : el.checked;
        if (el.dataset.pref === 'popup' && el.checked) {
          const answer = await window.Notification?.requestPermission?.().catch(() => 'denied');
          if (answer !== 'granted') { next.popup = el.checked = false; body.querySelector('[data-blocked]').textContent = t('Notifications are blocked in your browser settings.'); }
        }
        store.set('wt-sound', JSON.stringify(next));
        if (['volume', 'notify'].includes(el.dataset.pref)) beep(880, 0.18, 0.18);
      };
    });
  }

  function drawChecks(body) {
    const r = insights(c);
    const max = Math.max(1, ...r.days);
    const card = (label, value) => `<div class="wt-card"><small>${esc(t(label))}</small><b>${value}</b></div>`;
    const date = (v) => new Date(v).toLocaleDateString([], { day: 'numeric', month: 'short' });
    body.innerHTML = `<p class="wt-note">${esc(t('Last 30 days'))}</p><div class="wt-cards">${card('Hours worked', r.hours.toFixed(1))}${card('Attendance rate', r.rate === null ? '—' : r.rate + '%')}${card('Late arrivals', r.late)}${card('Average shift', r.average.toFixed(1) + 'h')}</div>
      <h3>${esc(t('Hours per day'))}</h3><div class="wt-bars" dir="ltr">${r.days.map((h) => `<i style="height:${h / max * 100}%" title="${h.toFixed(1)}h"></i>`).join('')}</div>
      ${r.top.length ? `<h3>${esc(t('Most hours'))}</h3>${r.top.map(([n, h]) => `<div>${esc(n)} · ${h.toFixed(1)}h</div>`).join('')}` : ''}
      <h3>${esc(t('Things to check'))} (${r.flags.length})</h3>${r.flags.slice(0, 100).map((f) => `<div class="wt-flag"><b>${esc(f.who)}</b> · ${esc(date(f.at))}<br>${esc(t(f.check))}</div>`).join('') || `<p>${esc(t('Nothing unusual found.'))}</p>`}
      <p class="wt-note">${esc(t('These are automatic rules, not proof. Talk to the employee before you act. Salaries are not changed.'))}</p>
      <button class="wt-main" data-csv>${esc(t('Export CSV'))}</button>`;
    body.querySelector('[data-csv]').onclick = () => {
      const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
      const rows = [[t('Employee'), t('Date'), t('Check')], ...r.flags.map((f) => [f.who, new Date(f.at).toISOString().slice(0, 10), t(f.check)])];
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((x) => x.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
      a.download = 'worktrack-checks.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
  }

  // Called after every redraw of the app
  function sync() {
    c = getContext();
    const role = who();
    const next = role ? `${role}|${c.orgId}|${c.uid}|${c.employee?.id || ''}` : '';
    if (next !== key) { stop(); known.clear(); key = next; tab = 'chats'; if (role) watch(); }
    if (!role) return;
    if (!button) {
      button = document.createElement('button');
      button.id = 'wt-hub-btn'; button.type = 'button';
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg><span class="wt-n" hidden></span>';
      button.onclick = () => (panel ? close() : open());
      document.body.appendChild(button);
    }
    button.setAttribute('aria-label', t('Messages'));
    badge();
  }
  return { sync, editManager };
}
