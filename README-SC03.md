# SC-03 Register Found Item

Copy into the project (overwrites App.jsx and storage.rules):
    Copy-Item "C:\path\to\wildlocate-sc03\*" C:\Users\Julian\OneDrive\Desktop\WildConnect -Recurse -Force

Check .env has: VITE_FIREBASE_STORAGE_BUCKET=cpe340.appspot.com

Run: npm run emulators, then npm run seed, then npm run dev.
Sign in as faculty@test.local / Faculty123!, open Register Found Item, submit with 1-3 photos.
Then open the Front Page: the new notice appears. Emulator UI (localhost:4000) shows items, publicItems,
activityLog and the uploaded files under Storage.
Run npm run test:rules (emulators stopped): 24 tests expected.
