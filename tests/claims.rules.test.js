import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDoc, getDocs, updateDoc, writeBatch, collection } from 'firebase/firestore';
import { beforeAll, afterAll, beforeEach, test } from 'vitest';

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'wildlocate-test-claims', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(() => env.cleanup());

const SID = '24-7913-905';
const claim = { claimId: 'CL-2026-00001', itemId: 'IT-1', claimantName: 'A', claimantStudentId: SID, claimantEmail: 'a@b.co', identifyingDetails: 'x', status: 'Pending' };
const status = { claimId: 'CL-2026-00001', studentId: SID, itemId: 'IT-1', category: 'Bag', building: 'GLE Building', room: 'Room 704', status: 'Pending', adminRemark: '', pickupLocation: '' };

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { role: 'Administrator', isActive: true });
    await setDoc(doc(db, 'publicItems/IT-1'), { itemId: 'IT-1', category: 'Bag', building: 'GLE Building', room: 'Room 704', dateFound: '2026-11-05', status: 'Available' });
    await setDoc(doc(db, 'publicItems/IT-2'), { itemId: 'IT-2', category: 'Keys', building: 'Library', room: 'Lobby', dateFound: '2026-11-05', status: 'Released' });
  });
});
const guest = () => env.authenticatedContext('anon1').firestore();

const submit = (db, itemId = 'IT-1', claimId = 'CL-2026-00001') => {
  const b = writeBatch(db);
  b.set(doc(db, `items/${itemId}/claims/${claimId}`), { ...claim, itemId, claimId });
  b.set(doc(db, `claimStatus/${claimId}_${SID}`), { ...status, itemId, claimId });
  b.set(doc(db, `claimLocks/${itemId}_${SID}`), { claimId });
  b.set(doc(collection(db, 'activityLog')), { action: 'Claim' });
  return b.commit();
};
const seedClaim = (ctx) => {
  const db = ctx.firestore();
  return Promise.all([
    setDoc(doc(db, 'items/IT-1/claims/CL-2026-00001'), claim),
    setDoc(doc(db, `claimStatus/CL-2026-00001_${SID}`), status),
    setDoc(doc(db, `claimLocks/IT-1_${SID}`), { claimId: 'CL-2026-00001' }),
  ]);
};

test('guest claim batch (claim + status + lock + log) succeeds', () => assertSucceeds(submit(guest())));
test('a second pending claim by the same student ID on the same item is refused', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `claimLocks/IT-1_${SID}`), { claimId: 'old' }));
  await assertFails(submit(guest()));
});
test('a claim on an item that is not Available is refused', () => assertFails(submit(guest(), 'IT-2')));
test('guest cannot read the full claim record', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(getDoc(doc(guest(), 'items/IT-1/claims/CL-2026-00001')));
});
test('guest can read a claim status by its exact key', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertSucceeds(getDoc(doc(guest(), `claimStatus/CL-2026-00001_${SID}`)));
});
test('guest cannot list claim statuses', () => assertFails(getDocs(collection(guest(), 'claimStatus'))));
test('guest cannot approve a claim status', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(updateDoc(doc(guest(), `claimStatus/CL-2026-00001_${SID}`), { status: 'Approved' }));
});
test('claim status key must equal claim ID + student ID', () =>
  assertFails(setDoc(doc(guest(), 'claimStatus/wrong-key'), status)));
test('guest can cancel a pending claim (claim + status + lock released)', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  const db = guest();
  const b = writeBatch(db);
  b.update(doc(db, 'items/IT-1/claims/CL-2026-00001'), { status: 'Cancelled' });
  b.update(doc(db, `claimStatus/CL-2026-00001_${SID}`), { status: 'Cancelled' });
  b.delete(doc(db, `claimLocks/IT-1_${SID}`));
  await assertSucceeds(b.commit());
});
