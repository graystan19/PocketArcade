// Optional Firebase Auth + Firestore cloud favorites sync (zero-build CDN ESM compatible)

const FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/11.4.0/';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

let sdk = null;
let app = null;
let auth = null;
let db = null;
let googleProvider = null;
let initPromise = null;

export function sanitizeFavoriteIds(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of list) {
    if (typeof item === 'string' && VALID_ID_RE.test(item) && !seen.has(item)) {
      seen.add(item);
      clean.push(item);
      if (clean.length >= 100) break;
    }
  }
  return clean;
}

export function handleFirestoreError(error, operationType, path) {
  const user = auth ? auth.currentUser : null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo:
        user && Array.isArray(user.providerData)
          ? user.providerData.map((provider) => ({
              providerId: provider.providerId,
              email: provider.email
            }))
          : []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db || !sdk) return;
  try {
    await sdk.firestore.getDocFromServer(sdk.firestore.doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function initFirebase() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const cfgRes = await fetch('./firebase-applet-config.json');
      if (!cfgRes.ok) return null;
      const firebaseConfig = await cfgRes.json();
      if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.projectId) {
        return null;
      }

      const [appMod, authMod, firestoreMod] = await Promise.all([
        import(/* @vite-ignore */ `${FIREBASE_CDN}firebase-app.js`),
        import(/* @vite-ignore */ `${FIREBASE_CDN}firebase-auth.js`),
        import(/* @vite-ignore */ `${FIREBASE_CDN}firebase-firestore.js`)
      ]);

      sdk = { app: appMod, auth: authMod, firestore: firestoreMod };
      app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      auth = authMod.getAuth(app);
      db = firestoreMod.getFirestore(app, firebaseConfig.firestoreDatabaseId);
      googleProvider = new authMod.GoogleAuthProvider();
      googleProvider.setCustomParameters({ prompt: 'select_account' });

      if (typeof window !== 'undefined') {
        testConnection();
      }

      return { app, auth, db };
    } catch (err) {
      console.warn('Firebase optional sync unavailable:', err);
      return null;
    }
  })();

  return initPromise;
}

export function subscribeAuth(callback) {
  if (!auth || !sdk) {
    callback(null);
    return () => {};
  }
  return sdk.auth.onAuthStateChanged(auth, (user) => {
    callback(user);
  });
}

export async function signInWithGoogle() {
  const ready = await initFirebase();
  if (!ready || !auth || !googleProvider || !sdk) {
    throw new Error('Sign-in is not configured in this environment.');
  }
  return sdk.auth.signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  if (!auth || !sdk) return;
  return sdk.auth.signOut(auth);
}

export async function fetchUserFavoritesDoc(uid) {
  if (!db || !sdk || !auth || !auth.currentUser || auth.currentUser.uid !== uid) {
    return { exists: false, favorites: [] };
  }
  const docPath = `users/${uid}`;
  try {
    const ref = sdk.firestore.doc(db, 'users', uid);
    const snap = await sdk.firestore.getDoc(ref);
    if (!snap.exists()) {
      return { exists: false, favorites: [] };
    }
    const data = snap.data() || {};
    return {
      exists: true,
      favorites: sanitizeFavoriteIds(data.favorites)
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveUserFavoritesDoc(uid, favorites, docExists) {
  if (!db || !sdk || !auth || !auth.currentUser || auth.currentUser.uid !== uid) {
    return false;
  }
  const cleanFavorites = sanitizeFavoriteIds(favorites);
  const docPath = `users/${uid}`;
  const ref = sdk.firestore.doc(db, 'users', uid);

  if (docExists) {
    try {
      await sdk.firestore.updateDoc(ref, {
        favorites: cleanFavorites,
        updatedAt: sdk.firestore.serverTimestamp()
      });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await sdk.firestore.setDoc(ref, {
        ownerId: uid,
        favorites: cleanFavorites,
        createdAt: sdk.firestore.serverTimestamp(),
        updatedAt: sdk.firestore.serverTimestamp()
      });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}
