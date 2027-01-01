// Emails company admins 7 days and 3 days before the trial ends (day 23 and day 27 of 30).
// The repository is public, so nothing about companies or people is printed in the log.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });

let sent = 0, failed = 0;
const orgs = await db.collection('organizations').where('subscriptionStatus', '==', 'trial').get();
for (const snap of orgs.docs) {
  const o = snap.data();
  const end = o.trialEndsAt ? o.trialEndsAt.toMillis() : o.trialStartedAt.toMillis() + o.trialDays * 864e5;
  const days = Math.ceil((end - Date.now()) / 864e5);
  if (o.status !== 'active' || (days !== 7 && days !== 3)) continue;
  try {
    await mail.sendMail({
      from: `WorkTrack <${process.env.GMAIL_USER}>`,
      to: o.adminEmail,
      subject: `Your WorkTrack trial ends in ${days} days / تنتهي الفترة التجريبية خلال ${days} أيام`,
      text: `Hello ${o.adminName},\n\nThe free trial for ${o.companyName} ends in ${days} days. Your data is kept. Contact us to activate your subscription.\n\nمرحباً ${o.adminName}،\nتنتهي الفترة التجريبية لشركة ${o.companyName} خلال ${days} أيام. بياناتك محفوظة. تواصل معنا لتفعيل الاشتراك.`
    });
    sent++;
  } catch {
    failed++;
  }
}
// Paid subscriptions: the same reminder 7 and 3 days before they end
const paid = await db.collection('organizations').where('subscriptionStatus', '==', 'active').get();
for (const snap of paid.docs) {
  const o = snap.data();
  if (o.status !== 'active' || !o.subscriptionEndsAt) continue;
  const days = Math.ceil((o.subscriptionEndsAt.toMillis() - Date.now()) / 864e5);
  if (days !== 7 && days !== 3) continue;
  try {
    await mail.sendMail({
      from: `WorkTrack <${process.env.GMAIL_USER}>`,
      to: o.adminEmail,
      subject: `Your WorkTrack subscription ends in ${days} days / ينتهي اشتراكك خلال ${days} أيام`,
      text: `Hello ${o.adminName},\n\nThe subscription for ${o.companyName} ends in ${days} days. Contact us to renew it.\n\nمرحباً ${o.adminName}،\nينتهي اشتراك شركة ${o.companyName} خلال ${days} أيام. تواصل معنا للتجديد.`
    });
    sent++;
  } catch {
    failed++;
  }
}
console.log(`Reminders sent: ${sent}, failed: ${failed}`);
if (failed) process.exit(1);
