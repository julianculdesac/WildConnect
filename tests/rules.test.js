import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, serverTimestamp } from 'firebase/firestore';
import { beforeAll, afterAll, beforeEach, test } from 'vitest';

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'wildlocate-test', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { role: 'Administrator', isActive: true });
    await setDoc(doc(db, 'users/fac1'), { role: 'Faculty', isActive: true });
    await setDoc(doc(db, 'publicItems/IT-1'), { itemId: 'IT-1', category: 'Bag', building: 'GLE Building', room: 'Room 704', dateFound: '2026-10-28', status: 'Available' });
    await setDoc(doc(db, 'items/IT-1'), { postedBy: 'fac1', description: 'secret', status: 'Available' });
    await setDoc(doc(db, 'items/IT-1/claims/C1'), { status: 'Pending', claimantStudentId: '24-7913-905' });
    await setDoc(doc(db, 'activityLog/L1'), { action: 'Register' });
  });
});
const guest = () => env.unauthenticatedContext().firestore();
const student = () => env.authenticatedContext('anon1').firestore(); // anonymous sign-in, no role
const fac = () => env.authenticatedContext('fac1').firestore();
const admin = () => env.authenticatedContext('admin1').firestore();

test('guest can read public summary', () => assertSucceeds(getDoc(doc(guest(), 'publicItems/IT-1'))));
test('guest cannot read full item', () => assertFails(getDoc(doc(guest(), 'items/IT-1'))));
test('student cannot read full item', () => assertFails(getDoc(doc(student(), 'items/IT-1'))));
test('student cannot create item', () => assertFails(setDoc(doc(student(), 'items/IT-9'), { postedBy: 'anon1', status: 'Available' })));
test('faculty can create own item', () => assertSucceeds(setDoc(doc(fac(), 'items/IT-2'), { postedBy: 'fac1', status: 'Available' })));
test('faculty cannot read activity log', () => assertFails(getDoc(doc(fac(), 'activityLog/L1'))));
test('student cannot read activity log', () => assertFails(getDoc(doc(student(), 'activityLog/L1'))));
test('admin can read activity log', () => assertSucceeds(getDoc(doc(admin(), 'activityLog/L1'))));
test('admin cannot edit log entry', () => assertFails(updateDoc(doc(admin(), 'activityLog/L1'), { action: 'x' })));
test('admin cannot delete log entry', () => assertFails(deleteDoc(doc(admin(), 'activityLog/L1'))));
test('admin cannot create a second Administrator', () => assertFails(setDoc(doc(admin(), 'users/admin2'), { role: 'Administrator', isActive: true })));
test('admin can create Faculty account', () => assertSucceeds(setDoc(doc(admin(), 'users/fac2'), { role: 'Faculty', isActive: true })));
test('student cannot create Faculty account', () => assertFails(setDoc(doc(student(), 'users/fac3'), { role: 'Faculty', isActive: true })));
test('student can submit claim', () => assertSucceeds(setDoc(doc(student(), 'items/IT-1/claims/C2'), { status: 'Pending', claimantStudentId: '23-2128-950' })));
test('bad student ID format is rejected', () => assertFails(setDoc(doc(student(), 'items/IT-1/claims/C3'), { status: 'Pending', claimantStudentId: 'abc' })));
test('student cannot approve claim', () => assertFails(updateDoc(doc(student(), 'items/IT-1/claims/C1'), { status: 'Approved' })));
// Cancelling needs the matching claimStatus cancel in the same batch (see claims.rules.test.js); a bare update is refused.
test('student cannot cancel a claim record on its own', () => assertFails(updateDoc(doc(student(), 'items/IT-1/claims/C1'), { status: 'Cancelled' })));
test('student cannot forge an audit log entry', () => assertFails(setDoc(doc(collection(student(), 'activityLog')), { actorId: 'admin1', actorRole: 'Administrator', action: 'Decide', targetType: 'Claim', targetId: 'C1', timestamp: serverTimestamp(), details: '' })));
test('admin can approve claim', () => assertSucceeds(updateDoc(doc(admin(), 'items/IT-1/claims/C1'), { status: 'Approved' })));
test('signed-out guest cannot read a claim', () => assertFails(getDoc(doc(guest(), 'items/IT-1/claims/C1'))));
test('faculty cannot edit another faculty item', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'items/IT-5'), { postedBy: 'other', status: 'Available' }));
  await assertFails(updateDoc(doc(fac(), 'items/IT-5'), { room: 'x' }));
});
