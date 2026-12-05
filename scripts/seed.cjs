// Seeds the LOCAL emulators with test users, items, sample claims, and audit log history. Run while the emulators are running.
const PROJECT = process.env.PROJECT || 'cpe340';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const J = { 'Content-Type': 'application/json' };

async function uid(email, password) {
  let r = await fetch(`${AUTH}/accounts:signUp?key=fake`, { method: 'POST', headers: J, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  let j = await r.json();
  if (!j.localId) { // already exists: sign in instead
    r = await fetch(`${AUTH}/accounts:signInWithPassword?key=fake`, { method: 'POST', headers: J, body: JSON.stringify({ email, password, returnSecureToken: true }) });
    j = await r.json();
  }
  if (!j.localId) throw new Error(JSON.stringify(j));
  return j.localId;
}
const val = (v) => (typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : { stringValue: String(v) });
async function put(path, obj) {
  const fields = {};
  for (const k in obj) fields[k] = val(obj[k]);
  const r = await fetch(`${FS}/${path}`, { method: 'PATCH', headers: { ...J, Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
}

(async () => {
  const now = Date.now();
  const minsAgo = (m) => new Date(now - m * 60 * 1000);

  const adminId = await uid('admin@test.local', 'Admin123!');
  const facId = await uid('faculty@test.local', 'Faculty123!');
  await put(`users/${adminId}`, { fullName: 'Test Administrator', email: 'admin@test.local', role: 'Administrator', isActive: true, createdAt: minsAgo(120) });
  await put(`users/${facId}`, { fullName: 'Test Faculty', email: 'faculty@test.local', role: 'Faculty', isActive: true, createdAt: minsAgo(115) });

  const items = [
    ['IT-2026-00001', 'Bag', 'GLE Building', 'Room 704', '2026-11-05'],
    ['IT-2026-00002', 'Electronics', 'GLE Building', 'Room 704', '2026-11-07'],
    ['IT-2026-00003', 'Keys', 'GLE Building', 'Room 312', '2026-11-08'],
    ['IT-2026-00004', 'Clothing', 'Library', 'Lobby', '2026-11-09'],
    ['IT-2026-00005', 'Books or Stationery', 'Library', 'Lobby', '2026-11-10'],
    ['IT-2026-00006', 'ID or Card', 'GLE Building', 'Room 312', '2026-11-11'],
  ];

  for (let i = 0; i < items.length; i++) {
    const [itemId, category, building, room, dateFound] = items[i];
    await put(`publicItems/${itemId}`, { itemId, category, building, room, dateFound, status: 'Available' });
    await put(`items/${itemId}`, { itemId, category, building, room, dateFound, status: 'Available', description: `Test ${category}`, claimLocation: 'Campus Security Office', postedBy: facId });
    await put(`activityLog/seed-reg-${i + 1}`, {
      actorId: facId,
      actorRole: 'Faculty',
      action: 'Register',
      targetType: 'Item',
      targetId: itemId,
      timestamp: minsAgo(60 - i * 5),
      details: `${category} · ${building}`,
    });
  }

  // Sample claims so the Check Claim Status panel and Audit Log Item History can be tried straight away.
  const sid1 = '00-0000-001';
  const sid2 = '00-0000-002';
  await put(`claimStatus/CL-2026-00001_${sid1}`, { claimId: 'CL-2026-00001', studentId: sid1, itemId: 'IT-2026-00002', category: 'Electronics', building: 'GLE Building', room: 'Room 704', status: 'Approved', adminRemark: 'Ownership verified.', pickupLocation: 'Campus Security Office', submittedAt: minsAgo(25) });
  await put('items/IT-2026-00002/claims/CL-2026-00001', { claimId: 'CL-2026-00001', itemId: 'IT-2026-00002', claimantName: 'Sample Student', claimantStudentId: sid1, claimantEmail: 'sample1@test.local', identifyingDetails: 'Silver power bank with scratch on corner', status: 'Approved', adminRemark: 'Ownership verified.', decidedBy: adminId, decidedAt: minsAgo(15), submittedAt: minsAgo(25) });
  await put('activityLog/seed-claim-1', {
    actorId: sid1,
    actorRole: 'Student',
    action: 'Claim',
    targetType: 'Claim',
    targetId: 'CL-2026-00001',
    timestamp: minsAgo(25),
    details: '',
  });
  await put('activityLog/seed-decide-1', {
    actorId: adminId,
    actorRole: 'Administrator',
    action: 'Decide',
    targetType: 'Claim',
    targetId: 'CL-2026-00001',
    timestamp: minsAgo(15),
    details: 'Approved',
  });

  await put(`claimStatus/CL-2026-00002_${sid2}`, { claimId: 'CL-2026-00002', studentId: sid2, itemId: 'IT-2026-00001', category: 'Bag', building: 'GLE Building', room: 'Room 704', status: 'Pending', adminRemark: '', pickupLocation: '', submittedAt: minsAgo(10) });
  await put('items/IT-2026-00001/claims/CL-2026-00002', { claimId: 'CL-2026-00002', itemId: 'IT-2026-00001', claimantName: 'Sample Student', claimantStudentId: sid2, claimantEmail: 'sample@test.local', identifyingDetails: 'Black bag with a red zipper', status: 'Pending', submittedAt: minsAgo(10) });
  await put(`claimLocks/IT-2026-00001_${sid2}`, { claimId: 'CL-2026-00002' });
  await put('activityLog/seed-claim-2', {
    actorId: sid2,
    actorRole: 'Student',
    action: 'Claim',
    targetType: 'Claim',
    targetId: 'CL-2026-00002',
    timestamp: minsAgo(10),
    details: '',
  });

  console.log('Seeded. Admin: admin@test.local / Admin123!   Faculty: faculty@test.local / Faculty123!');
  console.log('Sample claims: CL-2026-00001 + 00-0000-001 (Approved), CL-2026-00002 + 00-0000-002 (Pending)');
})().catch((e) => { console.error(e); process.exit(1); });