// Gives ONE account the Platform Owner role. Only someone who can run this repository's workflows can do it.
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const uid = String(process.env.OWNER_UID || '').trim();
const auth = getAuth();
const user = await auth.getUser(uid);
if (!user.emailVerified) throw new Error('Verify this account\'s email first, then run again.');
await auth.setCustomUserClaims(uid, { ...(user.customClaims || {}), owner: true });
console.log('Done. Sign out and sign in again on owner.html.');
