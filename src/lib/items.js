import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { deleteObject, ref, uploadBytes } from 'firebase/storage';
import imageCompression from 'browser-image-compression';
import { db, storage } from './firebase';
import { BUILDINGS, CATEGORIES, PICKUP_LOCATIONS } from './constants';

export const MAX_PHOTO_BYTES = 500 * 1024; // SR-05: at most 500 KB after compression
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // NFR-14: up to 10 MB before compression

export function todayStr() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// FR-05, FR-06, FR-07: returns an object of messages keyed by field; empty means valid.
export function validateRegistration(v, files) {
  const e = {};
  if (!CATEGORIES.includes(v.category)) e.category = 'Choose a category.';
  const d = v.description.trim();
  if (!d) e.description = 'Enter a description.';
  else if (d.length > 500) e.description = 'Use 500 characters or fewer.';
  if (!BUILDINGS.includes(v.building)) e.building = 'Choose a building.';
  const r = v.room.trim();
  if (!r) e.room = 'Enter the room or area.';
  else if (r.length > 20) e.room = 'Use 20 characters or fewer.';
  if (!v.dateFound) e.dateFound = 'Enter the date found.';
  else if (v.dateFound > todayStr()) e.dateFound = 'The date cannot be later than today.';
  if (!PICKUP_LOCATIONS.includes(v.claimLocation)) e.claimLocation = 'Choose where the owner will claim the item.';
  if (files.length < 1) e.photos = 'Attach at least one photo.';
  else if (files.length > 3) e.photos = 'Attach no more than three photos.';
  else {
    const bad = files.find((f) => !['image/jpeg', 'image/png'].includes(f.type) || f.size > MAX_UPLOAD_BYTES);
    if (bad) e.photos = `${bad.name}: use a JPEG or PNG file up to 10 MB.`;
  }
  return e;
}

// Item IDs follow IT-YYYY-NNNNN. With 10-20 items a year a random number plus an existence check is enough.
async function newItemId() {
  for (let i = 0; i < 5; i += 1) {
    const id = `IT-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;
    const snap = await getDoc(doc(db, 'publicItems', id));
    if (!snap.exists()) return id;
  }
  throw new Error('Could not create an item ID. Try again.');
}

// UC-03: photos upload first; the item, its public summary and its log entry are then written in ONE batch,
// so nothing is saved if a photo fails (NFR-09) and no action is saved without its log entry (SR-04).
// Faculty and the Administrator may register items. claimLocation stays on the private item record only.
export async function registerItem({ user, profile, values, files }) {
  const itemId = await newItemId();
  const uploaded = [];
  try {
    for (let i = 0; i < files.length; i += 1) {
      const small = await imageCompression(files[i], { maxSizeMB: 0.45, maxWidthOrHeight: 1600, useWebWorker: true, fileType: 'image/jpeg' });
      if (small.size >= MAX_PHOTO_BYTES) throw new Error('A photo could not be compressed below 500 KB. Choose a smaller image.');
      const path = `items/${itemId}/${i + 1}.jpg`;
      await uploadBytes(ref(storage, path), small, { contentType: 'image/jpeg' });
      uploaded.push({ path, sizeKB: Math.round(small.size / 1024) });
    }
    const summary = {
      itemId,
      category: values.category,
      building: values.building,
      room: values.room.trim(),
      dateFound: values.dateFound,
      status: 'Available',
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'items', itemId), {
      ...summary, description: values.description.trim(), claimLocation: values.claimLocation, postedBy: user.uid, photos: uploaded, createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'publicItems', itemId), summary);
    batch.set(doc(collection(db, 'activityLog')), {
      actorId: user.uid, actorRole: profile.role, action: 'Register', targetType: 'Item', targetId: itemId, timestamp: serverTimestamp(), details: '',
    });
    await batch.commit();
    return itemId;
  } catch (err) {
    await Promise.allSettled(uploaded.map((p) => deleteObject(ref(storage, p.path)))); // remove orphaned photos
    throw err;
  }
}
