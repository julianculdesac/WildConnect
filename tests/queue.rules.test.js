import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDocs, updateDoc, deleteDoc, writeBatch, collection, query, where, serverTimestamp } from 'firebase/firestore';
import { beforeAll, afterAll, beforeEach, test } from 'vitest';

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'wildlocate-test-queue', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(() => env.cleanup());

const SID = '24-7913-905';
const pub = { itemId: 'IT-1', category: 'Bag', building: 'GLE Building', room: 'Room 704', dateFound: '2026-11-05', status: 'Available' };
const cs = { claimId: 'C1', studentId: SID, itemId: 'IT-1', category: 'Bag', building: 'GLE Building', room: 'Room 704', status: 'Pending', adminRemark: '', pickupLocation: '' };

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { role: 'Administrator', isActive: true });
    await setDoc(doc(db, 'users/fac1'), { role: 'Faculty', isActive: true });
    await setDoc(doc(db, 'users/fac2'), { role: 'Faculty', isActive: true });
    await setDoc(doc(db, 'publicItems/IT-1'), pub);
    await setDoc(doc(db, 'items/IT-1'), { ...pub, postedBy: 'fac1', description: 'x' });
    await setDoc(doc(db, 'items/IT-1/claims/C1'), { claimId: 'C1', claimantStudentId: SID, status: 'Pending' });
    await setDoc(doc(db, `claimStatus/C1_${SID}`), cs);
    await setDoc(doc(db, `claimLocks/IT-1_${SID}`), { claimId: 'C1' });
  });
});
const admin = () => env.authenticatedContext('admin1').firestore();
const fac = (id = 'fac1') => env.authenticatedContext(id).firestore();

test('administrator can list pending claim statuses', () =>
  assertSucceeds(getDocs(query(collection(admin(), 'claimStatus'), where('status', '==', 'Pending')))));

test('administrator can approve a claim (claim + status + log)', () => {
  const db = admin();
  const b = writeBatch(db);
  b.update(doc(db, 'items/IT-1/claims/C1'), { status: 'Approved', decidedBy: 'admin1' });
  b.update(doc(db, `claimStatus/C1_${SID}`), { status: 'Approved', pickupLocation: 'Campus Security Office' });
  b.set(doc(collection(db, 'activityLog')), { actorId: 'admin1', actorRole: 'Administrator', action: 'Decide', targetType: 'Claim', targetId: 'C1', timestamp: serverTimestamp(), details: 'Approved' });
  return assertSucceeds(b.commit());
});

test('faculty cannot approve a claim status', () => assertFails(updateDoc(doc(fac(), `claimStatus/C1_${SID}`), { status: 'Approved' })));

test('administrator can record a handoff (item Released, lock removed)', () => {
  const db = admin();
  const b = writeBatch(db);
  b.update(doc(db, 'items/IT-1/claims/C1'), { handoffDate: '2026-11-12', handoffNote: 'Student ID shown' });
  b.update(doc(db, `claimStatus/C1_${SID}`), { handoffDate: '2026-11-12' });
  b.update(doc(db, 'items/IT-1'), { status: 'Released' });
  b.update(doc(db, 'publicItems/IT-1'), { status: 'Released' });
  b.delete(doc(db, `claimLocks/IT-1_${SID}`));
  return assertSucceeds(b.commit());
});

test('faculty cannot mark their own item Released', () => assertFails(updateDoc(doc(fac(), 'items/IT-1'), { status: 'Released' })));
test('faculty cannot mark their own public summary Released', () => assertFails(updateDoc(doc(fac(), 'publicItems/IT-1'), { status: 'Released' })));
test('faculty cannot change another faculty member\'s public summary', () => assertFails(updateDoc(doc(fac('fac2'), 'publicItems/IT-1'), { room: 'Room 1' })));
test('faculty can withdraw their own item (Closed on both records)', () => {
  const db = fac();
  const b = writeBatch(db);
  b.update(doc(db, 'items/IT-1'), { status: 'Closed' });
  b.update(doc(db, 'publicItems/IT-1'), { status: 'Closed' });
  return assertSucceeds(b.commit());
});
test('guest cannot delete a claim lock they do not own via the admin path', () => assertFails(deleteDoc(doc(env.unauthenticatedContext().firestore(), `claimLocks/IT-1_${SID}`))));

// ---- Fix 4: Faculty cannot put a finished item back on the Front Page --------------------------------
const setStatus = (status) => env.withSecurityRulesDisabled(async (ctx) => {
  await updateDoc(doc(ctx.firestore(), 'publicItems/IT-1'), { status });
  await updateDoc(doc(ctx.firestore(), 'items/IT-1'), { status });
});
test('FIX 4: faculty cannot reopen a Released item\'s public summary', async () => {
  await setStatus('Released');
  await assertFails(updateDoc(doc(fac(), 'publicItems/IT-1'), { status: 'Available' }));
});
test('FIX 4: faculty cannot reopen a Closed item\'s public summary', async () => {
  await setStatus('Closed');
  await assertFails(updateDoc(doc(fac(), 'publicItems/IT-1'), { status: 'Available' }));
});
test('FIX 4: faculty cannot edit the summary of an item that is no longer Available', async () => {
  await setStatus('Released');
  await assertFails(updateDoc(doc(fac(), 'publicItems/IT-1'), { room: 'Room 1' }));
});
test('FIX 4: faculty can still edit the summary of their own Available item', () =>
  assertSucceeds(updateDoc(doc(fac(), 'publicItems/IT-1'), { room: 'Room 705' })));
test('FIX 4: the Administrator can still reopen an item', async () => {
  await setStatus('Closed');
  await assertSucceeds(updateDoc(doc(admin(), 'publicItems/IT-1'), { status: 'Available' }));
});
