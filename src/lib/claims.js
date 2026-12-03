import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

export const STUDENT_ID_RE = /^\d{2}-\d{4}-\d{3}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The status document is only readable by its exact key, so a guest needs BOTH the claim ID and the student ID number.
export const lookupKey = (claimId, studentId) => `${claimId.trim().toUpperCase()}_${studentId.trim()}`;

// FR-16: name, student ID number, contact email, identifying details.
export function validateClaim(v) {
  const e = {};
  if (!v.name.trim()) e.name = 'Enter your full name.';
  else if (v.name.trim().length > 100) e.name = 'Use 100 characters or fewer.';
  if (!STUDENT_ID_RE.test(v.studentId.trim())) e.studentId = 'Use the format NN-NNNN-NNN.';
  if (!EMAIL_RE.test(v.email.trim()) || v.email.trim().length > 254) e.email = 'Enter a valid email address.';
  if (!v.details.trim()) e.details = 'Describe the item and where and when you lost it.';
  else if (v.details.trim().length > 500) e.details = 'Use 500 characters or fewer.';
  return e;
}

const log = (studentId, action, claimId) => ({
  actorId: studentId, actorRole: 'Student', action, targetType: 'Claim', targetId: claimId, timestamp: serverTimestamp(), details: '',
});

// UC-06: the claim, its public status record, a duplicate lock (one pending claim per student ID per item, FR-18)
// and the log entry are written in ONE batch. If the lock already exists the whole batch is refused.
export async function submitClaim({ user, item, values }) {
  const claimId = `CL-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;
  const studentId = values.studentId.trim();
  const batch = writeBatch(db);
  batch.set(doc(db, 'items', item.itemId, 'claims', claimId), {
    claimId, itemId: item.itemId, claimantName: values.name.trim(), claimantStudentId: studentId, claimantEmail: values.email.trim(),
    identifyingDetails: values.details.trim(), status: 'Pending', submittedAt: serverTimestamp(), claimantUid: user.uid,
  });
  batch.set(doc(db, 'claimStatus', `${claimId}_${studentId}`), {
    claimId, studentId, itemId: item.itemId, category: item.category, building: item.building, room: item.room,
    status: 'Pending', adminRemark: '', pickupLocation: '', submittedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'claimLocks', `${item.itemId}_${studentId}`), { claimId, createdAt: serverTimestamp() });
  batch.set(doc(collection(db, 'activityLog')), log(studentId, 'Claim', claimId));
  await batch.commit();
  return claimId;
}

// UC-07 / FR-20
export async function lookupClaim(claimId, studentId) {
  const snap = await getDoc(doc(db, 'claimStatus', lookupKey(claimId, studentId)));
  return snap.exists() ? { key: snap.id, ...snap.data() } : null;
}

// UC-08 / FR-21: only while Pending.
export async function cancelClaim(claim) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'items', claim.itemId, 'claims', claim.claimId), { status: 'Cancelled' });
  batch.update(doc(db, 'claimStatus', claim.key), { status: 'Cancelled' });
  batch.delete(doc(db, 'claimLocks', `${claim.itemId}_${claim.studentId}`));
  batch.set(doc(collection(db, 'activityLog')), log(claim.studentId, 'Cancel', claim.claimId));
  await batch.commit();
}
