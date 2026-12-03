import { collection, doc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

// `claim` below is a claimStatus row: { key, claimId, studentId, itemId, status, ... }.
const logEntry = (admin, action, claimId, details = '') => ({
  actorId: admin.user.uid, actorRole: admin.profile.role, action, targetType: 'Claim', targetId: claimId, timestamp: serverTimestamp(), details,
});

async function statusRows(itemId, status) {
  const snap = await getDocs(query(collection(db, 'claimStatus'), where('itemId', '==', itemId), where('status', '==', status)));
  return snap.docs.map((d) => ({ key: d.id, ...d.data() }));
}

function rejectInBatch(batch, admin, c, remark) {
  batch.update(doc(db, 'items', c.itemId, 'claims', c.claimId), { status: 'Rejected', decidedBy: admin.user.uid, decidedAt: serverTimestamp(), adminRemark: remark });
  batch.update(doc(db, 'claimStatus', c.key), { status: 'Rejected', adminRemark: remark });
  batch.delete(doc(db, 'claimLocks', `${c.itemId}_${c.studentId}`)); // frees the student ID to claim again
  batch.set(doc(collection(db, 'activityLog')), logEntry(admin, 'Decide', c.claimId, 'Rejected'));
}

// UC-09, FR-23, FR-24, BRL-04: approve one claim; every other pending claim on the item is rejected in the same batch.
export async function approveClaim({ admin, claim, item, remark, pickupLocation }) {
  if (item.status !== 'Available') throw new Error('This item is no longer Available, so a claim on it cannot be approved.');
  if ((await statusRows(claim.itemId, 'Approved')).length > 0) throw new Error('Another claim on this item is already approved. Only one claim per item may be approved.');
  const others = (await statusRows(claim.itemId, 'Pending')).filter((c) => c.claimId !== claim.claimId);
  const batch = writeBatch(db);
  batch.update(doc(db, 'items', claim.itemId, 'claims', claim.claimId), { status: 'Approved', decidedBy: admin.user.uid, decidedAt: serverTimestamp(), adminRemark: remark.trim() });
  batch.update(doc(db, 'claimStatus', claim.key), { status: 'Approved', adminRemark: remark.trim(), pickupLocation }); // the student sees the claim location
  batch.set(doc(collection(db, 'activityLog')), logEntry(admin, 'Decide', claim.claimId, 'Approved'));
  others.forEach((o) => rejectInBatch(batch, admin, o, 'Another claim was approved for this item.'));
  await batch.commit();
}

export async function rejectClaim({ admin, claim, remark }) {
  const batch = writeBatch(db);
  rejectInBatch(batch, admin, claim, remark.trim());
  await batch.commit();
}

// UC-10, FR-25: the item becomes Released and leaves the Front Page. Claims still pending on it are rejected.
export async function recordHandoff({ admin, claim, handoffDate, note }) {
  const others = (await statusRows(claim.itemId, 'Pending')).filter((c) => c.claimId !== claim.claimId);
  const batch = writeBatch(db);
  batch.update(doc(db, 'items', claim.itemId, 'claims', claim.claimId), { handoffDate, handoffNote: note.trim() });
  batch.update(doc(db, 'claimStatus', claim.key), { handoffDate });
  batch.update(doc(db, 'items', claim.itemId), { status: 'Released' });
  batch.update(doc(db, 'publicItems', claim.itemId), { status: 'Released' });
  batch.delete(doc(db, 'claimLocks', `${claim.itemId}_${claim.studentId}`));
  batch.set(doc(collection(db, 'activityLog')), logEntry(admin, 'Handoff', claim.claimId, 'ID checked'));
  others.forEach((o) => rejectInBatch(batch, admin, o, 'This item was handed over to another claimant.'));
  await batch.commit();
}
