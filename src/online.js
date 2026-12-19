import { firebaseConfig } from './firebase-config.js';

// Online rekordi u Firestore bazi: boards/{lista}/scores/{igrač}. Svaki igrač ima po jedan red na listi.
export const enabled = !!firebaseConfig;

let connection;

// Firebase se učitava tek kad zatreba, da igra radi i bez interneta.
function connect() {
  return connection ??= (async () => {
    const [{ initializeApp }, auth, store] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')]);
    const app = initializeApp(firebaseConfig);
    const login = auth.initializeAuth(app, { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] });
    await login.authStateReady();
    return { store, db: store.getFirestore(app), login, signIn: () => auth.signInAnonymously(login) };
  })().catch(error => { connection = null; throw error; });
}

const scoresOf = ({ store, db }, board) => store.collection(db, 'boards', board, 'scores');

export async function submit(board, name, score) {
  const c = await connect();
  const { uid } = c.login.currentUser ?? (await c.signIn()).user;
  await c.store.setDoc(c.store.doc(scoresOf(c, board), uid), { name, score, at: c.store.serverTimestamp() });
}

// Prvih deset i, ako igrač nije među njima, njegov red sa pravim mestom.
export async function top(board) {
  const c = await connect(), { store } = c, scores = scoresOf(c, board), uid = c.login.currentUser?.uid;
  const found = await store.getDocs(store.query(scores, store.orderBy('score', 'desc'), store.limit(10)));
  const rows = found.docs.map((d, i) => ({ place: i + 1, name: d.data().name, score: d.data().score, mine: d.id === uid }));
  if (uid && !rows.some(r => r.mine)) {
    const own = (await store.getDoc(store.doc(scores, uid))).data();
    if (own) {
      const better = await store.getCount(store.query(scores, store.where('score', '>', own.score)));
      rows.push({ place: better.data().count + 1, name: own.name, score: own.score, mine: true });
    }
  }
  return rows;
}
