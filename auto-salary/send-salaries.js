// Emails every employee their salary for last month. Run by GitHub Actions.
// Secrets come from the environment. Never write them in this file.
process.env.TZ = 'Africa/Cairo';
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');

const toDate = (ts) => (ts && typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts));
const pad = (n) => String(n).padStart(2, '0');
const monthOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

// Same rules as the app: pair in/out in time order, a shift belongs to its clock-in month
function monthHours(logs, month) {
  let openIn = null;
  let total = 0;
  for (const log of [...logs].sort((a, b) => toDate(a.timestamp) - toDate(b.timestamp))) {
    if (log.type === 'in') openIn = log;
    else if (log.type === 'out' && openIn) {
      if (monthOf(toDate(openIn.timestamp)) === month) total += Math.max(0, toDate(log.timestamp) - toDate(openIn.timestamp)) / 3600000;
      openIn = null;
    }
  }
  return total;
}

async function main() {
  const { FIREBASE_SERVICE_ACCOUNT, GMAIL_USER, GMAIL_APP_PASSWORD, DRY_RUN } = process.env;
  const dryRun = DRY_RUN === 'true';
  if (!FIREBASE_SERVICE_ACCOUNT || !GMAIL_USER || !GMAIL_APP_PASSWORD) throw new Error('A secret is missing');

  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT)) });
  const db = admin.firestore();
  const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });

  const now = new Date();
  const month = monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const rows = async (name) => (await db.collection(name).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const [employees, attendance, advances] = await Promise.all([rows('employees'), rows('attendance'), rows('advances')]);
  const company = (await db.doc('settings/company').get()).data() || {};
  const sentRef = db.doc('settings/kiosk');
  const sent = (await sentRef.get()).data()?.salarySent?.[month] || {};
  const currency = company.currency || 'EGP';
  const companyName = company.companyName || 'WorkTrack';

  let count = 0;
  const noEmail = [];
  const failed = [];
  for (const emp of employees) {
    const logs = attendance.filter((l) => l.employeeUid === emp.id);
    const hours = monthHours(logs, month);
    const advance = advances.filter((a) => a.employeeUid === emp.id && a.month === month).reduce((n, a) => n + Number(a.amount || 0), 0);
    if (sent[emp.id] || (!hours && !advance)) continue;
    if (!emp.email) { noEmail.push(emp.name); continue; }
    const gross = (Number(emp.hourlyRate || 0) * hours) / 26;
    const text = [
      `Hello ${emp.name},`, `Your salary for ${month}:`, `Hours worked: ${hours.toFixed(2)}`,
      `Salary: ${gross.toFixed(2)} ${currency}`, `Advances: ${advance.toFixed(2)} ${currency}`,
      `Net salary: ${(gross - advance).toFixed(2)} ${currency}`, '',
      `مرحبًا ${emp.name}،`, `راتبك عن شهر ${month}:`, `عدد الساعات: ${hours.toFixed(2)}`,
      `الراتب: ${gross.toFixed(2)} ${currency}`, `السلف: ${advance.toFixed(2)} ${currency}`,
      `صافي الراتب: ${(gross - advance).toFixed(2)} ${currency}`, '', companyName
    ].join('\n');
    if (dryRun) { count++; continue; }
    try {
      await mail.sendMail({ from: `"${companyName.replace(/"/g, '')}" <${GMAIL_USER}>`, to: emp.email, subject: `${companyName} - salary ${month}`, text });
      await sentRef.set({ salarySent: { [month]: { [emp.id]: true } } }, { merge: true });
      count++;
    } catch {
      failed.push(emp.name);
    }
  }

  // Tell the admin. Names go only in this email, never in the public GitHub log
  if (dryRun || count || failed.length || (now.getDate() === 1)) {
    await mail.sendMail({
      from: GMAIL_USER, to: GMAIL_USER, subject: `WorkTrack salaries ${month}${dryRun ? ' (test)' : ''}`,
      text: [
        dryRun ? `Test only. Ready to send: ${count}` : `Sent: ${count}`,
        failed.length ? `Failed: ${failed.join(', ')}` : '',
        noEmail.length ? `No email address (send by WhatsApp from the app): ${noEmail.join(', ')}` : ''
      ].filter(Boolean).join('\n')
    });
  }
  console.log(`Done. ${dryRun ? 'Ready' : 'Sent'}: ${count}, failed: ${failed.length}, no email: ${noEmail.length}`);
  if (failed.length) process.exitCode = 1;
}

// Log only the error code: messages can contain private data
main().catch((err) => { console.error('Failed:', err.message === 'A secret is missing' ? err.message : err.code || err.name); process.exit(1); });
