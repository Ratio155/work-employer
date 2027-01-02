// Security tests for firestore.rules. Runs on a local emulator, never on your real data.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, query, where, writeBatch, serverTimestamp, Timestamp, increment, collectionGroup } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-wt',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
});
const as = (uid, extra = {}) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: true, ...extra }).firestore();
const seed = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const ago = (days) => Timestamp.fromMillis(Date.now() - days * 864e5);

const profile = (uid) => ({
  companyName: 'Acme', companyEmail: 'info@acme.com', companyPhone: '0100000000', country: 'Egypt',
  address: 'Cairo street 1', industry: '', companySize: '', adminName: 'Ali', adminPhone: '',
  adminUid: uid, adminEmail: `${uid}@x.com`, status: 'active', subscriptionStatus: 'trial',
  trialStartedAt: serverTimestamp(), createdAt: serverTimestamp(), termsAcceptedAt: serverTimestamp(),
  trialDays: 30, employeeDeviceLimit: 25, activatedAt: null, subscriptionEndsAt: null
});
function register(db, uid, changes = {}) {
  const b = writeBatch(db);
  b.set(doc(db, 'organizations', uid), { ...profile(uid), ...changes });
  b.set(doc(db, 'organizations', uid, 'members', uid), { role: 'company_admin', email: `${uid}@x.com`, createdAt: serverTimestamp() });
  return b.commit();
}
// A complete audit record, as the Owner page writes it
const record = (target, extra = {}) => ({
  actorUid: 'boss', actorEmail: 'boss@x.com', actorRole: 'platform_owner', at: serverTimestamp(),
  action: 'test change', target, targetType: 'company', details: '', reason: 'testing', before: {}, after: {}, ...extra
});
function ownerChange(db, orgId, changes, logId, extra = {}) {
  const b = writeBatch(db);
  const status = changes.status ? { before: { status: changes.status === 'suspended' ? 'active' : 'suspended' }, after: { status: changes.status } } : {};
  b.set(doc(db, 'platformLogs', logId), record(orgId, { ...status, ...extra }));
  b.update(doc(db, 'organizations', orgId), { ...changes, lastLogId: logId });
  return b.commit();
}

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', e.message); }
}

const alice = as('alice'), bob = as('bob'), boss = as('boss', { owner: true, auth_time: Math.floor(Date.now() / 1000) });
// the same owner, but signed in an hour ago
const staleBoss = as('boss', { owner: true, auth_time: Math.floor(Date.now() / 1000) - 3600 });

await test('customer cannot choose a longer trial', () => assertFails(register(alice, 'alice', { trialDays: 999 })));
await test('customer cannot choose a bigger device limit', () => assertFails(register(alice, 'alice', { employeeDeviceLimit: 999 })));
await test('customer cannot register as already paid', () => assertFails(register(alice, 'alice', { subscriptionStatus: 'active' })));
await test('customer cannot back-date or forward-date the trial', () => assertFails(register(alice, 'alice', { trialStartedAt: ago(-100) })));
await test('unverified email cannot register', () => assertFails(register(env.authenticatedContext('eve', { email: 'eve@x.com', email_verified: false }).firestore(), 'eve')));
await test('company A registers', () => assertSucceeds(register(alice, 'alice')));
await test('company B registers', () => assertSucceeds(register(bob, 'bob')));
await test('one company per account', () => assertFails(register(alice, 'alice')));
await test('admin manages own employees', () => assertSucceeds(setDoc(doc(alice, 'organizations/alice/employees/e1'), { name: 'Sam', rate: 10 })));
await test('admin writes attendance, advances, settings', async () => {
  await assertSucceeds(setDoc(doc(alice, 'organizations/alice/attendance/a1'), { employeeUid: 'e1' }));
  await assertSucceeds(setDoc(doc(alice, 'organizations/alice/advances/v1'), { amount: 5 }));
  await assertSucceeds(setDoc(doc(alice, 'organizations/alice/settings/company'), { companyName: 'Acme' }));
  await assertSucceeds(getDocs(collection(alice, 'organizations/alice/employees')));
});
await test('ISOLATION: company B cannot read company A', async () => {
  await assertFails(getDoc(doc(bob, 'organizations/alice')));
  await assertFails(getDoc(doc(bob, 'organizations/alice/employees/e1')));
  await assertFails(getDocs(collection(bob, 'organizations/alice/attendance')));
  await assertFails(getDocs(collection(bob, 'organizations')));
});
await test('ISOLATION: company B cannot write into company A', async () => {
  await assertFails(setDoc(doc(bob, 'organizations/alice/employees/x'), { name: 'x' }));
  await assertFails(setDoc(doc(bob, 'organizations/alice/members/bob'), { role: 'company_admin', email: 'bob@x.com', createdAt: serverTimestamp() }));
});
await test('admin edits own profile', () => assertSucceeds(updateDoc(doc(alice, 'organizations/alice'), { companyName: 'Acme 2', employeeCount: 1, lastActiveAt: serverTimestamp() })));
await test('admin cannot activate or extend himself', async () => {
  await assertFails(updateDoc(doc(alice, 'organizations/alice'), { subscriptionStatus: 'active' }));
  await assertFails(updateDoc(doc(alice, 'organizations/alice'), { trialEndsAt: ago(-999) }));
  await assertFails(updateDoc(doc(alice, 'organizations/alice'), { employeeDeviceLimit: 999 }));
  await assertFails(deleteDoc(doc(alice, 'organizations/alice')));
});
await test('OWNER: a company admin is denied platform pages', async () => {
  await assertFails(getDocs(collection(alice, 'platformLogs')));
  await assertFails(setDoc(doc(alice, 'platform/settings'), { trialDays: 365, deviceLimit: 999, maintenance: false, lastLogId: 'z' }));
  await assertFails(ownerChange(alice, 'alice', { subscriptionStatus: 'active' }, 'l0'));
});
await test('owner lists companies but not their salary data', async () => {
  await assertSucceeds(getDocs(collection(boss, 'organizations')));
  await assertFails(getDocs(collection(boss, 'organizations/alice/employees')));
});
await test('owner change without an audit record is refused', () => assertFails(updateDoc(doc(boss, 'organizations/alice'), { status: 'suspended' })));
await test('audit records cannot be edited or deleted', async () => {
  await assertSucceeds(ownerChange(boss, 'alice', { employeeDeviceLimit: 30 }, 'l1'));
  await assertFails(updateDoc(doc(boss, 'platformLogs/l1'), { action: 'other' }));
  await assertFails(deleteDoc(doc(boss, 'platformLogs/l1')));
});
await test('SUSPEND blocks the company, reactivate restores it', async () => {
  await ownerChange(boss, 'alice', { status: 'suspended' }, 'l2');
  await assertFails(getDoc(doc(alice, 'organizations/alice/employees/e1')));
  await assertSucceeds(getDoc(doc(alice, 'organizations/alice')));
  await ownerChange(boss, 'alice', { status: 'active' }, 'l3');
  await assertSucceeds(getDoc(doc(alice, 'organizations/alice/employees/e1')));
});
await test('TRIAL EXPIRY locks the data', async () => {
  await seed((db) => updateDoc(doc(db, 'organizations/alice'), { trialStartedAt: ago(31) }));
  await assertFails(getDoc(doc(alice, 'organizations/alice/employees/e1')));
  await assertFails(setDoc(doc(alice, 'organizations/alice/attendance/a2'), { employeeUid: 'e1' }));
});
await test('ACTIVATION unlocks and the data is still there', async () => {
  await ownerChange(boss, 'alice', { subscriptionStatus: 'active', activatedAt: serverTimestamp(), subscriptionEndsAt: ago(-30) }, 'l4');
  const snap = await assertSucceeds(getDoc(doc(alice, 'organizations/alice/employees/e1')));
  if (snap.data()?.name !== 'Sam') throw new Error('data lost');
});
await test('paid subscription that ended locks again', async () => {
  await ownerChange(boss, 'alice', { subscriptionEndsAt: ago(1) }, 'l5');
  await assertFails(getDoc(doc(alice, 'organizations/alice/employees/e1')));
});
await test('owner extends a trial', async () => {
  await ownerChange(boss, 'alice', { subscriptionStatus: 'trial', trialEndsAt: ago(-7) }, 'l6');
  await assertSucceeds(getDoc(doc(alice, 'organizations/alice/employees/e1')));
});
await test('maintenance mode closes company data', async () => {
  await seed((db) => setDoc(doc(db, 'platform/settings'), { trialDays: 30, deviceLimit: 25, maintenance: true }));
  await assertFails(getDoc(doc(bob, 'organizations/bob/employees/e1')));
});
await test('your original workspace is protected from new companies', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'admins/omar'), {});
    await setDoc(doc(db, 'employees/o1'), { name: 'Old', email: 'old@x.com' });
    await setDoc(doc(db, 'advances/o2'), { amount: 1 });
  });
  await assertFails(getDoc(doc(bob, 'employees/o1')));
  await assertFails(getDocs(collection(bob, 'advances')));
  await assertFails(setDoc(doc(bob, 'admins/bob'), {}));
  await assertSucceeds(getDoc(doc(as('omar'), 'employees/o1')));
});

// ---------- employee phones ----------
const phone = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const code = (n) => `code-${n}`.padEnd(32, 'x');
const later = () => ago(-1);
const invite = (db, n, employeeId = 'e1', expiresAt = later()) =>
  setDoc(doc(db, 'organizations/carol/invitations', code(n)), { employeeId, expiresAt, usedBy: null, createdAt: serverTimestamp() });
function enroll(db, uid, n, changes = {}, count = true) {
  const b = writeBatch(db);
  b.update(doc(db, 'organizations/carol/invitations', code(n)), { usedBy: uid });
  b.set(doc(db, 'organizations/carol/employeeDevices', uid), { organizationId: 'carol', employeeId: 'e1', userId: uid, deviceName: 'Phone', platform: 'android', status: 'approved', inviteCode: code(n), registeredAt: serverTimestamp(), lastSeenAt: serverTimestamp(), revokedAt: null, ...changes });
  if (count) b.set(doc(db, 'organizations/carol/counters/devices'), { approved: increment(1), lastDeviceId: uid }, { merge: true });
  return b.commit();
}
function revoke(db, uid) {
  const b = writeBatch(db);
  b.update(doc(db, 'organizations/carol/employeeDevices', uid), { status: 'revoked', revokedAt: serverTimestamp() });
  b.set(doc(db, 'organizations/carol/counters/devices'), { approved: increment(-1), lastDeviceId: uid }, { merge: true });
  return b.commit();
}
const carol = as('carol');
await seed((db) => setDoc(doc(db, 'platform/settings'), { trialDays: 30, deviceLimit: 2, maintenance: false }));
await register(carol, 'carol', { employeeDeviceLimit: 2 });
await setDoc(doc(carol, 'organizations/carol/employees/e1'), { name: 'Sam' });
await setDoc(doc(carol, 'organizations/carol/employees/e2'), { name: 'Mona' });
await setDoc(doc(carol, 'organizations/carol/attendance/a1'), { employeeUid: 'e1' });
await setDoc(doc(carol, 'organizations/carol/attendance/a2'), { employeeUid: 'e2' });
await test('admin creates invitations, other companies cannot', async () => {
  for (const n of [1, 2, 3, 4]) await assertSucceeds(invite(carol, n));
  await assertSucceeds(invite(carol, 9, 'e1', ago(-0.00005)));
  await assertFails(invite(bob, 5));
  await assertFails(invite(carol, 6, 'e1', ago(-30)));
});
await test('a phone cannot join without being counted or for another employee', async () => {
  await assertFails(enroll(phone('p1'), 'p1', 1, {}, false));
  await assertFails(enroll(phone('p1'), 'p1', 1, { employeeId: 'e2' }));
});
await test('phone joins with an invitation', () => assertSucceeds(enroll(phone('p1'), 'p1', 1)));
await test('an invitation works only once', () => assertFails(enroll(phone('p2'), 'p2', 1)));
await test('an expired invitation is refused', async () => {
  await new Promise((r) => setTimeout(r, 6000));
  await assertFails(enroll(phone('p2'), 'p2', 9));
});
await test('second phone joins', () => assertSucceeds(enroll(phone('p2'), 'p2', 2)));
await test('DEVICE LIMIT: third phone is refused', () => assertFails(enroll(phone('p3'), 'p3', 3)));
await test('phone sees only its own employee and attendance', async () => {
  const p = phone('p1');
  await assertSucceeds(getDoc(doc(p, 'organizations/carol/employees/e1')));
  await assertSucceeds(getDocs(query(collection(p, 'organizations/carol/attendance'), where('employeeUid', '==', 'e1'))));
  await assertFails(getDoc(doc(p, 'organizations/carol/employees/e2')));
  await assertFails(getDocs(collection(p, 'organizations/carol/attendance')));
  await assertFails(getDocs(collection(p, 'organizations/carol/advances')));
  await assertFails(setDoc(doc(p, 'organizations/carol/attendance/fake'), { employeeUid: 'e1' }));
  await assertFails(getDoc(doc(p, 'organizations/alice/employees/e1')));
  await assertFails(getDoc(doc(p, 'employees/o1')));
});
await test('nobody can lower the counter by hand', () => assertFails(setDoc(doc(carol, 'organizations/carol/counters/devices'), { approved: 0, lastDeviceId: 'p1' })));
await test('REVOKE: removed phone loses access and frees a place', async () => {
  await assertSucceeds(revoke(carol, 'p1'));
  await assertFails(getDoc(doc(phone('p1'), 'organizations/carol/employees/e1')));
  await assertFails(updateDoc(doc(phone('p1'), 'organizations/carol/employeeDevices/p1'), { status: 'approved' }));
  await assertSucceeds(enroll(phone('p3'), 'p3', 3));
});
await test('owner removes a phone, with an audit record', async () => {
  const b = writeBatch(boss);
  b.set(doc(boss, 'platformLogs/r1'), record('carol', { targetType: 'device' }));
  b.update(doc(boss, 'organizations/carol/employeeDevices/p2'), { status: 'revoked', revokedAt: serverTimestamp(), lastLogId: 'r1' });
  b.set(doc(boss, 'organizations/carol/counters/devices'), { approved: increment(-1), lastDeviceId: 'p2' }, { merge: true });
  await assertSucceeds(b.commit());
});

// ---------- employee registration ----------
const key = 'k'.repeat(32);
const request = (db, uid, changes = {}) => setDoc(doc(db, 'organizations/carol/applications', uid), { name: 'New Person', phone: '0100000000', email: '', jobTitle: '', key, status: 'pending', createdAt: serverTimestamp(), ...changes });
await test('applying needs an open link made by the company', async () => {
  await assertFails(request(phone('n1'), 'n1'));
  await assertFails(setDoc(doc(bob, 'organizations/carol/joinKeys', key), { createdAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(carol, 'organizations/carol/joinKeys', key), { createdAt: serverTimestamp() }));
});
await test('an applicant cannot approve himself or set a salary', async () => {
  await assertFails(request(phone('n1'), 'n1', { status: 'approved' }));
  await assertFails(request(phone('n1'), 'n1', { hourlyRate: 500 }));
  await assertSucceeds(request(phone('n1'), 'n1'));
  await assertFails(updateDoc(doc(phone('n1'), 'organizations/carol/applications/n1'), { status: 'approved' }));
});
await test('a pending applicant sees only their own request', async () => {
  await assertSucceeds(getDoc(doc(phone('n1'), 'organizations/carol/applications/n1')));
  await assertFails(getDoc(doc(phone('n2'), 'organizations/carol/applications/n1')));
  await assertFails(getDocs(collection(phone('n1'), 'organizations/carol/applications')));
  await assertFails(getDoc(doc(phone('n1'), 'organizations/carol/employees/e1')));
  await assertFails(getDocs(collection(bob, 'organizations/carol/applications')));
});
await test('admin approves', () => assertSucceeds(updateDoc(doc(carol, 'organizations/carol/applications/n1'), { status: 'approved', employeeId: 'e2', decidedAt: serverTimestamp() })));
await test('a closed link accepts no more requests', async () => {
  await assertFails(request(phone('ph1'), 'ph1', { photo: 'https://example.com/x.jpg' }));
  await assertFails(request(phone('ph1'), 'ph1', { photo: 'data:image/jpeg;base64,' + 'A'.repeat(100001) }));
  await assertSucceeds(request(phone('ph1'), 'ph1', { photo: 'data:image/jpeg;base64,/9j/4AAQ+Sk=' }));
  await deleteDoc(doc(carol, 'organizations/carol/joinKeys', key));
  await assertFails(request(phone('n2'), 'n2'));
});

// ---------- clock in from a phone ----------
await setDoc(doc(carol, 'organizations/carol/locations/shop'), { name: 'Shop', address: '', lat: 30.0444, lng: 31.2357, radius: 100, restrict: true, active: true, departments: [] });
await setDoc(doc(carol, 'organizations/carol/employees/e1'), { name: 'Sam', active: true });
function punch(db, uid, n, changes = {}) {
  const b = writeBatch(db);
  b.set(doc(db, 'organizations/carol/attendance', n), { employeeUid: 'e1', employeeName: 'Sam', type: 'in', timestamp: serverTimestamp(), source: 'phone', deviceId: uid, locationId: 'shop', locationName: 'Shop', lat: 30.0445, lng: 31.2358, accuracy: 12, ...changes });
  b.set(doc(db, 'organizations/carol/punchState/e1'), { at: serverTimestamp(), logId: n });
  return b.commit();
}
await test('GEOFENCE: clock-in far from work is refused', () => assertFails(punch(phone('p3'), 'p3', 'far', { lat: 30.06 })));
await test('a phone cannot fake time, person, or poor GPS', async () => {
  await assertFails(punch(phone('p3'), 'p3', 'x1', { timestamp: ago(1) }));
  await assertFails(punch(phone('p3'), 'p3', 'x2', { employeeUid: 'e2', employeeName: 'Mona' }));
  await assertFails(punch(phone('p3'), 'p3', 'x3', { accuracy: 5000 }));
});
await test('a removed phone cannot clock in', () => assertFails(punch(phone('p1'), 'p1', 'x4')));
await test('clock-in inside the area works', () => assertSucceeds(punch(phone('p3'), 'p3', 'ok1')));
await test('a second punch within a minute is refused', () => assertFails(punch(phone('p3'), 'p3', 'ok2', { type: 'out' })));
await test('a phone cannot edit or delete records, or change locations', async () => {
  await assertFails(updateDoc(doc(phone('p3'), 'organizations/carol/attendance/ok1'), { type: 'out' }));
  await assertFails(deleteDoc(doc(phone('p3'), 'organizations/carol/attendance/ok1')));
  await assertFails(updateDoc(doc(phone('p3'), 'organizations/carol/locations/shop'), { radius: 99999 }));
});

// ---------- live location ----------
const share = (db, uid, employeeId = 'e1') => setDoc(doc(db, 'organizations/carol/liveLocations', employeeId), { lat: 30.0444, lng: 31.2357, accuracy: 10, at: serverTimestamp(), deviceId: uid });
await test('live location is refused while the company has it off', () => assertFails(share(phone('p3'), 'p3')));
await test('a phone shares only its own employee, and only the admin and that phone read it', async () => {
  await setDoc(doc(carol, 'organizations/carol/settings/company'), { liveTracking: true }, { merge: true });
  await assertSucceeds(share(phone('p3'), 'p3'));
  await assertFails(share(phone('p3'), 'p3', 'e2'));
  await assertFails(share(phone('p1'), 'p1'));
  await assertSucceeds(getDocs(collection(carol, 'organizations/carol/liveLocations')));
  await assertFails(getDocs(collection(bob, 'organizations/carol/liveLocations')));
  await assertFails(getDoc(doc(boss, 'organizations/carol/liveLocations/e1')));
  await assertSucceeds(deleteDoc(doc(phone('p3'), 'organizations/carol/liveLocations/e1')));
});

// ---------- leaving the work area ----------
const alertDoc = (db, uid, changes = {}) => setDoc(doc(db, 'organizations/carol/alerts', `al${Math.random()}`), { employeeId: 'e1', employeeName: 'Sam', type: 'left', siteName: 'Shop', distance: 300, lat: 30.05, lng: 31.24, at: serverTimestamp(), deviceId: uid, seen: false, ...changes });
await test('alerts are refused while the company has them off', () => assertFails(alertDoc(phone('p3'), 'p3')));
await test('a phone alerts only about itself; only the admin reads alerts', async () => {
  await setDoc(doc(carol, 'organizations/carol/settings/company'), { exitAlerts: true }, { merge: true });
  await assertSucceeds(alertDoc(phone('p3'), 'p3'));
  await assertFails(alertDoc(phone('p3'), 'p3', { employeeId: 'e2', employeeName: 'Mona' }));
  await assertFails(alertDoc(phone('p1'), 'p1'));
  await assertFails(getDocs(collection(phone('p3'), 'organizations/carol/alerts')));
  await assertFails(getDocs(collection(bob, 'organizations/carol/alerts')));
  await assertSucceeds(getDocs(query(collection(carol, 'organizations/carol/alerts'), where('seen', '==', false))));
});

// ---------- employee Gmail sign-in ----------
await setDoc(doc(carol, 'organizations/carol/employees/e1'), { name: 'Sam', email: 'Sam@x.com', active: true });
const sam = as('sam'), eve = as('eve');
const index = (db, email, employeeId = 'e1') => setDoc(doc(db, `loginEmails/${email}/companies/carol`), { employeeId, companyName: 'Carol Co' });
const ask = (db, uid, changes = {}) => setDoc(doc(db, 'organizations/carol/deviceRequests', uid), { employeeId: 'e1', email: 'sam@x.com', deviceName: 'Sam phone', platform: 'ios', status: 'pending', createdAt: serverTimestamp(), ...changes });
await test('only the admin links a Gmail, and only to the employee who has it', async () => {
  await assertSucceeds(index(carol, 'sam@x.com'));
  await assertFails(index(carol, 'eve@x.com'));
  await assertFails(index(bob, 'sam@x.com'));
});
await test('only the owner of the Gmail can look it up', async () => {
  await assertSucceeds(getDocs(collection(sam, 'loginEmails/sam@x.com/companies')));
  await assertFails(getDocs(collection(eve, 'loginEmails/sam@x.com/companies')));
});
await test('a phone request needs the matching verified Gmail', async () => {
  await assertFails(ask(eve, 'n5'));
  await assertFails(ask(phone('n5'), 'n5'));
  await assertFails(ask(sam, 'n5', { status: 'approved' }));
  await assertSucceeds(ask(sam, 'n5'));
});
await test('the employee cannot approve their own request', async () => {
  await assertFails(updateDoc(doc(phone('n5'), 'organizations/carol/deviceRequests/n5'), { status: 'approved' }));
  await assertSucceeds(updateDoc(doc(carol, 'organizations/carol/deviceRequests/n5'), { status: 'approved', inviteCode: 'z'.repeat(32), decidedAt: serverTimestamp() }));
});
await test('LOG OUT: a phone can remove itself, but not another phone or without freeing its place', async () => {
  const out = (db, uid, count = true) => {
    const b = writeBatch(db);
    b.update(doc(db, 'organizations/carol/employeeDevices', uid), { status: 'revoked', revokedAt: serverTimestamp() });
    if (count) b.set(doc(db, 'organizations/carol/counters/devices'), { approved: increment(-1), lastDeviceId: uid }, { merge: true });
    return b.commit();
  };
  await assertFails(out(phone('eve'), 'p3'));
  await assertFails(out(phone('p3'), 'p3', false));
  await assertSucceeds(out(phone('p3'), 'p3'));
  await assertFails(getDoc(doc(phone('p3'), 'organizations/carol/employees/e1')));
});

// ---------- Owner: sensitive actions and audit records ----------
const logged = (db, logId, target, path, data, extra = {}, merge = false) => {
  const b = writeBatch(db);
  b.set(doc(db, 'platformLogs', logId), record(target, extra));
  b.set(doc(db, path), { ...data, lastLogId: logId }, { merge });
  return b.commit();
};
await test('suspend needs a fresh sign-in, a reason and true values', async () => {
  await assertFails(ownerChange(staleBoss, 'bob', { status: 'suspended' }, 's1'));
  await assertFails(ownerChange(boss, 'bob', { status: 'suspended' }, 's2', { reason: '' }));
  await assertFails(ownerChange(boss, 'bob', { status: 'suspended' }, 's3', { before: { status: 'suspended' } }));
  await assertSucceeds(ownerChange(staleBoss, 'bob', { employeeDeviceLimit: 26 }, 's4'));
});
await test('an audit record cannot name someone else or carry extra fields', async () => {
  await assertFails(ownerChange(boss, 'bob', { employeeDeviceLimit: 27 }, 's5', { actorEmail: 'other@x.com' }));
  await assertFails(ownerChange(boss, 'bob', { employeeDeviceLimit: 27 }, 's6', { extra: 1 }));
});
await test('owner edits company details, but only valid ones', async () => {
  await assertSucceeds(ownerChange(boss, 'bob', { industry: 'Retail', country: 'Egypt' }, 's7'));
  await assertFails(ownerChange(boss, 'bob', { companyName: '' }, 's8'));
  await assertFails(ownerChange(boss, 'bob', { adminEmail: 'x@x.com' }, 's9'));
});
await test('maintenance mode needs a fresh sign-in', async () => {
  const on = { trialDays: 30, deviceLimit: 2, maintenance: true };
  await assertFails(logged(staleBoss, 'm1', 'platform', 'platform/settings', on, { targetType: 'platform' }));
  await assertSucceeds(logged(boss, 'm2', 'platform', 'platform/settings', on, { targetType: 'platform' }));
  await assertSucceeds(logged(boss, 'm3', 'platform', 'platform/settings', { ...on, maintenance: false }, { targetType: 'platform' }));
});

// ---------- plans and payments ----------
const plan = { name: 'Starter', employeeLimit: 10, months: 1, price: 300, active: true };
await test('only the owner manages plans', async () => {
  await assertFails(logged(alice, 'p0', 'plan1', 'platformPlans/plan1', plan, { targetType: 'plan' }));
  await assertFails(logged(boss, 'p1a', 'plan1', 'platformPlans/plan1', { ...plan, price: -1 }, { targetType: 'plan' }));
  await assertFails(setDoc(doc(boss, 'platformPlans/plan1'), { ...plan, lastLogId: 'none' }));
  await assertSucceeds(logged(boss, 'p2a', 'plan1', 'platformPlans/plan1', plan, { targetType: 'plan' }));
  await assertFails(getDocs(collection(alice, 'platformPlans')));
});
const payment = () => ({
  orgId: 'bob', companyName: 'Acme', planId: 'plan1', planName: 'Starter', amount: 300, currency: 'EGP', months: 1, method: 'cash',
  reference: 'R1', note: '', paidAt: serverTimestamp(), periodStart: ago(0), periodEnd: ago(-30), recordedBy: 'boss@x.com', voided: false
});
await test('payments: recorded by the owner only, never edited', async () => {
  await assertFails(logged(bob, 'y0', 'bob', 'platformPayments/pay1', payment()));
  await assertFails(setDoc(doc(boss, 'platformPayments/pay1'), { ...payment(), lastLogId: 'none' }));
  await assertSucceeds(logged(boss, 'y1', 'bob', 'platformPayments/pay1', payment(), { targetType: 'payment' }));
  await assertFails(getDoc(doc(bob, 'platformPayments/pay1')));
  await assertFails(logged(boss, 'y2', 'bob', 'platformPayments/pay1', { amount: 1 }, {}, true));
  await assertFails(deleteDoc(doc(boss, 'platformPayments/pay1')));
});
await test('a payment can be voided once, with a fresh sign-in', async () => {
  await assertFails(logged(staleBoss, 'y3', 'bob', 'platformPayments/pay1', { voided: true }, {}, true));
  await assertSucceeds(logged(boss, 'y4', 'bob', 'platformPayments/pay1', { voided: true }, {}, true));
  await assertFails(logged(boss, 'y5', 'bob', 'platformPayments/pay1', { voided: false }, {}, true));
});

// ---------- user directory and activity ----------
const person = { name: 'Sam', email: 'sam@x.com', phone: '', jobTitle: '', active: true, createdAt: ago(1) };
await test('the directory holds names only, for its company and the owner', async () => {
  await assertSucceeds(setDoc(doc(carol, 'organizations/carol/directory/e1'), person));
  await assertFails(setDoc(doc(carol, 'organizations/carol/directory/e1'), { ...person, rate: 50 }));
  await assertFails(getDocs(collection(bob, 'organizations/carol/directory')));
  await assertSucceeds(getDocs(collectionGroup(boss, 'directory')));
  await assertFails(getDocs(collectionGroup(carol, 'directory')));
  await assertSucceeds(getDocs(collectionGroup(boss, 'employeeDevices')));
  await assertFails(getDocs(collectionGroup(carol, 'employeeDevices')));
  await assertSucceeds(getDocs(collectionGroup(boss, 'applications')));
});
await test('activity is written by the company and read by the owner', async () => {
  await assertSucceeds(setDoc(doc(carol, 'organizations/carol/activity/today'), { at: serverTimestamp() }));
  await assertFails(setDoc(doc(bob, 'organizations/carol/activity/today'), { at: serverTimestamp() }));
  await assertSucceeds(getDocs(collection(boss, 'organizations/carol/activity')));
});

// ---------- blocked users ----------
const block = (db, logId, blocked) => logged(db, logId, 'carol', 'organizations/carol/blocked/e1', { blocked }, { targetType: 'user' });
await test('BLOCK: a blocked user loses phone access until unblocked', async () => {
  await assertSucceeds(enroll(phone('p4'), 'p4', 4));
  await assertSucceeds(getDoc(doc(phone('p4'), 'organizations/carol/employees/e1')));
  await assertFails(block(carol, 'b0', true));
  await assertFails(block(staleBoss, 'b1', true));
  await assertSucceeds(block(boss, 'b2', true));
  await assertFails(getDoc(doc(phone('p4'), 'organizations/carol/employees/e1')));
  await assertSucceeds(block(boss, 'b3', false));
  await assertSucceeds(getDoc(doc(phone('p4'), 'organizations/carol/employees/e1')));
});

// ---------- messages ----------
const msg = (from, senderId, name, extra = {}) => ({ from, senderId, name, text: 'hello', at: serverTimestamp(), ...extra });
const say = (db, threadPath, data, id) => {
  const b = writeBatch(db);
  b.set(doc(db, `${threadPath}/messages/${id}`), data);
  b.set(doc(db, threadPath), { lastAt: serverTimestamp(), lastFrom: data.from, lastText: data.text }, { merge: true });
  return b.commit();
};
const T = 'organizations/carol/threads';
await test('private chat: company admin and that employee only', async () => {
  await assertSucceeds(say(carol, `${T}/e1`, msg('admin', 'carol', 'Carol Co'), 'm1'));
  await assertSucceeds(say(phone('p4'), `${T}/e1`, msg('employee', 'e1', 'Sam'), 'm2'));
  await assertSucceeds(getDocs(collection(phone('p4'), `${T}/e1/messages`)));
  await assertSucceeds(setDoc(doc(phone('p4'), `${T}/e1`), { readUser: serverTimestamp() }, { merge: true }));
  await assertFails(setDoc(doc(phone('p4'), `${T}/e1`), { readAdmin: serverTimestamp() }, { merge: true }));
  await assertFails(say(phone('p4'), `${T}/e2`, msg('employee', 'e1', 'Sam'), 'm3'));
  await assertFails(getDocs(collection(phone('p4'), `${T}/e2/messages`)));
  await assertFails(getDocs(collection(bob, `${T}/e1/messages`)));
  await assertFails(getDocs(collection(boss, `${T}/e1/messages`)));
});
await test('nobody can write as someone else, change a message or send a bad one', async () => {
  await assertFails(say(phone('p4'), `${T}/e1`, msg('admin', 'carol', 'Carol Co'), 'm4'));
  await assertFails(say(phone('p4'), `${T}/e1`, msg('employee', 'e1', 'Boss'), 'm5'));
  await assertFails(say(carol, `${T}/e1`, msg('admin', 'carol', 'Carol Co', { text: 'x'.repeat(2001) }), 'm6'));
  await assertFails(say(carol, `${T}/e1`, msg('admin', 'carol', 'Carol Co', { text: '' }), 'm7'));
  await assertFails(say(carol, `${T}/e1`, msg('admin', 'carol', 'Carol Co', { fileName: 'a', fileType: 'b', fileData: 'http://x' }), 'm8'));
  await assertSucceeds(say(carol, `${T}/e1`, msg('admin', 'carol', 'Carol Co', { fileName: 'a.txt', fileType: 'text/plain', fileData: 'data:text/plain;base64,aGk=' }), 'm9'));
  await assertFails(updateDoc(doc(carol, `${T}/e1/messages/m1`), { text: 'changed' }));
  await assertFails(deleteDoc(doc(phone('p4'), `${T}/e1/messages/m2`)));
  await assertSucceeds(deleteDoc(doc(carol, `${T}/e1/messages/m2`)));
});
await test('announcements are read only for employees; team chat can be turned off', async () => {
  await assertSucceeds(say(carol, `${T}/announcements`, msg('admin', 'carol', 'Carol Co'), 'a1'));
  await assertSucceeds(getDocs(collection(phone('p4'), `${T}/announcements/messages`)));
  await assertFails(say(phone('p4'), `${T}/announcements`, msg('employee', 'e1', 'Sam'), 'a2'));
  await assertSucceeds(say(phone('p4'), `${T}/team`, msg('employee', 'e1', 'Sam'), 't1'));
  await assertSucceeds(setDoc(doc(carol, 'organizations/carol/settings/company'), { teamChat: false }, { merge: true }));
  await assertFails(say(phone('p4'), `${T}/team`, msg('employee', 'e1', 'Sam'), 't2'));
});
await test('support chat: company admin and owner only', async () => {
  const S = 'platformSupport/carol';
  await assertSucceeds(say(carol, S, msg('admin', 'carol', 'Carol Co'), 's1'));
  await assertSucceeds(getDocs(collection(boss, 'platformSupport')));
  await assertSucceeds(say(boss, S, msg('owner', 'boss', 'WorkTrack support'), 's2'));
  await assertFails(say(carol, S, msg('owner', 'carol', 'WorkTrack support'), 's3'));
  await assertFails(getDocs(collection(bob, `${S}/messages`)));
  await assertFails(getDoc(doc(phone('p4'), S)));
  await assertFails(deleteDoc(doc(carol, `${S}/messages/s2`)));
});

// ---------- managers ----------
const C = 'organizations/carol';
const msgM = (id, name) => msg('manager', id, name);
await test('setup: a team for the manager tests', () => seed(async (db) => {
  await setDoc(doc(db, `${C}/employees/e1`), { name: 'Sam', department: 'Sales', active: true }, { merge: true });
  await setDoc(doc(db, `${C}/employees/s2`), { name: 'Tia', department: 'Sales', active: true });
  await setDoc(doc(db, `${C}/employees/o1`), { name: 'Omar', department: 'Ops', active: true });
  for (const [id, department] of [['e1', 'Sales'], ['s2', 'Sales'], ['o1', 'Ops']]) {
    await setDoc(doc(db, `${C}/directory/${id}`), { name: id, department, active: true });
    await setDoc(doc(db, `${C}/payrates/${id}`), { rate: 100 });
    await setDoc(doc(db, `${C}/attendance/m-${id}`), { employeeUid: id, type: 'in', timestamp: ago(1) });
    await setDoc(doc(db, `${C}/advances/m-${id}`), { employeeUid: id, month: '2027-01', amount: 5 });
  }
}));
const sales = { name: 'Sam', allTeam: false, department: 'Sales', payroll: false, locations: false, announce: false };
const att = (db, id) => getDocs(query(collection(db, `${C}/attendance`), where('employeeUid', '==', id)));
const adv = (db, id) => getDocs(query(collection(db, `${C}/advances`), where('employeeUid', '==', id)));
const team = (db) => getDocs(query(collection(db, `${C}/directory`), where('department', '==', 'Sales')));
await test('only the company admin can make a manager', async () => {
  await assertFails(setDoc(doc(phone('p4'), `${C}/managers/e1`), sales));
  await assertFails(team(phone('p4')));
  await assertFails(att(phone('p4'), 's2'));
  await assertFails(setDoc(doc(bob, `${C}/managers/e1`), sales));
  await assertSucceeds(setDoc(doc(carol, `${C}/managers/e1`), sales));
  await assertSucceeds(getDoc(doc(phone('p4'), `${C}/managers/e1`)));
  await assertFails(getDoc(doc(phone('p4'), `${C}/managers/s2`)));
});
await test('a department manager sees only that department, and no salary without permission', async () => {
  await assertSucceeds(team(phone('p4')));
  await assertFails(getDocs(collection(phone('p4'), `${C}/directory`)));
  await assertSucceeds(att(phone('p4'), 's2'));
  await assertFails(att(phone('p4'), 'o1'));
  await assertFails(getDoc(doc(phone('p4'), `${C}/employees/s2`)));
  await assertFails(getDoc(doc(phone('p4'), `${C}/payrates/s2`)));
  await assertFails(adv(phone('p4'), 's2'));
  await assertFails(updateDoc(doc(phone('p4'), `${C}/attendance/m-s2`), { type: 'out' }));
});
await test('salary permission covers the team only, read only', async () => {
  await assertSucceeds(setDoc(doc(carol, `${C}/managers/e1`), { ...sales, payroll: true }));
  await assertSucceeds(getDoc(doc(phone('p4'), `${C}/payrates/s2`)));
  await assertSucceeds(adv(phone('p4'), 's2'));
  await assertFails(getDoc(doc(phone('p4'), `${C}/payrates/o1`)));
  await assertFails(adv(phone('p4'), 'o1'));
  await assertFails(setDoc(doc(phone('p4'), `${C}/payrates/s2`), { rate: 999 }));
});
await test('work places need permission and stay inside the department', async () => {
  const site = { name: 'Shop', address: '', lat: 30, lng: 31, radius: 100, restrict: true, active: true, departments: ['Sales'] };
  await assertFails(setDoc(doc(phone('p4'), `${C}/locations/m1`), site));
  await assertSucceeds(setDoc(doc(carol, `${C}/managers/e1`), { ...sales, locations: true }));
  await assertSucceeds(setDoc(doc(phone('p4'), `${C}/locations/m1`), site));
  await assertSucceeds(updateDoc(doc(phone('p4'), `${C}/locations/m1`), { active: false }));
  await assertFails(setDoc(doc(phone('p4'), `${C}/locations/m2`), { ...site, departments: [] }));
  await assertFails(deleteDoc(doc(phone('p4'), `${C}/locations/m1`)));
});
await test('manager chat is private, and announcements need permission', async () => {
  const T2 = `${C}/managerThreads`;
  await assertSucceeds(say(phone('p4'), `${T2}/s2`, msgM('e1', 'Sam'), 'mm1'));
  await assertFails(say(phone('p4'), `${T2}/o1`, msgM('e1', 'Sam'), 'mm2'));
  await assertFails(say(phone('p4'), `${T2}/s2`, msgM('e1', 'Boss'), 'mm3'));
  await assertFails(getDocs(collection(carol, `${T2}/s2/messages`)));
  await assertFails(say(phone('p4'), `${T}/announcements`, msgM('e1', 'Sam'), 'am1'));
  await assertSucceeds(setDoc(doc(carol, `${C}/managers/e1`), { ...sales, announce: true }));
  await assertSucceeds(say(phone('p4'), `${T}/announcements`, msgM('e1', 'Sam'), 'am2'));
});
await test('removing the manager takes the powers away', async () => {
  await assertSucceeds(deleteDoc(doc(carol, `${C}/managers/e1`)));
  await assertFails(team(phone('p4')));
  await assertFails(att(phone('p4'), 's2'));
});

await env.cleanup();
console.log(failed ? `${failed} test(s) FAILED` : 'All security tests passed');
process.exit(failed ? 1 : 0);
