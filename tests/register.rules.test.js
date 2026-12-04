import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
import { beforeAll, afterAll, beforeEach, test } from 'vitest';

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'wildlocate-test-register', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users/fac1'), { role: 'Faculty', isActive: true });
    await setDoc(doc(ctx.firestore(), 'users/admin1'), { role: 'Administrator', isActive: true });
    await setDoc(doc(ctx.firestore(), 'users/fac2'), { role: 'Faculty', isActive: false });
  });
});
const fac = () => env.authenticatedContext('fac1').firestore();
const admin = () => env.authenticatedContext('admin1').firestore();
const disabledFac = () => env.authenticatedContext('fac2').firestore();
const student = () => env.authenticatedContext('anon1').firestore();
const summary = { itemId: 'IT-1', category: 'Bag', building: 'GLE Building', room: 'Room 704', dateFound: '2026-11-05', status: 'Available' };
const batchFor = (db, uid, role) => {
  const b = writeBatch(db);
  b.set(doc(db, 'items/IT-1'), { ...summary, description: 'x', claimLocation: 'Campus Security Office', postedBy: uid });
  b.set(doc(db, 'publicItems/IT-1'), summary);
  b.set(doc(collection(db, 'activityLog')), { actorId: uid, actorRole: role, action: 'Register', targetType: 'Item', targetId: 'IT-1', timestamp: serverTimestamp(), details: '' });
  return b.commit();
};

test('faculty registration batch (item + summary + log) succeeds', () => assertSucceeds(batchFor(fac(), 'fac1', 'Faculty')));
test('administrator can also register an item', () => assertSucceeds(batchFor(admin(), 'admin1', 'Administrator')));
test('student cannot register an item', () => assertFails(setDoc(doc(student(), 'items/IT-9'), { ...summary, postedBy: 'anon1' })));
test('disabled faculty account cannot register an item', () => assertFails(setDoc(doc(disabledFac(), 'items/IT-8'), { ...summary, postedBy: 'fac2' })));
test('public summary cannot carry a description', () => assertFails(setDoc(doc(fac(), 'publicItems/IT-1'), { ...summary, description: 'secret' })));
test('public summary cannot carry the claim location', () => assertFails(setDoc(doc(fac(), 'publicItems/IT-1'), { ...summary, claimLocation: 'Campus Security Office' })));
test('faculty cannot register an item as another user', () => assertFails(setDoc(doc(fac(), 'items/IT-2'), { ...summary, postedBy: 'someone-else' })));
test('student cannot write the public summary', () => assertFails(setDoc(doc(student(), 'publicItems/IT-3'), summary)));
test('FIX 3: faculty cannot log a registration as someone else', () => {
  const db = fac();
  return assertFails(setDoc(doc(collection(db, 'activityLog')), { actorId: 'admin1', actorRole: 'Administrator', action: 'Register', targetType: 'Item', targetId: 'IT-1', timestamp: serverTimestamp(), details: '' }));
});
test('FIX 3: faculty cannot claim to be the Administrator in the log', () => {
  const db = fac();
  return assertFails(setDoc(doc(collection(db, 'activityLog')), { actorId: 'fac1', actorRole: 'Administrator', action: 'Register', targetType: 'Item', targetId: 'IT-1', timestamp: serverTimestamp(), details: '' }));
});
test('FIX 3: faculty cannot write an Administrator-only action (Decide)', () => {
  const db = fac();
  return assertFails(setDoc(doc(collection(db, 'activityLog')), { actorId: 'fac1', actorRole: 'Faculty', action: 'Decide', targetType: 'Claim', targetId: 'C1', timestamp: serverTimestamp(), details: 'Approved' }));
});
test('FIX 3: a staff log entry needs a server timestamp', () => {
  const db = fac();
  return assertFails(setDoc(doc(collection(db, 'activityLog')), { actorId: 'fac1', actorRole: 'Faculty', action: 'Register', targetType: 'Item', targetId: 'IT-1', timestamp: new Date('2020-01-01'), details: '' }));
});
test('FIX 3: a disabled faculty account cannot write log entries', () => {
  const db = disabledFac();
  return assertFails(setDoc(doc(collection(db, 'activityLog')), { actorId: 'fac2', actorRole: 'Faculty', action: 'Register', targetType: 'Item', targetId: 'IT-1', timestamp: serverTimestamp(), details: '' }));
});
