import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, writeBatch, collection } from 'firebase/firestore';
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
const batchFor = (db, uid) => {
  const b = writeBatch(db);
  b.set(doc(db, 'items/IT-1'), { ...summary, description: 'x', claimLocation: 'Campus Security Office', postedBy: uid });
  b.set(doc(db, 'publicItems/IT-1'), summary);
  b.set(doc(collection(db, 'activityLog')), { action: 'Register' });
  return b.commit();
};

test('faculty registration batch (item + summary + log) succeeds', () => assertSucceeds(batchFor(fac(), 'fac1')));
test('administrator can also register an item', () => assertSucceeds(batchFor(admin(), 'admin1')));
test('student cannot register an item', () => assertFails(setDoc(doc(student(), 'items/IT-9'), { ...summary, postedBy: 'anon1' })));
test('disabled faculty account cannot register an item', () => assertFails(setDoc(doc(disabledFac(), 'items/IT-8'), { ...summary, postedBy: 'fac2' })));
test('public summary cannot carry a description', () => assertFails(setDoc(doc(fac(), 'publicItems/IT-1'), { ...summary, description: 'secret' })));
test('public summary cannot carry the claim location', () => assertFails(setDoc(doc(fac(), 'publicItems/IT-1'), { ...summary, claimLocation: 'Campus Security Office' })));
test('faculty cannot register an item as another user', () => assertFails(setDoc(doc(fac(), 'items/IT-2'), { ...summary, postedBy: 'someone-else' })));
test('student cannot write the public summary', () => assertFails(setDoc(doc(student(), 'publicItems/IT-3'), summary)));
