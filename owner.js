// Screens of the Owner page. All Firebase work is in owner-data.js.
import * as data from './owner-data.js?v=2';
import { chat } from './hub.js?v=1';
import { collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, sendEmailVerification, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
const { auth, status, millis, DAY } = data;

const app = document.getElementById('app');
const ICON = document.querySelector('#splash img').src;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const day = (v) => millis(v) ? new Date(millis(v)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const time = (v) => millis(v) ? new Date(millis(v)).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const num = (v) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const LABEL = { trial: 'Trial', paid: 'Paid', expired: 'Expired', suspended: 'Suspended', active: 'Active', inactive: 'Inactive', blocked: 'Blocked', pending: 'Pending', approved: 'Approved', revoked: 'Removed', voided: 'Voided' };
const chip = (key) => `<span class="chip ${esc(key)}">${esc(LABEL[key] || key)}</span>`;
const store = (key, value) => { try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { return null; } };

const ICONS = {
  dashboard: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', companies: '<path d="M4 21V5h10v16M14 9h6v12M3 21h18M7 9h3M7 13h3M7 17h3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c.8-4 3.4-5.500 6.500-5.500s5.700 1.500 6.500 5.500M16 5a3.500 3.500 0 010 6M18 15c2 .7 3 2.3 3.500 5"/>', devices: '<rect x="7" y="2.500" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
  subscriptions: '<path d="M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5"/>', payments: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  notifications: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4"/>', audit: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>', security: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4"/>',
  support: '<path d="M4 5h16v11H9l-5 4z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', fold: '<path d="M14 6l-6 6 6 6"/>'
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const NAV = [['Overview', [['dashboard', 'Dashboard']]], ['Management', [['companies', 'Companies'], ['users', 'Customers / Users'], ['devices', 'Devices']]],
  ['Finance', [['subscriptions', 'Subscriptions'], ['payments', 'Payments & Invoices']]], ['Platform', [['support', 'Support Chat'], ['notifications', 'Notifications'], ['audit', 'Audit Logs'], ['settings', 'Platform Settings'], ['security', 'Security & Access']]]];

/* ---------- small helpers ---------- */
let msgTimer;
function toast(text) {
  const el = $('#msg');
  el.textContent = text; el.hidden = false;
  clearTimeout(msgTimer); msgTimer = setTimeout(() => { el.hidden = true; }, 6000);
}
const friendly = (err) => err.code === 'permission-denied' ? 'Permission denied. Publish the new firestore.rules in Firebase, and check you are the Platform Owner.' : err.message;
const empty = (title, text = '') => `<div class="empty"><b>${esc(title)}</b>${esc(text)}</div>`;
const table = (heads, rows, none = 'Nothing to show yet.') => rows.length ? `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty(none);
const card = (title, body, extra = '') => `<section class="card">${title ? `<div class="head"><h2>${title}</h2>${extra}</div>` : ''}${body}</section>`;
const kpi = (label, value, hint = '', href = '') => `<${href ? `a href="${href}"` : 'div'} class="card kpi"><span class="muted small">${label}</span><b>${value}</b><span class="muted small">${hint}</span></${href ? 'a' : 'div'}>`;
const seg = (name, options, current) => `<span class="seg" role="group">${options.map(([k, v]) => `<button type="button" data-${name}="${k}" class="${String(k) === String(current) ? 'on' : ''}" aria-pressed="${String(k) === String(current)}">${v}</button>`).join('')}</span>`;
const companyLink = (id, name) => `<a href="#/company/${encodeURIComponent(id)}">${esc(name)}</a>`;
const userLink = (u) => u.role === 'Admin' ? `<a href="#/company/${encodeURIComponent(u.orgId)}">${esc(u.name)}</a>` : `<a href="#/user/${encodeURIComponent(u.orgId)}/${encodeURIComponent(u.id)}">${esc(u.name)}</a>`;

function exportCsv(name, heads, rows) {
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [heads, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `worktrack-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function ask(title, { text = '', fields = [], ok = 'Confirm', danger = false, onOk, setup } = {}) {
  return new Promise((done) => {
    const box = document.createElement('dialog');
    const control = (f) => {
      const req = f.required ? 'required' : '';
      if (f.type === 'select') return `<label class="field">${esc(f.label)}<select name="${f.name}">${f.options.map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(f.value) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
      if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''}> ${esc(f.label)}</label>`;
      if (f.type === 'textarea') return `<label class="field">${esc(f.label)}<textarea name="${f.name}" rows="2" maxlength="300" ${req} ${f.required ? 'minlength="3"' : ''}>${esc(f.value ?? '')}</textarea></label>`;
      return `<label class="field">${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${req} ${f.type === 'number' ? `min="${f.min ?? 0}" max="${f.max ?? 100000000}" step="${f.step ?? 1}"` : `maxlength="${f.max ?? 300}"`}></label>`;
    };
    box.innerHTML = `<form method="dialog" class="form"><h2>${esc(title)}</h2>${text ? `<div class="muted">${esc(text)}</div>` : ''}${fields.map(control).join('')}
      <div class="row" style="justify-content:flex-end"><button type="button" data-no>Cancel</button><button class="${danger ? 'danger' : 'primary'}" value="ok">${esc(ok)}</button></div></form>`;
    document.body.appendChild(box);
    $('[data-no]', box).onclick = () => box.close('');
    // onOk runs inside the click itself, so a sign-in window is not blocked
    if (onOk) $('form', box).onsubmit = () => onOk(Object.fromEntries(new FormData($('form', box))));
    box.onclose = () => {
      const values = box.returnValue === 'ok' ? Object.fromEntries(new FormData($('form', box))) : null;
      box.remove(); done(values);
    };
    box.showModal();
    setup?.($('form', box));
  });
}
const reasonField = { name: 'reason', label: 'Reason (saved in the audit log)', type: 'textarea', required: true };

// Sensitive actions: the server only accepts them after a recent sign-in
async function confirmIdentity() {
  if (await data.signInAge() < 8 * 60000) return true;
  try {
    if (data.usesPassword()) {
      const got = await ask('Confirm it is you', { text: 'Type your password to continue.', ok: 'Continue', fields: [{ name: 'password', label: 'Password', type: 'password', required: true }] });
      if (!got) return false;
      await data.confirmIdentity(got.password);
    } else {
      let popup;
      const got = await ask('Confirm it is you', { text: 'Sign in with Google again to continue.', ok: 'Continue with Google', onOk: () => { popup = data.confirmIdentity(null); popup.catch(() => {}); } });
      if (!got) return false;
      await popup;
    }
    return true;
  } catch (err) { toast(err.message); return false; }
}
// Runs a change, then redraws the current page
async function run(work, done = 'Saved') {
  try { await work(); toast(done); render(); return true; } catch (err) { toast(friendly(err)); return false; }
}

/* ---------- company actions ---------- */
async function activate(org) {
  const [plans, cfg] = await Promise.all([data.plans(), data.settings()]);
  const active = plans.filter((p) => p.active);
  const got = await ask(`Register payment and activate · ${org.companyName}`, {
    ok: 'Save payment', fields: [
      { name: 'plan', label: 'Plan', type: 'select', value: org.planId || '', options: [['', 'No plan (custom)'], ...active.map((p) => [p.id, `${p.name} · ${num(p.price)} · up to ${p.employeeLimit || 'custom'} employees`])] },
      { name: 'months', label: 'Months paid', type: 'number', value: 1, min: 1, max: 60, required: true },
      { name: 'amount', label: `Amount received (${cfg.currency || 'EGP'}). Use 0 for a free activation`, type: 'number', value: '', step: '0.01', required: true },
      { name: 'method', label: 'Method', type: 'select', value: 'cash', options: [['cash', 'Cash'], ['bank transfer', 'Bank transfer'], ['mobile wallet', 'Mobile wallet'], ['card', 'Card'], ['other', 'Other']] },
      { name: 'reference', label: 'Payment reference', max: 120 },
      { name: 'deviceLimit', label: 'Employee phone limit after this', type: 'number', value: org.employeeDeviceLimit, max: 100000, required: true },
      { name: 'note', label: 'Note', max: 300 }
    ],
    setup: (form) => { form.plan.onchange = () => { const p = active.find((x) => x.id === form.plan.value); if (!p) return; form.months.value = p.months; form.amount.value = p.price; if (p.employeeLimit) form.deviceLimit.value = p.employeeLimit; }; }
  });
  if (!got) return;
  run(() => data.registerPayment(org, { plan: active.find((p) => p.id === got.plan), months: Number(got.months), amount: Number(got.amount), currency: cfg.currency || 'EGP', method: got.method, reference: got.reference.trim(), note: got.note.trim(), deviceLimit: Number(got.deviceLimit) }), 'Payment saved and subscription activated');
}
const ACTIONS = {
  activate,
  async trial(org) {
    const got = await ask(`Extend the trial of ${org.companyName}`, { ok: 'Extend', fields: [{ name: 'days', label: 'By how many days?', type: 'number', value: 7, min: 1, max: 365, required: true }, { name: 'reason', label: 'Reason', max: 300 }] });
    if (!got) return;
    const s = status(org);
    const end = new Date((s.trial && s.end > Date.now() ? s.end : Date.now()) + Number(got.days) * DAY);
    run(() => data.changeOrg(org, 'extend trial', { subscriptionStatus: 'trial', trialEndsAt: data.Timestamp.fromDate(end) }, { details: `${got.days} day(s), until ${day(end)}`, reason: got.reason }));
  },
  async suspend(org) {
    const got = await ask(`Suspend ${org.companyName}?`, { text: 'The company and its employees cannot open their data until you reactivate. Nothing is deleted.', ok: 'Suspend', danger: true, fields: [reasonField] });
    if (got && await confirmIdentity()) run(() => data.changeOrg(org, 'suspend company', { status: 'suspended' }, { details: 'suspended', reason: got.reason }));
  },
  async reactivate(org) {
    const got = await ask(`Reactivate ${org.companyName}?`, { ok: 'Reactivate', fields: [reasonField] });
    if (got && await confirmIdentity()) run(() => data.changeOrg(org, 'reactivate company', { status: 'active' }, { details: 'active again', reason: got.reason }));
  },
  async limit(org) {
    const got = await ask('Employee phone limit', { ok: 'Save', fields: [{ name: 'value', label: 'Maximum employee phones for this company', type: 'number', value: org.employeeDeviceLimit, max: 100000, required: true }, { name: 'reason', label: 'Reason', max: 300 }] });
    if (got) run(() => data.changeOrg(org, 'change device limit', { employeeDeviceLimit: Number(got.value) }, { details: `${org.employeeDeviceLimit} → ${got.value}`, reason: got.reason }));
  },
  async edit(org) {
    const F = [['companyName', 'Company name', 2, 120], ['companyEmail', 'Company email', 5, 160], ['companyPhone', 'Company phone', 5, 40], ['country', 'Country', 2, 80], ['address', 'Address', 3, 300], ['industry', 'Industry', 0, 80], ['companySize', 'Company size', 0, 30], ['adminName', 'Administrator name', 2, 120], ['adminPhone', 'Administrator phone', 0, 40]];
    const got = await ask(`Edit ${org.companyName}`, { text: 'The administrator’s sign-in email cannot be changed here.', ok: 'Save changes', fields: F.map(([name, label, min, max]) => ({ name, label, value: org[name], max, required: min > 0 })) });
    if (!got) return;
    const changes = {};
    for (const [name, label, min] of F) {
      const value = got[name].trim();
      if (value.length < min) return toast(`${label} needs at least ${min} characters.`);
      if (name === 'companyEmail' && !/^\S+@\S+\.\S+$/.test(value)) return toast('Company email is not a valid email.');
      if (value !== (org[name] || '')) changes[name] = value;
    }
    if (!Object.keys(changes).length) return toast('Nothing changed.');
    // the server checks the whole profile, so older empty values are written too
    F.forEach(([name]) => { if (org[name] === undefined && !(name in changes)) changes[name] = ''; });
    run(() => data.changeOrg(org, 'edit company details', changes, { details: Object.keys(changes).join(', ') }));
  },
  async reset(org) {
    if (!await ask('Password reset', { text: `Send a password reset email to ${org.adminEmail}?`, ok: 'Send' })) return;
    run(async () => { await data.resetPassword(org.adminEmail); await data.save({ action: 'send password reset', target: org.id, targetType: 'company', details: org.adminEmail }); }, 'Reset email sent');
  }
};
async function removePhone(org, phone) {
  const got = await ask(`Remove ${phone.deviceName}?`, { text: 'This phone loses access at once. The employee needs the manager’s approval to connect again.', ok: 'Remove phone', danger: true, fields: [reasonField] });
  if (got && await confirmIdentity()) run(() => data.revokePhone(org.id, org.companyName, phone.id, got.reason), 'Phone removed');
}
async function toggleBlock(user) {
  const block = user.state !== 'blocked';
  const got = await ask(`${block ? 'Block' : 'Unblock'} ${user.name}?`, { text: block ? 'Their phones are removed and they cannot connect a new one. The company keeps their attendance records.' : 'They can ask their manager to connect a phone again.', ok: block ? 'Block user' : 'Unblock', danger: block, fields: [reasonField] });
  if (got && await confirmIdentity()) run(() => data.blockUser(user, block, got.reason));
}

/* ---------- money figures, always from real payment records ---------- */
function finance(orgs, pays, from, to, currency) {
  const good = pays.filter((p) => !p.voided && p.currency === currency);
  const covers = (p, at) => millis(p.periodStart) <= at && at < millis(p.periodEnd);
  const inRange = good.filter((p) => millis(p.paidAt) >= from && millis(p.paidAt) <= to);
  const now = Date.now();
  const mrr = good.filter((p) => covers(p, now)).reduce((sum, p) => sum + p.amount / p.months, 0);
  const paying = (at) => new Set(pays.filter((p) => !p.voided && p.amount > 0 && covers(p, at)).map((p) => p.orgId));
  const before = [...paying(from)], after = paying(Math.min(to, now));
  const lost = before.filter((id) => !after.has(id)).length;
  const paidIds = new Set(pays.filter((p) => !p.voided && p.amount > 0).map((p) => p.orgId));
  const cohort = orgs.filter((o) => millis(o.createdAt) >= from && millis(o.createdAt) <= to && (paidIds.has(o.id) || (status(o).trial && status(o).days === 0)));
  return {
    revenue: inRange.reduce((sum, p) => sum + p.amount, 0), count: inRange.length, mrr, arr: mrr * 12,
    churn: before.length ? Math.round((lost / before.length) * 100) : null, lost, base: before.length,
    conversion: cohort.length ? Math.round((cohort.filter((o) => paidIds.has(o.id)).length / cohort.length) * 100) : null, cohort: cohort.length,
    inRange, other: pays.filter((p) => !p.voided && p.currency !== currency).length
  };
}
function chart(pays, from, to) {
  const span = (to - from) / DAY;
  const step = span <= 31 ? 'day' : span <= 100 ? 'week' : 'month';
  const buckets = [];
  const cursor = new Date(from); cursor.setHours(0, 0, 0, 0);
  if (step === 'month') cursor.setDate(1);
  while (cursor.getTime() <= to && buckets.length < 60) {
    const start = cursor.getTime();
    if (step === 'month') cursor.setMonth(cursor.getMonth() + 1); else cursor.setDate(cursor.getDate() + (step === 'week' ? 7 : 1));
    const sum = pays.filter((p) => millis(p.paidAt) >= start && millis(p.paidAt) < cursor.getTime()).reduce((n, p) => n + p.amount, 0);
    buckets.push({ sum, label: new Date(start).toLocaleDateString('en-GB', step === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' }) });
  }
  const max = Math.max(1, ...buckets.map((b) => b.sum));
  const every = Math.ceil(buckets.length / 12);
  return `<div class="chart" role="img" aria-label="Revenue chart: ${esc(buckets.filter((b) => b.sum).map((b) => `${b.label} ${num(b.sum)}`).join(', ') || 'no payments')}">${buckets.map((b, i) => `<div title="${esc(b.label)}: ${num(b.sum)}"><em>${b.sum && buckets.length <= 16 ? num(b.sum) : ''}</em><i style="--h:${(b.sum / max) * 100}%"></i><span>${i % every ? '' : esc(b.label)}</span></div>`).join('')}</div>`;
}
// Companies that need the owner's attention
function attention(orgs) {
  const list = [];
  orgs.forEach((o) => {
    const s = status(o);
    if (s.key === 'trial' && s.days <= 7) list.push({ o, s, kind: 'Trial ending', text: `Trial ends in ${s.days} day(s)` });
    else if (s.key === 'paid' && s.days !== null && s.days <= 30) list.push({ o, s, kind: 'Renewal due', text: `Subscription ends in ${s.days} day(s)` });
    else if (s.key === 'expired') list.push({ o, s, kind: 'Expired', text: `${s.trial ? 'Trial' : 'Subscription'} ended ${day(s.end)}` });
    if (o.employeeLimit > 0 && o.employeeCount > o.employeeLimit) list.push({ o, s, kind: 'Over plan limit', text: `${o.employeeCount} employees, plan allows ${o.employeeLimit}` });
  });
  return list.sort((a, b) => a.s.end - b.s.end);
}
const reminderText = (x) => `Hello ${x.o.adminName}, ${x.s.key === 'expired' ? 'your WorkTrack access has ended' : `your WorkTrack ${x.s.trial ? 'trial' : 'subscription'} ends on ${day(x.s.end)}`}. Please contact us to ${x.s.trial ? 'activate' : 'renew'} ${x.o.companyName}.`;
function reminderButtons(x) {
  const phone = data.normPhone(x.o.adminPhone || x.o.companyPhone);
  const whatsapp = /^1\d{9}$/.test(phone) ? '20' + phone : phone;
  return `<span class="row"><a class="btn" data-remind="${esc(x.o.id)}" data-way="email" href="mailto:${encodeURIComponent(x.o.adminEmail)}?subject=${encodeURIComponent('WorkTrack subscription')}&body=${encodeURIComponent(reminderText(x))}">Email</a>${whatsapp ? `<a class="btn" data-remind="${esc(x.o.id)}" data-way="WhatsApp" target="_blank" rel="noopener" href="https://wa.me/${whatsapp}?text=${encodeURIComponent(reminderText(x))}">WhatsApp</a>` : ''}</span>`;
}
function bindReminders(root, orgs) {
  $$('[data-remind]', root).forEach((a) => {
    a.addEventListener('click', () => {
      const o = orgs.find((x) => x.id === a.dataset.remind);
      data.save({ action: 'send renewal reminder', target: o.id, targetType: 'company', details: `${o.companyName}: ${a.dataset.way}` }).catch((err) => toast(friendly(err)));
    });
  });
}

/* ---------- pages: each returns { title, crumbs, html, bind } ---------- */
const ui = { range: '365', from: '', to: '', filter: 'all', search: '', userState: 'all', userCompany: '', userSearch: '', deviceState: 'all', subTab: 'all' };
const PAGES = {};

PAGES.dashboard = async () => {
  const [orgs, pays, cfg, total] = await Promise.all([data.companies(), data.payments(), data.settings(), data.totalCompanies()]);
  const currency = cfg.currency || 'EGP';
  const to = ui.range === 'custom' && ui.to ? new Date(ui.to + 'T23:59:59').getTime() : Date.now();
  const from = ui.range === 'custom' ? (ui.from ? new Date(ui.from + 'T00:00:00').getTime() : to - 30 * DAY) : to - Number(ui.range) * DAY;
  const f = finance(orgs, pays, from, to, currency);
  const by = (key) => orgs.filter((o) => status(o).key === key).length;
  const registrations = orgs.filter((o) => millis(o.createdAt) >= from && millis(o.createdAt) <= to).length;
  const soon = attention(orgs).filter((x) => x.kind === 'Trial ending' || x.kind === 'Renewal due');
  const planRows = Object.entries(orgs.filter((o) => status(o).key === 'paid').reduce((m, o) => { const k = o.planName || 'No plan'; m[k] = (m[k] || 0) + 1; return m; }, {}));
  const bar = (label, n, of) => `<div class="row" style="justify-content:space-between"><span>${esc(label)}</span><span class="muted small">${n}</span></div><div class="meter"><b style="--w:${of ? (n / of) * 100 : 0}%"></b></div>`;
  const pct = (v) => v === null ? '—' : v + '%';
  return {
    title: 'Dashboard',
    html: `<div class="head"><span class="muted">How your business is doing</span><span class="row">${seg('range', [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '12 months'], ['custom', 'Custom']], ui.range)}
        ${ui.range === 'custom' ? `<input type="date" id="from" aria-label="From date" value="${esc(ui.from)}"><input type="date" id="to" aria-label="To date" value="${esc(ui.to)}">` : ''}<button data-refresh>Refresh</button></span></div>
      <div class="kpis">
        ${kpi('Total companies', total, 'registered', '#/companies')}${kpi('Active companies', by('paid') + by('trial'), `${by('paid')} paid · ${by('trial')} in trial`, '#/companies')}
        ${kpi('MRR', `${num(f.mrr)} <small>${currency}</small>`, 'monthly recurring revenue', '#/payments')}${kpi('ARR', `${num(f.arr)} <small>${currency}</small>`, 'MRR × 12', '#/payments')}
        ${kpi('Churn rate', pct(f.churn), f.base ? `${f.lost} of ${f.base} paying companies left` : 'no paying companies at start of period')}${kpi('Trial conversion', pct(f.conversion), f.cohort ? `of ${f.cohort} new companies whose trial is decided` : 'no finished trials in period')}
        ${kpi('New registrations', registrations, 'in this period')}${kpi('Expiring soon', soon.length, 'trials 7 days · paid 30 days', '#/notifications')}
      </div>
      ${card('Revenue', `${chart(f.inRange, from, to)}<p class="muted small">Only recorded, not voided payments. ${f.other ? `${f.other} payment(s) in another currency are not included.` : ''}</p>`, `<b>${num(f.revenue)} ${currency}</b>`)}
      <div class="two">${card('Subscription status', ['paid', 'trial', 'expired', 'suspended'].map((k) => bar(LABEL[k], by(k), orgs.length)).join(''))}${card('Paying companies by plan', planRows.length ? planRows.map(([k, n]) => bar(k, n, by('paid'))).join('') : empty('No paid companies yet.'))}</div>
      <div class="two">${card('Needs your attention', table(['Company', 'What', ''], soon.slice(0, 6).map((x) => [companyLink(x.o.id, x.o.companyName), esc(x.text), reminderButtons(x)]), 'Nothing is expiring soon.'), '<a href="#/notifications">All</a>')}
        ${card('Latest companies', table(['Company', 'Status', 'Registered'], orgs.slice(0, 6).map((o) => [companyLink(o.id, o.companyName), chip(status(o).key), day(o.createdAt)]), 'No company has registered yet.'), '<a href="#/companies">All</a>')}</div>`,
    bind: (root) => {
      $$('[data-range]', root).forEach((b) => { b.onclick = () => { ui.range = b.dataset.range; render(false); }; });
      ['from', 'to'].forEach((id) => { const el = $('#' + id, root); if (el) el.onchange = () => { ui[id] = el.value; render(false); }; });
      $('[data-refresh]', root).onclick = () => { data.forget(); render(); };
      bindReminders(root, orgs);
    }
  };
};

const companyRows = (list, all) => list.map((o) => {
  const s = status(o);
  return [companyLink(o.id, o.companyName) + (data.duplicates(o, all).length ? ' <span class="chip expired">possible duplicate</span>' : '') + `<div class="muted small">${esc(o.adminEmail)}</div>`,
    chip(s.key), esc(o.planName || '—'), s.days === null ? '—' : `${s.days} days`, num(o.employeeCount), day(o.createdAt), day(o.lastActiveAt)];
});
const COMPANY_HEADS = ['Company', 'Status', 'Plan', 'Days left', 'Employees', 'Registered', 'Last active'];

PAGES.companies = async () => {
  const all = await data.companies();
  return {
    title: 'Companies',
    html: `<div class="head"><span id="filters">${seg('filter', ['all', 'paid', 'trial', 'expired', 'suspended'].map((k) => [k, LABEL[k] || 'All']), ui.filter)}</span>
        <span class="row"><input id="q" type="search" placeholder="Search name, email or phone" aria-label="Search companies" value="${esc(ui.search)}"><button data-export>Export CSV</button></span></div>
      <section class="card"><div id="list"><div class="skeleton"></div></div><div class="row" style="justify-content:center"><button id="more" hidden>Load more</button></div></section>`,
    bind: (root) => {
      let cursor, rows = [], ticket = 0;
      const draw = (done) => { $('#list', root).innerHTML = table(COMPANY_HEADS, companyRows(rows, all), 'No companies match.'); $('#more', root).hidden = done; };
      const load = async (more) => {
        const mine = ++ticket;
        if (!more) { cursor = undefined; rows = []; }
        try {
          if (ui.search.trim()) {
            // indexed search on the server, plus a "contains" match on what is already loaded
            const q = ui.search.trim().toLowerCase();
            const found = new Map((await data.searchCompanies(ui.search)).map((o) => [o.id, o]));
            all.filter((o) => [o.companyName, o.adminName, o.adminEmail, o.companyEmail, o.companyPhone, o.country].join(' ').toLowerCase().includes(q)).forEach((o) => found.set(o.id, o));
            if (mine !== ticket) return;
            rows = [...found.values()].filter((o) => ui.filter === 'all' || status(o).key === ui.filter);
            return draw(true);
          }
          const next = await data.companyPage(ui.filter, cursor);
          if (mine !== ticket) return;
          cursor = next.cursor; rows = rows.concat(next.rows); draw(next.done);
        } catch (err) { $('#list', root).innerHTML = empty('Could not load companies.', friendly(err)); }
      };
      let timer;
      $('#q', root).oninput = (e) => { ui.search = e.target.value; clearTimeout(timer); timer = setTimeout(() => load(false), 300); };
      $$('[data-filter]', root).forEach((b) => { b.onclick = () => { ui.filter = b.dataset.filter; $$('[data-filter]', root).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); load(false); }; });
      $('#more', root).onclick = () => load(true);
      $('[data-export]', root).onclick = () => exportCsv('companies', ['Company', 'Admin', 'Admin email', 'Phone', 'Country', 'Status', 'Plan', 'Ends', 'Employees', 'Registered'],
        all.filter((o) => ui.filter === 'all' || status(o).key === ui.filter).map((o) => [o.companyName, o.adminName, o.adminEmail, o.companyPhone, o.country, status(o).key, o.planName || '', day(status(o).end), o.employeeCount || 0, day(o.createdAt)]));
      load(false);
    }
  };
};

// Trials and paid periods that ran out without a new one starting
function expirations(d) {
  const o = d.org, now = Date.now();
  const good = d.payments.filter((p) => !p.voided);
  const list = [];
  const trialEnd = millis(o.trialEndsAt) || millis(o.trialStartedAt) + o.trialDays * DAY;
  if (trialEnd && trialEnd < now && !good.some((p) => millis(p.periodStart) <= trialEnd + DAY)) list.push({ at: new Date(trialEnd), action: 'trial expired', details: 'The free trial ended' });
  good.forEach((p) => {
    const end = millis(p.periodEnd);
    if (end < now && !good.some((x) => x !== p && millis(x.periodStart) <= end + DAY && millis(x.periodEnd) > end)) list.push({ at: p.periodEnd, action: 'subscription expired', details: `Paid period ${invoiceNo(p)} ended`, reference: p.reference });
  });
  return list;
}
function timeline(d) {
  const o = d.org;
  const person = new Map(d.people.map((p) => [p.id, p.name]));
  const items = [{ at: o.createdAt, text: 'Company registered' }];
  d.phones.forEach((p) => {
    items.push({ at: p.registeredAt, text: `Phone connected: ${p.deviceName} (${person.get(p.employeeId) || 'employee'})` });
    if (p.revokedAt) items.push({ at: p.revokedAt, text: `Phone removed: ${p.deviceName}` });
    if (millis(p.lastSeenAt) !== millis(p.registeredAt)) items.push({ at: p.lastSeenAt, text: `Last sign-in of ${p.deviceName}` });
  });
  d.people.forEach((p) => items.push({ at: p.createdAt, text: `Employee registered: ${p.name}` }));
  expirations(d).forEach((x) => items.push({ at: x.at, text: x.details }));
  d.activity.forEach((a) => items.push({ at: a.at, text: 'Company admin opened the app' }));
  d.logs.forEach((l) => items.push({ at: l.at, text: `${l.action}: ${l.details}${l.reason ? ` · reason: ${l.reason}` : ''}` }));
  return items.filter((i) => millis(i.at)).sort((a, b) => millis(b.at) - millis(a.at));
}
const invoiceNo = (p) => `WT-${new Date(millis(p.paidAt)).toISOString().slice(0, 10).replace(/-/g, '')}-${p.id.slice(-6).toUpperCase()}`;
function showInvoice(p, org) {
  const html = `<h2>WorkTrack invoice ${esc(invoiceNo(p))} ${p.voided ? '(VOIDED)' : ''}</h2>
    <dl><dt>Date</dt><dd>${day(p.paidAt)}</dd><dt>Billed to</dt><dd>${esc(p.companyName)}<br>${esc(org?.address || '')} ${esc(org?.country || '')}<br>${esc(org?.adminEmail || '')}</dd>
    <dt>Item</dt><dd>${esc(p.planName || 'WorkTrack subscription')}, ${p.months} month(s)</dd><dt>Period</dt><dd>${day(p.periodStart)} – ${day(p.periodEnd)}</dd>
    <dt>Paid by</dt><dd>${esc(p.method)} ${esc(p.reference)}</dd><dt>Total</dt><dd><b>${num(p.amount)} ${esc(p.currency)}</b></dd></dl>`;
  const box = document.createElement('dialog');
  box.innerHTML = `${html}<div class="row" style="justify-content:flex-end;margin-top:14px"><button data-no>Close</button><button class="primary" data-print>Print / save PDF</button></div>`;
  document.body.appendChild(box);
  $('[data-no]', box).onclick = () => box.close();
  $('[data-print]', box).onclick = () => { $('#invoice').innerHTML = html; box.close(); print(); };
  box.onclose = () => box.remove();
  box.showModal();
}
async function voidPayment(p) {
  const got = await ask('Void this payment?', { text: `${p.companyName}: ${num(p.amount)} ${p.currency}. It stays in the history but no longer counts as revenue. The subscription dates do not change.`, ok: 'Void payment', danger: true, fields: [reasonField] });
  if (got && await confirmIdentity()) run(() => data.voidPayment(p, got.reason), 'Payment voided');
}
const paymentTable = (list, withCompany) => table(['Invoice', ...(withCompany ? ['Company'] : []), 'Amount', 'Plan / months', 'Period', 'Reference', 'Recorded by', ''],
  list.map((p) => [`<button data-invoice="${esc(p.id)}">${esc(invoiceNo(p))}</button><div class="muted small">${day(p.paidAt)}</div>`, ...(withCompany ? [companyLink(p.orgId, p.companyName)] : []),
    `${num(p.amount)} ${esc(p.currency)} ${p.voided ? chip('voided') : ''}`, `${esc(p.planName || '—')} · ${p.months}`, `${day(p.periodStart)} – ${day(p.periodEnd)}`, `${esc(p.method)}<div class="muted small">${esc(p.reference || '—')}</div>`,
    `<span class="small">${esc(p.recordedBy)}</span>`, p.voided ? '' : `<button class="danger" data-void="${esc(p.id)}">Void</button>`]), 'No payments recorded yet.');
function bindPayments(root, list, orgs) {
  $$('[data-invoice]', root).forEach((b) => { b.onclick = () => { const p = list.find((x) => x.id === b.dataset.invoice); showInvoice(p, orgs.find((o) => o.id === p.orgId)); }; });
  $$('[data-void]', root).forEach((b) => { b.onclick = () => voidPayment(list.find((x) => x.id === b.dataset.void)); });
}

PAGES.company = async ([id]) => {
  const [d, all] = await Promise.all([data.companyDetail(id), data.companies()]);
  const o = d.org, s = status(o);
  const person = new Map(d.people.map((p) => [p.id, p.name]));
  const same = data.duplicates(o, all);
  const paymentOf = (l) => l.action === 'register payment' && d.payments.find((p) => Math.abs(millis(p.paidAt) - millis(l.at)) < 2000);
  const history = [...d.logs.filter((l) => /subscription|trial|payment|suspend|reactivate|activate/.test(l.action)).map((l) => {
    const p = paymentOf(l);
    return { ...l, action: l.action === 'register payment' ? (l.before?.subscriptionStatus === 'active' ? 'renewal' : 'activation') : l.action, amount: p ? `${num(p.amount)} ${p.currency}` : '', reference: p ? p.reference : '' };
  }), ...expirations(d)].sort((a, b) => millis(b.at) - millis(a.at));
  const fields = [['Company email', o.companyEmail], ['Company phone', o.companyPhone], ['Country', o.country], ['Address', o.address], ['Industry', o.industry], ['Size', o.companySize], ['Administrator', o.adminName], ['Admin email', o.adminEmail], ['Admin phone', o.adminPhone]];
  const approved = d.phones.filter((p) => p.status === 'approved').length;
  return {
    title: o.companyName, crumbs: [['#/companies', 'Companies'], [null, o.companyName]],
    html: `<section class="card hero"><div class="head" style="margin:0"><div><b style="font-size:18px">${esc(o.companyName)}</b> ${chip(s.key)}<div class="muted">${esc(o.adminName)} · ${esc(o.adminEmail)}</div></div>
        <span class="row"><button class="mint" data-act="activate">Register payment / activate</button><button data-act="trial">Extend trial</button><button data-act="edit">Edit details</button><button data-act="limit">Phone limit</button><button data-act="reset">Password reset email</button>
        ${o.status === 'active' ? '<button class="danger" data-act="suspend">Suspend</button>' : '<button class="mint" data-act="reactivate">Reactivate</button>'}</span></div></section>
      ${same.length ? `<div class="note">Possible duplicate of: ${same.map((x) => companyLink(x.id, x.companyName)).join(', ')}</div>` : ''}
      <div class="kpis">${kpi('Days left', s.days ?? '—', `${s.trial ? 'trial' : 'subscription'} ends ${day(s.end)}`)}${kpi('Plan', esc(o.planName || '—'), o.employeeLimit ? `up to ${o.employeeLimit} employees` : '')}${kpi('Employees', num(o.employeeCount), 'added by the company')}${kpi('Phones', `${approved} / ${num(o.employeeDeviceLimit)}`, 'connected / allowed')}</div>
      <div class="two">${card('Company information', `<dl>${fields.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`).join('')}<dt>Registered</dt><dd>${day(o.createdAt)}</dd><dt>Last active</dt><dd>${time(o.lastActiveAt)}</dd><dt>Company ID</dt><dd><code>${esc(o.id)}</code></dd></dl>`)}
        ${card('Activity timeline', timeline(d).length ? `<ul class="timeline" style="max-height:330px;overflow:auto">${timeline(d).slice(0, 80).map((i) => `<li>${esc(i.text)}<div class="muted small">${time(i.at)}</div></li>`).join('')}</ul>` : empty('No activity yet.'))}</div>
      ${card('Subscription history', table(['When', 'Action', 'Amount', 'Reference', 'Details', 'Reason', 'By'], history.map((l) => [time(l.at), esc(l.action), esc(l.amount || '—'), esc(l.reference || '—'), esc(l.details), esc(l.reason || '—'), `<span class="small">${esc(l.actorEmail || 'automatic')}</span>`]), 'No changes yet. The company is on its first trial.'))}
      ${card('Payments and invoices', paymentTable(d.payments, false))}
      ${card('Devices', table(['Phone', 'Employee', 'System', 'Registered', 'Last activity', 'Status', ''], d.phones.map((p) => [`${esc(p.deviceName)}<div><code>${esc(p.id)}</code></div>`, esc(person.get(p.employeeId) || p.employeeId), esc(p.platform), time(p.registeredAt), time(p.lastSeenAt), chip(p.status) + (p.revokedAt ? `<div class="muted small">${time(p.revokedAt)}</div>` : ''), p.status === 'approved' ? `<button class="danger" data-phone="${esc(p.id)}">Remove</button>` : '']), 'No phone has been connected.'))}
      ${card('Users', table(['Name', 'Contact', 'Job', 'Status'], d.people.map((p) => [userLink({ ...p, orgId: o.id, role: 'Employee' }), `${esc(p.email || '—')}<div class="muted small">${esc(p.phone || '')}</div>`, esc(p.jobTitle || '—'), chip(p.active === false ? 'inactive' : 'active')]), 'The list fills when this company’s admin next opens the app.'))}`,
    bind: (root) => {
      $$('[data-act]', root).forEach((b) => { b.onclick = () => ACTIONS[b.dataset.act](o); });
      $$('[data-phone]', root).forEach((b) => { b.onclick = () => removePhone(o, d.phones.find((p) => p.id === b.dataset.phone)); });
      bindPayments(root, d.payments, all);
    }
  };
};

PAGES.users = async () => {
  const [list, orgs] = await Promise.all([data.users(), data.companies()]);
  const filtered = () => { const q = ui.userSearch.trim().toLowerCase(); return list.filter((u) => (ui.userState === 'all' || u.state === ui.userState) && (!ui.userCompany || u.orgId === ui.userCompany) && (!q || [u.name, u.email, u.phone, u.companyName].join(' ').toLowerCase().includes(q))); };
  return {
    title: 'Customers / Users',
    html: `<div class="head">${seg('state', ['all', 'active', 'inactive', 'blocked', 'pending'].map((k) => [k, LABEL[k] || 'All']), ui.userState)}
        <span class="row"><select id="company" aria-label="Filter by company"><option value="">All companies</option>${orgs.map((o) => `<option value="${esc(o.id)}" ${o.id === ui.userCompany ? 'selected' : ''}>${esc(o.companyName)}</option>`).join('')}</select>
        <input id="q" type="search" placeholder="Name, email, phone or company" aria-label="Search users" value="${esc(ui.userSearch)}"><button data-export>Export CSV</button></span></div>
      <section class="card"><div id="list"></div><div class="row" style="justify-content:center"><button id="more">Load more</button></div></section>
      <p class="muted small">Only names and contacts are visible here, never salaries. A company’s employees appear after its admin opens the app.</p>`,
    bind: (root) => {
      let shown = 50;
      const draw = () => {
        const rows = filtered();
        $('#list', root).innerHTML = table(['User', 'Company', 'Role', 'Status', 'Created'], rows.slice(0, shown).map((u) => [userLink(u) + `<div class="muted small">${esc(u.email || '—')} · ${esc(u.phone || '—')}</div>`, companyLink(u.orgId, u.companyName), esc(u.role), chip(u.state), day(u.createdAt)]), 'No users match.');
        $('#more', root).hidden = rows.length <= shown;
      };
      $$('[data-state]', root).forEach((b) => { b.onclick = () => { ui.userState = b.dataset.state; shown = 50; $$('[data-state]', root).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); draw(); }; });
      $('#q', root).oninput = (e) => { ui.userSearch = e.target.value; shown = 50; draw(); };
      $('#company', root).onchange = (e) => { ui.userCompany = e.target.value; shown = 50; draw(); };
      $('#more', root).onclick = () => { shown += 50; draw(); };
      $('[data-export]', root).onclick = () => exportCsv('users', ['Name', 'Email', 'Phone', 'Company', 'Role', 'Status', 'Created'], filtered().map((u) => [u.name, u.email, u.phone, u.companyName, u.role, u.state, day(u.createdAt)]));
      draw();
    }
  };
};

PAGES.user = async ([orgId, id]) => {
  const [list, d] = await Promise.all([data.users(), data.companyDetail(orgId)]);
  const u = list.find((x) => x.orgId === orgId && x.id === id && x.role !== 'Admin');
  if (!u) throw new Error('This user was not found.');
  const phones = d.phones.filter((p) => p.employeeId === id);
  const history = [{ at: u.createdAt, text: u.state === 'pending' ? 'Registration sent' : 'Account created' },
    ...phones.flatMap((p) => [{ at: p.registeredAt, text: `Connected ${p.deviceName}` }, { at: p.revokedAt, text: `Removed ${p.deviceName}` }]),
    ...d.logs.filter((l) => l.details.includes(`(${id})`) || phones.some((p) => l.details.includes(p.id))).map((l) => ({ at: l.at, text: `${l.action}${l.reason ? ` · ${l.reason}` : ''}` }))
  ].filter((i) => millis(i.at)).sort((a, b) => millis(b.at) - millis(a.at));
  const lastLogin = Math.max(0, ...phones.map((p) => millis(p.lastSeenAt)));
  return {
    title: u.name, crumbs: [['#/users', 'Customers / Users'], [null, u.name]],
    html: `${card('', `<div class="head" style="margin:0"><div><b style="font-size:18px">${esc(u.name)}</b> ${chip(u.state)}<div class="muted">${esc(u.role)} at ${companyLink(orgId, u.companyName)}</div></div>
        ${u.role === 'Employee' ? `<button class="${u.state === 'blocked' ? 'mint' : 'danger'}" data-block>${u.state === 'blocked' ? 'Unblock user' : 'Block user'}</button>` : ''}</div>`)}
      <div class="two">${card('Profile', `<dl><dt>Email</dt><dd>${esc(u.email || '—')}</dd><dt>Phone</dt><dd>${esc(u.phone || '—')}</dd><dt>Job</dt><dd>${esc(u.jobTitle || '—')}</dd><dt>Account created</dt><dd>${day(u.createdAt)}</dd><dt>Last login</dt><dd>${lastLogin ? time(lastLogin) : 'Never signed in from a phone'}</dd></dl>`)}
        ${card('Activity history', history.length ? `<ul class="timeline">${history.map((i) => `<li>${esc(i.text)}<div class="muted small">${time(i.at)}</div></li>`).join('')}</ul>` : empty('No activity yet.'))}</div>
      ${card('Devices', table(['Phone', 'System', 'Last activity', 'Status', ''], phones.map((p) => [esc(p.deviceName), esc(p.platform), time(p.lastSeenAt), chip(p.status), p.status === 'approved' ? `<button class="danger" data-phone="${esc(p.id)}">Remove</button>` : '']), 'No phone has been connected.'))}`,
    bind: (root) => {
      const b = $('[data-block]', root);
      if (b) b.onclick = () => toggleBlock(u);
      $$('[data-phone]', root).forEach((x) => { x.onclick = () => removePhone(d.org, phones.find((p) => p.id === x.dataset.phone)); });
    }
  };
};

PAGES.devices = async () => {
  const [list, orgs, people] = await Promise.all([data.devices(), data.companies(), data.users()]);
  const org = new Map(orgs.map((o) => [o.id, o]));
  const name = new Map(people.map((p) => [`${p.orgId}/${p.id}`, p.name]));
  const rows = () => list.filter((p) => ui.deviceState === 'all' || p.status === ui.deviceState).sort((a, b) => millis(b.lastSeenAt) - millis(a.lastSeenAt));
  const values = (p) => [p.deviceName, name.get(`${p._org}/${p.employeeId}`) || p.employeeId, org.get(p._org)?.companyName || p._org, p.platform];
  return {
    title: 'Devices',
    html: `<div class="head">${seg('state', [['all', 'All'], ['approved', 'Approved'], ['revoked', 'Removed']], ui.deviceState)}<button data-export>Export CSV</button></div><section class="card"><div id="list"></div><div class="row" style="justify-content:center"><button id="more">Load more</button></div></section>`,
    bind: (root) => {
      let shown = 50;
      const draw = () => {
        $('#list', root).innerHTML = table(['Phone', 'Employee', 'Company', 'System', 'Registered', 'Last activity', 'Status', ''], rows().slice(0, shown).map((p) => [`${esc(p.deviceName)}<div><code>${esc(p.id)}</code></div>`, esc(values(p)[1]), companyLink(p._org, values(p)[2]), esc(p.platform), day(p.registeredAt), time(p.lastSeenAt), chip(p.status) + (p.revokedAt ? `<div class="muted small">${day(p.revokedAt)}</div>` : ''), p.status === 'approved' ? `<button class="danger" data-phone="${esc(p._org)}/${esc(p.id)}">Remove</button>` : '']), 'No devices match.');
        $('#more', root).hidden = rows().length <= shown;
        $$('[data-phone]', root).forEach((b) => { b.onclick = () => { const p = list.find((x) => `${x._org}/${x.id}` === b.dataset.phone); removePhone(org.get(p._org), p); }; });
      };
      $$('[data-state]', root).forEach((b) => { b.onclick = () => { ui.deviceState = b.dataset.state; shown = 50; $$('[data-state]', root).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); draw(); }; });
      $('#more', root).onclick = () => { shown += 50; draw(); };
      $('[data-export]', root).onclick = () => exportCsv('devices', ['Phone', 'Employee', 'Company', 'System', 'Device ID', 'Registered', 'Last activity', 'Status'], rows().map((p) => [...values(p), p.id, day(p.registeredAt), time(p.lastSeenAt), p.status]));
      draw();
    }
  };
};

const EXAMPLE_PLANS = [['Starter', 10], ['Professional', 50], ['Business', 150], ['Enterprise', 0]];
async function editPlan(plan) {
  const cfg = await data.settings();
  const got = await ask(plan ? `Edit plan ${plan.name}` : 'Add plan', { ok: 'Save plan', fields: [
    { name: 'name', label: 'Plan name', value: plan?.name, required: true, max: 60 },
    { name: 'employeeLimit', label: 'Employee limit (0 = custom)', type: 'number', value: plan?.employeeLimit ?? 10, max: 100000, required: true },
    { name: 'months', label: 'Duration in months', type: 'number', value: plan?.months ?? 1, min: 1, max: 60, required: true },
    { name: 'price', label: `Price (${cfg.currency || 'EGP'})`, type: 'number', value: plan?.price ?? '', step: '0.01', required: true },
    { name: 'active', label: 'Offer this plan', type: 'checkbox', value: plan ? plan.active : true }
  ] });
  if (!got) return;
  if (got.name.trim().length < 2) return toast('The plan name needs at least 2 characters.');
  run(() => data.savePlan(plan, { name: got.name.trim(), employeeLimit: Number(got.employeeLimit), months: Number(got.months), price: Number(got.price), active: got.active === 'on' }));
}

PAGES.subscriptions = async () => {
  const [orgs, plans, cfg, pays] = await Promise.all([data.companies(), data.plans(), data.settings(), data.payments()]);
  const due = attention(orgs).filter((x) => x.kind === 'Renewal due' || x.kind === 'Trial ending');
  const tabs = [['all', 'All'], ['paid', 'Active'], ['trial', 'Trial'], ['expired', 'Expired'], ['suspended', 'Suspended']];
  const rows = () => orgs.filter((o) => ui.subTab === 'all' || status(o).key === ui.subTab);
  return {
    title: 'Subscriptions',
    html: `<div class="kpis">${tabs.slice(1).map(([k, v]) => kpi(v, orgs.filter((o) => status(o).key === k).length, 'companies')).join('')}</div>
      ${card('Upcoming renewals and reminders', table(['Company', 'Ends', 'Left', 'Remind', ''], due.map((x) => [companyLink(x.o.id, x.o.companyName), day(x.s.end), `${x.s.days} days`, reminderButtons(x), `<button data-pay="${esc(x.o.id)}">Register payment</button>`]), 'No renewals are due.'), '<span class="muted small">Automatic emails also go out 7 and 3 days before.</span>')}
      <section class="card"><div class="head"><h2>All subscriptions</h2>${seg('tab', tabs, ui.subTab)}</div><div id="list"></div></section>
      ${card('Subscription plans', table(['Plan', 'Employee limit', 'Duration', 'Price', 'Status', ''], plans.sort((a, b) => a.price - b.price).map((p) => [esc(p.name), p.employeeLimit || 'Custom', `${p.months} month(s)`, `${num(p.price)} ${esc(cfg.currency || 'EGP')}`, chip(p.active ? 'active' : 'inactive'), `<button data-plan="${esc(p.id)}">Edit</button>`]), 'No plans yet. Add your own, or start from the examples.'),
        `<span class="row">${plans.length ? '' : '<button data-examples>Add the 4 example plans</button>'}<button class="primary" data-plan="">Add plan</button></span>`)}`,
    bind: (root) => {
      const draw = () => {
        $('#list', root).innerHTML = table(['Company', 'Status', 'Plan', 'Ends', 'Payments', ''], rows().map((o) => [companyLink(o.id, o.companyName), chip(status(o).key), esc(o.planName || '—'), day(status(o).end), pays.filter((p) => p.orgId === o.id && !p.voided).length, `<button data-pay="${esc(o.id)}">Register payment</button>`]), 'No subscriptions here.');
        pay($('#list', root));
      };
      const pay = (where) => $$('[data-pay]', where).forEach((b) => { b.onclick = () => activate(orgs.find((o) => o.id === b.dataset.pay)); });
      $$('[data-tab]', root).forEach((b) => { b.onclick = () => { ui.subTab = b.dataset.tab; $$('[data-tab]', root).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); draw(); }; });
      pay(root); draw();
      $$('[data-plan]', root).forEach((b) => { b.onclick = () => editPlan(plans.find((p) => p.id === b.dataset.plan)); });
      const ex = $('[data-examples]', root);
      if (ex) ex.onclick = async () => {
        if (!await ask('Add example plans?', { text: 'Starter (10), Professional (50), Business (150) and Enterprise (custom), monthly. Their price is 0 until you edit it.', ok: 'Add' })) return;
        run(async () => { for (const [name, employeeLimit] of EXAMPLE_PLANS) await data.savePlan(null, { name, employeeLimit, months: 1, price: 0, active: true }); });
      };
      bindReminders(root, orgs);
    }
  };
};

PAGES.payments = async () => {
  const [pays, orgs] = await Promise.all([data.payments(), data.companies()]);
  const months = new Map();
  pays.filter((p) => !p.voided).forEach((p) => {
    const month = new Date(millis(p.paidAt)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const r = months.get(month + p.currency) || { month, currency: p.currency, count: 0, total: 0, companies: new Set() };
    r.count++; r.total += p.amount; r.companies.add(p.orgId); months.set(month + p.currency, r);
  });
  const report = [...months.values()];
  return {
    title: 'Payments & Invoices',
    html: `<div class="head"><span class="muted">Every payment you recorded. Add one from Subscriptions or a company’s page.</span><span class="row"><input id="q" type="search" placeholder="Company, invoice or reference" aria-label="Search payments"><button data-export>Export CSV</button></span></div><section class="card"><div id="list"></div></section>
      ${card('Monthly revenue report', table(['Month', 'Payments', 'Companies', 'Total'], report.map((r) => [esc(r.month), r.count, r.companies.size, `${num(r.total)} ${esc(r.currency)}`]), 'No payments to report yet.'), '<button data-report>Export report (CSV)</button>')}`,
    bind: (root) => {
      $('[data-report]', root).onclick = () => exportCsv('revenue-report', ['Month', 'Payments', 'Companies', 'Total', 'Currency'], report.map((r) => [r.month, r.count, r.companies.size, r.total, r.currency]));
      let q = '';
      const rows = () => pays.filter((p) => !q || [p.companyName, p.reference, invoiceNo(p), p.method].join(' ').toLowerCase().includes(q));
      const draw = () => { $('#list', root).innerHTML = paymentTable(rows(), true); bindPayments($('#list', root), pays, orgs); };
      $('#q', root).oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
      $('[data-export]', root).onclick = () => exportCsv('payments', ['Invoice', 'Date', 'Company', 'Amount', 'Currency', 'Plan', 'Months', 'From', 'To', 'Method', 'Reference', 'Voided'], rows().map((p) => [invoiceNo(p), day(p.paidAt), p.companyName, p.amount, p.currency, p.planName, p.months, day(p.periodStart), day(p.periodEnd), p.method, p.reference, p.voided ? 'yes' : '']));
      draw();
    }
  };
};

PAGES.notifications = async () => {
  const orgs = await data.companies();
  const list = attention(orgs);
  return {
    title: 'Notifications',
    html: card('What needs attention', table(['Type', 'Company', 'Details', 'Remind'], list.map((x) => [chip(x.kind === 'Expired' || x.kind === 'Over plan limit' ? 'expired' : 'trial').replace(/>[^<]*</, `>${esc(x.kind)}<`), companyLink(x.o.id, x.o.companyName), esc(x.text), reminderButtons(x)]), 'All good. Nothing needs attention.')),
    bind: (root) => bindReminders(root, orgs)
  };
};

PAGES.audit = async () => {
  const first = await data.logPage();
  const values = (v) => Object.entries(v || {}).map(([k, x]) => `${k}: ${x}`).join(', ');
  return {
    title: 'Audit Logs',
    html: `<div class="head"><span class="muted">Records cannot be edited or deleted.</span><button data-export>Export all (CSV)</button></div><section class="card"><div id="list"></div><div class="row" style="justify-content:center"><button id="more">Load more</button></div></section>`,
    bind: (root) => {
      let rows = first.rows, cursor = first.cursor, done = first.done;
      const draw = () => {
        $('#list', root).innerHTML = table(['When', 'Who', 'Action', 'Target', 'Before → after', 'Reason'], rows.map((l) => [time(l.at), `<span class="small">${esc(l.actorEmail)}<br>${esc(l.actorRole || '')}</span>`, `<span class="chip">${esc(l.action)}</span><div class="small">${esc(l.details)}</div>`, `${esc(l.targetType || '')}<div><code>${esc(l.target)}</code></div>`, values(l.before) || values(l.after) ? `<span class="small">${esc(values(l.before) || '—')} → ${esc(values(l.after) || '—')}</span>` : '—', esc(l.reason || '—')]), 'No changes recorded yet.');
        $('#more', root).hidden = done;
      };
      $('#more', root).onclick = async () => { try { const next = await data.logPage(cursor); rows = rows.concat(next.rows); cursor = next.cursor; done = next.done; draw(); } catch (err) { toast(friendly(err)); } };
      $('[data-export]', root).onclick = async () => { try { exportCsv('audit', ['When', 'Who', 'Role', 'Action', 'Type', 'Target', 'Details', 'Reason', 'Before', 'After'], (await data.allLogs()).map((l) => [time(l.at), l.actorEmail, l.actorRole, l.action, l.targetType, l.target, l.details, l.reason, values(l.before), values(l.after)])); } catch (err) { toast(friendly(err)); } };
      draw();
    }
  };
};

PAGES.settings = async () => {
  data.forget('settings');
  const s = await data.settings();
  const field = (name, label, value, attrs) => `<label class="field">${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
  return {
    title: 'Platform Settings',
    html: card('', `<form id="platform" class="form">${field('trialDays', 'Trial days', s.trialDays ?? 30, 'type="number" min="1" max="365" required')}${field('deviceLimit', 'Default employee phone limit', s.deviceLimit ?? 25, 'type="number" min="0" max="100000" required')}
      ${field('currency', 'Currency for prices and payments (3 letters)', s.currency || 'EGP', 'required pattern="[A-Za-z]{3}" maxlength="3"')}${field('supportContact', 'Contact shown on the locked screen', s.supportContact || '', 'maxlength="120"')}
      <label class="check"><input name="maintenance" type="checkbox" ${s.maintenance ? 'checked' : ''}> Maintenance mode (closes every company’s data)</label><div><button class="primary">Save</button></div>
      <p class="muted small">Trial days and the default limit apply to companies that register from now on.</p></form>`),
    bind: (root) => {
      $('#platform', root).onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const next = { trialDays: Number(f.trialDays.value), deviceLimit: Number(f.deviceLimit.value), maintenance: f.maintenance.checked, supportContact: f.supportContact.value.trim(), currency: f.currency.value.toUpperCase(), updatedAt: data.serverTimestamp() };
        let reason = '';
        if (next.maintenance && !s.maintenance) {
          const got = await ask('Turn on maintenance mode?', { text: 'It closes the data of ALL registered companies.', ok: 'Turn on', danger: true, fields: [reasonField] });
          if (!got || !await confirmIdentity()) return;
          reason = got.reason;
        }
        const pick = (x) => ({ trialDays: x.trialDays ?? 30, deviceLimit: x.deviceLimit ?? 25, maintenance: Boolean(x.maintenance), currency: x.currency || 'EGP', supportContact: x.supportContact || '' });
        run(() => data.save({ action: 'change platform settings', target: 'platform', targetType: 'platform', details: `trial ${next.trialDays} days, limit ${next.deviceLimit}, maintenance ${next.maintenance ? 'on' : 'off'}`, reason, before: pick(s), after: pick(next) }, [[data.platformRef(), next]]));
      };
    }
  };
};

PAGES.security = async () => {
  const [cfg, age] = await Promise.all([data.settings(), data.signInAge()]);
  const u = auth.currentUser;
  return {
    title: 'Security & Access',
    html: `<div class="two">${card('Your owner account', `<dl><dt>Email</dt><dd>${esc(u.email)} ${u.emailVerified ? chip('approved').replace('Approved', 'Verified') : chip('expired')}</dd><dt>User ID</dt><dd><code>${esc(u.uid)}</code></dd><dt>Signed in</dt><dd>${Math.round(age / 60000)} minute(s) ago</dd><dt>Sign-in method</dt><dd>${data.usesPassword() ? 'Password' : 'Google'}</dd></dl>
        <div class="row" style="margin-top:12px"><button data-reset>Send password reset to me</button><button data-signout>Sign out</button></div>`)}
      ${card('Platform health', `<dl><dt>Maintenance mode</dt><dd>${cfg.maintenance ? chip('suspended').replace('Suspended', 'On') : chip('active').replace('Active', 'Off')}</dd><dt>Database access</dt><dd>${chip('active').replace('Active', 'Working')}</dd></dl>`)}</div>
      ${card('What the server enforces', `<ul><li>Only an account with the server-set <b>owner</b> claim can use these pages’ data.</li><li>Every change needs its audit record in the same write. Records cannot be edited or deleted.</li><li>Suspend, reactivate, remove phone, block user, void payment and maintenance mode need a sign-in from the last 10 minutes and a reason.</li><li>You can see names and contacts of users, never salaries or attendance.</li></ul>
        <p class="muted small">Not yet in place: App Check and two-step sign-in. Turn on 2-Step Verification on your Google account.</p>`)}`,
    bind: (root) => {
      $('[data-reset]', root).onclick = () => data.resetPassword(u.email).then(() => toast('Reset email sent'), (err) => toast(err.message));
      $('[data-signout]', root).onclick = () => signOut(auth);
    }
  };
};

/* ---------- support chat with company admins ---------- */
let supportThreads = [], stopSupport = null, stopChat = null;
const waiting = (x) => x.lastFrom === 'admin' && millis(x.lastAt) > millis(x.readOwner);
function watchSupport() {
  stopSupport?.();
  let known = null;
  stopSupport = onSnapshot(collection(data.db, 'platformSupport'), (snap) => {
    supportThreads = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => millis(b.lastAt) - millis(a.lastAt));
    const count = supportThreads.filter(waiting).length;
    const badge = $('a[href="#/support"] .badge');
    if (badge) { badge.textContent = count; badge.hidden = !count; }
    if (known !== null && count > known) toast('New support message');
    known = count;
    drawSupportList();
  }, (err) => console.warn('Support', err));
}
function drawSupportList() {
  const list = $('#threads');
  if (list) list.innerHTML = table(['Company', 'Last message', 'When'], supportThreads.map((x) => [`<a href="#/support/${encodeURIComponent(x.id)}">${esc(x.companyName || x.id)}</a>${waiting(x) ? ' <span class="chip pending">new</span>' : ''}`, esc(x.lastText || ''), time(x.lastAt)]), 'No messages yet.');
}
PAGES.support = async ([id]) => {
  const orgs = await data.companies();
  const org = orgs.find((o) => o.id === id);
  if (id) {
    if (!org) throw new Error('This company was not found.');
    return {
      title: `Support · ${org.companyName}`, crumbs: [['#/support', 'Support Chat'], [null, org.companyName]],
      html: card('', '<div id="chat" style="display:flex;flex-direction:column;height:62vh"></div>'),
      bind: (root) => {
        stopChat = chat($('#chat', root), {
          db: data.db, path: ['platformSupport', id], from: 'owner', senderId: auth.currentUser.uid, name: 'WorkTrack support',
          canWrite: true, readField: 'readOwner', peerField: 'readAdmin', meta: { companyName: org.companyName }
        });
      }
    };
  }
  return {
    title: 'Support Chat',
    html: `${card('Conversations', '<div id="threads"></div>', `<select id="new-chat" aria-label="Start a conversation"><option value="">Write to a company…</option>${orgs.map((o) => `<option value="${esc(o.id)}">${esc(o.companyName)}</option>`).join('')}</select>`)}
      <p class="muted small">You see only support messages. Chats between a company and its employees are private.</p>`,
    bind: (root) => {
      drawSupportList();
      $('#new-chat', root).onchange = (e) => { if (e.target.value) location.hash = '#/support/' + encodeURIComponent(e.target.value); };
    }
  };
};

/* ---------- drawing, navigation and global search ---------- */
function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $$('.kpi b', root).forEach((el) => {
    const node = el.firstChild;
    const end = node?.nodeType === 3 && /^\d[\d,]*\s*$/.test(node.nodeValue) ? Number(node.nodeValue.replace(/[,\s]/g, '')) : 0;
    if (!end) return;
    const final = node.nodeValue, start = performance.now();
    const step = (t) => { const k = Math.min(1, (t - start) / 600); node.nodeValue = k < 1 ? `${num(Math.round(end * (1 - (1 - k) ** 3)))} ` : final; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
let ticket = 0;
async function render(skeleton = true) {
  const main = $('main');
  if (!main) return;
  const [name = 'dashboard', ...args] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const pageName = PAGES[name] ? name : 'dashboard';
  const mine = ++ticket;
  stopChat?.(); stopChat = null;
  const section = { company: 'companies', user: 'users' }[pageName] || pageName;
  $$('.side a').forEach((a) => { const on = a.getAttribute('href') === '#/' + section; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('.shell').classList.remove('open'); $('.scrim').hidden = true;
  if (skeleton) main.innerHTML = '<div class="skeleton" style="height:40px"></div><div class="skeleton"></div><div class="skeleton" style="height:220px"></div>';
  try {
    const view = await PAGES[pageName](args);
    if (mine !== ticket) return;
    const crumbs = view.crumbs || [[null, view.title]];
    main.innerHTML = `<div class="${skeleton ? 'view' : ''}"><nav class="crumbs" aria-label="Breadcrumb"><a href="#/dashboard">Home</a> ${crumbs.map(([href, text]) => `› ${href ? `<a href="${href}">${esc(text)}</a>` : `<span>${esc(text)}</span>`}`).join(' ')}</nav><div class="head"><h1>${esc(view.title)}</h1></div>${view.html}</div>`;
    view.bind?.(main);
    if (skeleton) countUp(main);
    const badge = $('a[href="#/notifications"] .badge');
    data.companies().then((orgs) => { const n = attention(orgs).length; badge.textContent = n; badge.hidden = !n; }, () => {});
  } catch (err) {
    if (mine !== ticket) return;
    console.error(err);
    main.innerHTML = `<div class="card">${empty('This page could not be loaded.', friendly(err))}<div class="row" style="justify-content:center"><button data-retry>Try again</button></div></div>`;
    $('[data-retry]', main).onclick = () => { data.forget(); render(); };
  }
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

function bindSearch() {
  const input = $('#global'), box = $('.results');
  let timer, n = 0;
  input.oninput = () => {
    clearTimeout(timer);
    const q = input.value.trim().toLowerCase();
    const mine = ++n;
    if (q.length < 2) { box.hidden = true; return; }
    timer = setTimeout(async () => {
      try {
        const [orgs, people, pays, found] = await Promise.all([data.companies(), data.users(), data.payments(), data.searchCompanies(input.value)]);
        if (mine !== n) return;
        const has = (...v) => v.join(' ').toLowerCase().includes(q);
        const companies = new Map(found.map((o) => [o.id, o]));
        orgs.filter((o) => has(o.companyName, o.adminEmail, o.companyEmail, o.companyPhone)).forEach((o) => companies.set(o.id, o));
        const group = (title, items) => items.length ? `<h6>${title}</h6>${items.slice(0, 6).join('')}` : '';
        box.innerHTML = group('Companies', [...companies.values()].map((o) => `<a href="#/company/${encodeURIComponent(o.id)}">${esc(o.companyName)} <span class="muted small">${esc(o.adminEmail)}</span></a>`)) +
          group('Users', people.filter((u) => u.role !== 'Admin' && has(u.name, u.email, u.phone)).map((u) => userLink(u).replace('</a>', ` <span class="muted small">${esc(u.companyName)}</span></a>`))) +
          group('Subscriptions and payments', pays.filter((p) => has(p.companyName, p.reference, invoiceNo(p), p.planName)).map((p) => `<a href="#/company/${encodeURIComponent(p.orgId)}">${esc(invoiceNo(p))} <span class="muted small">${esc(p.companyName)} · ${num(p.amount)} ${esc(p.currency)}</span></a>`)) || empty('No results.');
        box.hidden = false;
      } catch (err) { box.innerHTML = empty('Search failed.', friendly(err)); box.hidden = false; }
    }, 300);
  };
  const close = () => { box.hidden = true; input.value = ''; };
  box.onclick = (e) => { if (e.target.closest('a')) close(); };
  input.onkeydown = (e) => { if (e.key === 'Escape') close(); };
}

function setTheme(name) { document.documentElement.dataset.theme = name; store('wt-owner-theme', name); }
setTheme(store('wt-owner-theme') || 'light');

function renderShell() {
  app.innerHTML = `<div class="shell ${store('wt-owner-mini') === '1' ? 'mini' : ''}"><aside class="side" id="side"><div class="brand"><img src="${ICON}" alt=""><span>WorkTrack Owner</span></div>
      <nav aria-label="Main">${NAV.map(([group, items]) => `<h6>${group}</h6>${items.map(([k, v]) => `<a href="#/${k}" title="${v}">${icon(k)}<span>${v}</span>${['notifications', 'support'].includes(k) ? '<em class="badge" hidden></em>' : ''}</a>`).join('')}`).join('')}</nav>
      <button class="fold">${icon('fold')}<span>Collapse menu</span></button></aside>
    <div style="min-width:0"><header class="top"><button class="burger" aria-label="Open menu" aria-controls="side">${icon('menu')}</button>
      <div class="search"><input id="global" type="search" placeholder="Search companies, users, subscriptions…" aria-label="Search everything" autocomplete="off"><div class="results" hidden></div></div>
      <span class="gap"></span><button id="theme" aria-label="Light or dark mode">◐</button><button id="out">Sign out</button></header><main></main></div></div><div class="scrim" hidden></div>`;
  const shell = $('.shell'), scrim = $('.scrim');
  $('.fold').onclick = () => { shell.classList.toggle('mini'); store('wt-owner-mini', shell.classList.contains('mini') ? '1' : '0'); };
  const drawer = (open) => { shell.classList.toggle('open', open); scrim.hidden = !open; };
  $('.burger').onclick = () => drawer(true);
  scrim.onclick = () => drawer(false);
  onkeydown = (e) => { if (e.key === 'Escape') drawer(false); };
  $('#theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  $('#out').onclick = () => signOut(auth);
  bindSearch();
  watchSupport();
  render();
}

const gate = (html) => { app.innerHTML = `<div class="gatewrap"><div class="card gate"><img src="${ICON}" alt="" width="84" height="84">${html}</div></div>`; };
function renderSignIn() {
  gate(`<h1>Platform Owner</h1><div class="muted small">WorkTrack control centre</div>
    <form id="f" class="form"><input name="email" type="email" placeholder="Email" aria-label="Email" required><input name="password" type="password" placeholder="Password" aria-label="Password" required>
      <button class="primary">Sign in</button><button type="button" id="google">Sign in with Google</button><button type="button" id="forgot">Forgot password</button></form>`);
  const f = $('#f');
  f.onsubmit = async (e) => { e.preventDefault(); try { await signInWithEmailAndPassword(auth, f.email.value.trim(), f.password.value); } catch (err) { toast(err.message); } };
  $('#google').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch((err) => toast(err.message));
  $('#forgot').onclick = async () => {
    if (!f.email.value) return toast('Type your email first.');
    try { await data.resetPassword(f.email.value.trim()); toast('If this account exists, a reset email was sent.'); } catch (err) { toast(err.message); }
  };
}
function renderNotOwner(user) {
  gate(`<h1>Access denied</h1><div>${esc(user.email)} is not the Platform Owner.</div>
    <div class="muted small">If this is your account: copy this User UID, run the GitHub action <b>Set platform owner</b> with it, then sign out and in again.</div><div><code>${esc(user.uid)}</code></div>
    ${user.emailVerified ? '' : '<div>Your email is not verified yet.</div><button id="verify">Send verification email</button>'}<button id="out" class="primary">Sign out</button>`);
  $('#out').onclick = () => signOut(auth);
  const v = $('#verify');
  if (v) v.onclick = () => sendEmailVerification(user).then(() => toast('Sent. Open the link, then sign out and in.'), (err) => toast(err.message));
}

const splashDone = () => { const s = $('#splash'); if (!s) return; setTimeout(() => { s.classList.add('gone'); setTimeout(() => s.remove(), 500); }, Math.max(0, 900 - performance.now())); };
onAuthStateChanged(auth, async (user) => {
  data.forget(); ticket++;
  stopSupport?.(); stopSupport = null; stopChat?.(); stopChat = null;
  $$('dialog').forEach((d) => d.remove());
  if (!user) { renderSignIn(); return splashDone(); }
  try {
    const token = await user.getIdTokenResult(true);
    if (token.claims.owner === true && user.emailVerified) renderShell(); else renderNotOwner(user);
  } catch (err) { toast(err.message); renderNotOwner(user); }
  splashDone();
});
