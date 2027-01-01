// Data layer of the Owner page: everything that reads or writes Firebase lives here.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { getFirestore, doc, collection, collectionGroup, getDoc, getDocs, getCountFromServer, query, where, orderBy, limit, startAfter, writeBatch, runTransaction, serverTimestamp, Timestamp, increment } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const fbApp = initializeApp({
  apiKey: 'AIzaSyDb_ZQ7-z11Z5Wec4Fa04B7kNkTgb6o7bM', authDomain: 'work-employer.firebaseapp.com',
  projectId: 'work-employer', appId: '1:232040439123:web:5427ea6d436073c4ab95a6'
});
export const auth = getAuth(fbApp);
export const db = getFirestore(fbApp);
export { Timestamp, serverTimestamp };

export const DAY = 86400000;
export const millis = (v) => v ? (v.toMillis ? v.toMillis() : new Date(v).getTime()) : 0;

// Where a company stands right now (the server rules use the same logic)
export function status(org) {
  const trial = org.subscriptionStatus === 'trial';
  const end = trial ? millis(org.trialEndsAt) || millis(org.trialStartedAt) + org.trialDays * DAY : millis(org.subscriptionEndsAt);
  const days = end ? Math.max(0, Math.ceil((end - Date.now()) / DAY)) : null;
  const expired = Boolean(end) && Date.now() >= end;
  const key = org.status !== 'active' ? 'suspended' : expired ? 'expired' : trial ? 'trial' : 'paid';
  return { key, trial, end, days };
}

// Empty values never count as a match; phones and emails are compared in one common form
export const normEmail = (v) => String(v || '').trim().toLowerCase();
export const normName = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
export function normPhone(v) {
  const digits = String(v || '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).replace(/\D/g, '').replace(/^00/, '').replace(/^20(?=1\d{9}$)/, '').replace(/^0+/, '');
  return digits.length >= 6 ? digits : '';
}
export function duplicates(org, all) {
  const checks = [['companyName', normName], ['companyPhone', normPhone], ['companyEmail', normEmail]];
  return all.filter((o) => o.id !== org.id && checks.some(([field, norm]) => { const a = norm(org[field]); return a !== '' && a === norm(o[field]); }));
}

const row = (d) => ({ id: d.id, ...d.data() });
const parentId = (d) => d.ref.parent.parent.id;

// One page from the server; "cursor" continues where the last page stopped
export async function page(source, filters, size, cursor) {
  const parts = [...filters, ...(cursor ? [startAfter(cursor)] : []), limit(size)];
  const snap = await getDocs(query(source, ...parts));
  return { rows: snap.docs.map((d) => ({ ...row(d), _org: d.ref?.parent?.parent ? parentId(d) : null })), cursor: snap.docs[snap.docs.length - 1] || cursor, done: snap.docs.length < size };
}
async function everything(source, filters = []) {
  let cursor, rows = [], done = false;
  while (!done && rows.length < 20000) {
    const next = await page(source, filters, 500, cursor);
    rows = rows.concat(next.rows); cursor = next.cursor; done = next.done;
  }
  return rows;
}

/* ---------- cache: loaded once, refreshed on demand (no live listener on whole collections) ---------- */
const cache = new Map();
export function forget(...keys) { if (keys.length) keys.forEach((k) => cache.delete(k)); else cache.clear(); }
function cached(key, load, minutes = 5) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < minutes * 60000) return hit.value;
  const value = load().catch((err) => { cache.delete(key); throw err; });
  cache.set(key, { at: Date.now(), value });
  return value;
}
export const companies = () => cached('companies', async () => (await everything(collection(db, 'organizations'))).sort((a, b) => millis(b.createdAt) - millis(a.createdAt)));
export const payments = () => cached('payments', () => everything(collection(db, 'platformPayments'), [orderBy('paidAt', 'desc')]));
export const plans = () => cached('plans', () => everything(collection(db, 'platformPlans')));
export const settings = () => cached('settings', async () => (await getDoc(doc(db, 'platform', 'settings'))).data() || {});
export const totalCompanies = () => cached('total', async () => (await getCountFromServer(collection(db, 'organizations'))).data().count);
export const users = () => cached('users', async () => {
  const [directory, pending, blocked, orgs] = await Promise.all([
    everything(collectionGroup(db, 'directory')), everything(collectionGroup(db, 'applications')), everything(collectionGroup(db, 'blocked')), companies()
  ]);
  const name = new Map(orgs.map((o) => [o.id, o.companyName]));
  const isBlocked = new Set(blocked.filter((b) => b.blocked).map((b) => `${b._org}/${b.id}`));
  const list = directory.map((u) => ({ ...u, orgId: u._org, role: 'Employee', state: isBlocked.has(`${u._org}/${u.id}`) ? 'blocked' : u.active === false ? 'inactive' : 'active' }));
  pending.filter((a) => a.status === 'pending').forEach((a) => list.push({ id: a.id, orgId: a._org, name: a.name, email: a.email, phone: a.phone, jobTitle: a.jobTitle, createdAt: a.createdAt, role: 'Applicant', state: 'pending' }));
  orgs.forEach((o) => list.push({ id: o.id, orgId: o.id, name: o.adminName, email: o.adminEmail, phone: o.adminPhone, jobTitle: 'Company admin', createdAt: o.createdAt, lastSeenAt: o.lastActiveAt, role: 'Admin', state: o.status === 'active' ? 'active' : 'blocked' }));
  return list.map((u) => ({ ...u, companyName: name.get(u.orgId) || u.orgId }));
});
export const devices = () => cached('devices', () => everything(collectionGroup(db, 'employeeDevices')));

// Server-side search using Firestore's indexes: the start of a name, email or phone
export async function searchCompanies(text) {
  const q = text.trim();
  if (!q) return [];
  const forms = [...new Set([q, q.toLowerCase(), q.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())])];
  const runs = [];
  ['companyName', 'adminEmail', 'companyEmail', 'companyPhone'].forEach((field) => forms.forEach((f) =>
    runs.push(page(collection(db, 'organizations'), [where(field, '>=', f), where(field, '<=', f + '\uf8ff')], 20))));
  const found = new Map();
  (await Promise.all(runs)).forEach((r) => r.rows.forEach((o) => found.set(o.id, o)));
  return [...found.values()];
}

// Server-side pages of the company list, optionally narrowed to one status
export async function companyPage(filter, cursor, size = 20) {
  const source = collection(db, 'organizations');
  const narrow = { all: [orderBy('createdAt', 'desc')], suspended: [where('status', '==', 'suspended')], trial: [where('subscriptionStatus', '==', 'trial')], paid: [where('subscriptionStatus', '==', 'active')], expired: [] }[filter];
  let rows = [], done = false;
  while (!done && rows.length < size) {
    const next = await page(source, narrow, size, cursor);
    cursor = next.cursor; done = next.done;
    rows = rows.concat(next.rows.filter((o) => filter === 'all' || status(o).key === filter));
  }
  return { rows, cursor, done };
}

export async function companyDetail(id) {
  const [snap, phones, people, paid, logs, activity] = await Promise.all([
    getDoc(doc(db, 'organizations', id)),
    everything(collection(db, 'organizations', id, 'employeeDevices')),
    everything(collection(db, 'organizations', id, 'directory')),
    everything(collection(db, 'platformPayments'), [where('orgId', '==', id)]),
    everything(collection(db, 'platformLogs'), [where('target', '==', id)]),
    everything(collection(db, 'organizations', id, 'activity'))
  ]);
  if (!snap.exists()) throw new Error('This company does not exist.');
  const newest = (field) => (a, b) => millis(b[field]) - millis(a[field]);
  return { org: { id, ...snap.data() }, phones: phones.sort(newest('registeredAt')), people, payments: paid.sort(newest('paidAt')), logs: logs.sort(newest('at')), activity };
}

/* ---------- writes: every one is saved together with its audit record ---------- */
function auditRecord({ action, target, targetType, details = '', reason = '', before = {}, after = {} }) {
  return { actorUid: auth.currentUser.uid, actorEmail: auth.currentUser.email, actorRole: 'platform_owner', at: serverTimestamp(), action, target, targetType, details: details.slice(0, 1000), reason: reason.slice(0, 300), before, after };
}
const newRef = (name) => doc(collection(db, name));

// writes: [[ref, data]] – "lastLogId" is added so the server can check the audit record
export async function save(audit, writes = []) {
  const batch = writeBatch(db);
  const log = newRef('platformLogs');
  batch.set(log, auditRecord(audit));
  writes.forEach(([ref, data]) => batch.set(ref, { ...data, lastLogId: log.id }, { merge: true }));
  await batch.commit();
  forget();
}
export const orgRef = (id) => doc(db, 'organizations', id);
export const platformRef = () => doc(db, 'platform', 'settings');

export function changeOrg(org, action, data, { details = '', reason = '' } = {}) {
  const before = {}, after = {};
  Object.keys(data).forEach((k) => { if (!k.endsWith('At')) { before[k] = org[k] ?? null; after[k] = data[k]; } else { before[k] = org[k] ? new Date(millis(org[k])).toISOString() : null; } });
  return save({ action, target: org.id, targetType: 'company', details: `${org.companyName}: ${details}`, reason, before, after }, [[orgRef(org.id), data]]);
}

export async function registerPayment(org, { plan, months, amount, currency, method, reference, note, deviceLimit }) {
  const s = status(org);
  const start = new Date(!s.trial && s.end > Date.now() ? s.end : Date.now());
  const end = new Date(start); end.setMonth(end.getMonth() + months);
  const payment = newRef('platformPayments');
  const orgData = { subscriptionStatus: 'active', activatedAt: serverTimestamp(), subscriptionEndsAt: Timestamp.fromDate(end) };
  if (plan) Object.assign(orgData, { planId: plan.id, planName: plan.name, employeeLimit: plan.employeeLimit });
  if (deviceLimit != null) orgData.employeeDeviceLimit = deviceLimit;
  await save({ action: 'register payment', target: org.id, targetType: 'company', details: `${org.companyName}: ${amount} ${currency}, ${months} month(s), ${method} ${reference}`, reason: note,
    before: { subscriptionStatus: org.subscriptionStatus, planName: org.planName || null }, after: { subscriptionStatus: 'active', planName: plan?.name || org.planName || null } }, [
    [orgRef(org.id), orgData],
    [payment, { orgId: org.id, companyName: org.companyName, planId: plan?.id || '', planName: plan?.name || '', amount, currency, months, method, reference, note, paidAt: serverTimestamp(), periodStart: Timestamp.fromDate(start), periodEnd: Timestamp.fromDate(end), recordedBy: auth.currentUser.email, voided: false }]
  ]);
}

export function voidPayment(p, reason) {
  return save({ action: 'void payment', target: p.orgId, targetType: 'payment', details: `${p.companyName}: ${p.amount} ${p.currency}`, reason, before: { voided: false }, after: { voided: true } }, [[doc(db, 'platformPayments', p.id), { voided: true }]]);
}

export function savePlan(plan, data) {
  const ref = plan ? doc(db, 'platformPlans', plan.id) : newRef('platformPlans');
  return save({ action: plan ? 'edit plan' : 'add plan', target: ref.id, targetType: 'plan', details: `${data.name}: ${data.price}, ${data.employeeLimit} employees, ${data.months} month(s)${data.active ? '' : ', archived'}`, before: plan ? { name: plan.name, price: plan.price, employeeLimit: plan.employeeLimit, active: plan.active } : {}, after: data }, [[ref, data]]);
}

// A transaction, so a phone can go from approved to removed only once
export async function revokePhone(orgId, companyName, deviceId, reason) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'organizations', orgId, 'employeeDevices', deviceId);
    const current = (await tx.get(ref)).data();
    if (current?.status !== 'approved') throw new Error('This phone was already removed.');
    const log = newRef('platformLogs');
    tx.set(log, auditRecord({ action: 'remove employee phone', target: orgId, targetType: 'device', details: `${companyName}: ${current.deviceName} (${deviceId})`, reason, before: { status: 'approved' }, after: { status: 'revoked' } }));
    tx.update(ref, { status: 'revoked', revokedAt: serverTimestamp(), lastLogId: log.id });
    tx.set(doc(db, 'organizations', orgId, 'counters', 'devices'), { approved: increment(-1), lastDeviceId: deviceId }, { merge: true });
  });
  forget();
}

export async function blockUser(user, blocked, reason) {
  await save({ action: blocked ? 'block user' : 'unblock user', target: user.orgId, targetType: 'user', details: `${user.companyName}: ${user.name} (${user.id})`, reason, before: { blocked: !blocked }, after: { blocked } },
    [[doc(db, 'organizations', user.orgId, 'blocked', user.id), { blocked }]]);
  if (!blocked) return;
  const phones = await everything(collection(db, 'organizations', user.orgId, 'employeeDevices'));
  for (const p of phones.filter((d) => d.employeeId === user.id && d.status === 'approved')) await revokePhone(user.orgId, user.companyName, p.id, reason);
}

export const logPage = (cursor) => page(collection(db, 'platformLogs'), [orderBy('at', 'desc')], 50, cursor);
export const allLogs = () => everything(collection(db, 'platformLogs'), [orderBy('at', 'desc')]);

/* ---------- sign-in checks ---------- */
export const usesPassword = () => (auth.currentUser.providerData || []).some((p) => p.providerId === 'password');
export async function signInAge() {
  const token = await auth.currentUser.getIdTokenResult();
  return Date.now() - new Date(token.authTime).getTime();
}
export async function confirmIdentity(password) {
  if (password != null) await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, password));
  else await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider());
  await auth.currentUser.getIdToken(true);
}
export const resetPassword = (email) => sendPasswordResetEmail(auth, email);
