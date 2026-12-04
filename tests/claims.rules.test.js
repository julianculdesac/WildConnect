import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
import { beforeAll, afterAll, beforeEach, test } from 'vitest';

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'wildlocate-test-claims', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(() => env.cleanup());

const SID = '24-7913-905';
const OTHER_SID = '23-2128-950';
const ITEM = 'IT-2026-00001';
const RELEASED_ITEM = 'IT-2026-00002';
const CLAIM = 'CL-2026-00001';
const claim = { claimId: CLAIM, itemId: ITEM, claimantName: 'A', claimantStudentId: SID, claimantEmail: 'a@b.co', identifyingDetails: 'x', status: 'Pending' };
const status = { claimId: CLAIM, studentId: SID, itemId: ITEM, category: 'Bag', building: 'GLE Building', room: 'Room 704', status: 'Pending', adminRemark: '', pickupLocation: '' };

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { role: 'Administrator', isActive: true });
    await setDoc(doc(db, `publicItems/${ITEM}`), { itemId: ITEM, category: 'Bag', building: 'GLE Building', room: 'Room 704', dateFound: '2026-11-05', status: 'Available' });
    await setDoc(doc(db, `publicItems/${RELEASED_ITEM}`), { itemId: RELEASED_ITEM, category: 'Keys', building: 'Library', room: 'Lobby', dateFound: '2026-11-05', status: 'Released' });
  });
});
const guest = (uid = 'anon1') => env.authenticatedContext(uid).firestore();

const guestLog = (action, claimId = CLAIM, studentId = SID) => ({
  actorId: studentId, actorRole: 'Student', action, targetType: 'Claim', targetId: claimId, timestamp: serverTimestamp(), details: '',
});

const submit = (db, itemId = ITEM, claimId = CLAIM, studentId = SID) => {
  const b = writeBatch(db);
  b.set(doc(db, `items/${itemId}/claims/${claimId}`), { ...claim, itemId, claimId, claimantStudentId: studentId });
  b.set(doc(db, `claimStatus/${claimId}_${studentId}`), { ...status, itemId, claimId, studentId });
  b.set(doc(db, `claimLocks/${itemId}_${studentId}`), { claimId, createdAt: serverTimestamp() });
  b.set(doc(collection(db, 'activityLog')), guestLog('Claim', claimId, studentId));
  return b.commit();
};
const seedClaim = (ctx) => {
  const db = ctx.firestore();
  return Promise.all([
    setDoc(doc(db, `items/${ITEM}/claims/${CLAIM}`), claim),
    setDoc(doc(db, `claimStatus/${CLAIM}_${SID}`), status),
    setDoc(doc(db, `claimLocks/${ITEM}_${SID}`), { claimId: CLAIM }),
  ]);
};
const cancelBatch = (db) => {
  const b = writeBatch(db);
  b.update(doc(db, `items/${ITEM}/claims/${CLAIM}`), { status: 'Cancelled' });
  b.update(doc(db, `claimStatus/${CLAIM}_${SID}`), { status: 'Cancelled' });
  b.delete(doc(db, `claimLocks/${ITEM}_${SID}`));
  b.set(doc(collection(db, 'activityLog')), guestLog('Cancel'));
  return b.commit();
};

test('guest claim batch (claim + status + lock + log) succeeds', () => assertSucceeds(submit(guest())));
test('a second pending claim by the same student ID on the same item is refused', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `claimLocks/${ITEM}_${SID}`), { claimId: 'old' }));
  await assertFails(submit(guest()));
});
test('a claim on an item that is not Available is refused', () => assertFails(submit(guest(), RELEASED_ITEM)));
test('guest cannot read the full claim record', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(getDoc(doc(guest(), `items/${ITEM}/claims/${CLAIM}`)));
});
test('guest can read a claim status by its exact key', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertSucceeds(getDoc(doc(guest(), `claimStatus/${CLAIM}_${SID}`)));
});
test('guest cannot list claim statuses', () => assertFails(getDocs(collection(guest(), 'claimStatus'))));
test('guest cannot approve a claim status', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(updateDoc(doc(guest(), `claimStatus/${CLAIM}_${SID}`), { status: 'Approved' }));
});
test('claim status key must equal claim ID + student ID', () =>
  assertFails(setDoc(doc(guest(), 'claimStatus/wrong-key'), status)));
test('guest can cancel a pending claim (claim + status + lock released + log)', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertSucceeds(cancelBatch(guest()));
});

// ---- Fix 1: cancelling the full claim record -------------------------------------------------------------
test('FIX 1: a different guest cannot cancel the full claim record on its own', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(updateDoc(doc(guest('stranger'), `items/${ITEM}/claims/${CLAIM}`), { status: 'Cancelled' }));
});
test('FIX 1: cancelling the claim record without cancelling its status record is refused', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  const db = guest('stranger');
  const b = writeBatch(db);
  b.update(doc(db, `items/${ITEM}/claims/${CLAIM}`), { status: 'Cancelled' });
  b.set(doc(collection(db, 'activityLog')), guestLog('Cancel'));
  await assertFails(b.commit());
});
test('FIX 1: a guest who does not know the student ID cannot cancel (status key cannot be hit)', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  const db = guest('stranger');
  const b = writeBatch(db);
  b.update(doc(db, `items/${ITEM}/claims/${CLAIM}`), { status: 'Cancelled' });
  b.update(doc(db, `claimStatus/${CLAIM}_${OTHER_SID}`), { status: 'Cancelled' }); // wrong student ID: no such document
  await assertFails(b.commit());
});
test('FIX 1: cancellation works from a different device / session (no uid match needed)', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertSucceeds(cancelBatch(guest('another-browser')));
});
test('FIX 1: a claim that is no longer Pending cannot be cancelled', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await seedClaim(ctx);
    await updateDoc(doc(ctx.firestore(), `claimStatus/${CLAIM}_${SID}`), { status: 'Approved' });
    await updateDoc(doc(ctx.firestore(), `items/${ITEM}/claims/${CLAIM}`), { status: 'Approved' });
  });
  await assertFails(cancelBatch(guest()));
});

// ---- Fix 2: claim locks ---------------------------------------------------------------------------------
test('FIX 2: a guest cannot delete someone else\'s lock on its own', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(deleteDoc(doc(guest('stranger'), `claimLocks/${ITEM}_${SID}`)));
});
test('FIX 2: a guest cannot pre-create a lock for a student ID that has no claim', () =>
  assertFails(setDoc(doc(guest(), `claimLocks/${ITEM}_${OTHER_SID}`), { claimId: 'CL-2026-99999', createdAt: serverTimestamp() })));
test('FIX 2: a lock with a malformed key is refused', async () => {
  const db = guest();
  const b = writeBatch(db);
  b.set(doc(db, `items/${ITEM}/claims/${CLAIM}`), claim);
  b.set(doc(db, `claimStatus/${CLAIM}_${SID}`), status);
  b.set(doc(db, `claimLocks/${ITEM}_${SID}`), { claimId: CLAIM, createdAt: serverTimestamp() }); // valid lock...
  b.set(doc(db, 'claimLocks/anything-goes'), { claimId: CLAIM, createdAt: serverTimestamp() }); // ...plus a junk one
  await assertFails(b.commit());
});
test('FIX 2: a claim without its lock is refused (the one-pending-claim rule cannot be skipped)', async () => {
  const db = guest();
  const b = writeBatch(db);
  b.set(doc(db, `items/${ITEM}/claims/${CLAIM}`), claim);
  b.set(doc(db, `claimStatus/${CLAIM}_${SID}`), status);
  b.set(doc(collection(db, 'activityLog')), guestLog('Claim'));
  await assertFails(b.commit());
});
test('FIX 2: a lock cannot point at a claim for a different item', async () => {
  const db = guest();
  const b = writeBatch(db);
  b.set(doc(db, `items/${ITEM}/claims/${CLAIM}`), claim);
  b.set(doc(db, `claimStatus/${CLAIM}_${SID}`), status);
  b.set(doc(db, `claimLocks/${RELEASED_ITEM}_${SID}`), { claimId: CLAIM, createdAt: serverTimestamp() });
  await assertFails(b.commit());
});
test('FIX 2: the Administrator can still delete a lock (reject / handoff)', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertSucceeds(deleteDoc(doc(env.authenticatedContext('admin1').firestore(), `claimLocks/${ITEM}_${SID}`)));
});

// ---- Fix 3: audit log forgery ---------------------------------------------------------------------------
test('FIX 3: a guest cannot write a log entry claiming to be the Administrator', () =>
  assertFails(setDoc(doc(collection(guest(), 'activityLog')), {
    actorId: 'admin1', actorRole: 'Administrator', action: 'Decide', targetType: 'Claim', targetId: CLAIM, timestamp: serverTimestamp(), details: 'Approved',
  })));
test('FIX 3: a guest log entry must point at a claim that exists', () =>
  assertFails(setDoc(doc(collection(guest(), 'activityLog')), guestLog('Claim', 'CL-2026-77777'))));
test('FIX 3: a guest cannot back-date a log entry', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(setDoc(doc(collection(guest(), 'activityLog')), { ...guestLog('Claim'), timestamp: new Date('2020-01-01') }));
});
test('FIX 3: a guest cannot add extra fields to a log entry', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(setDoc(doc(collection(guest(), 'activityLog')), { ...guestLog('Claim'), note: 'hello' }));
});
test('FIX 3: a guest cannot log a staff action', async () => {
  await env.withSecurityRulesDisabled(seedClaim);
  await assertFails(setDoc(doc(collection(guest(), 'activityLog')), { ...guestLog('Handoff'), actorRole: 'Student' }));
});
