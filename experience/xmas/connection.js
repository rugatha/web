// Both transports deliver the same host or audience view.
export async function connect({ host, room, receive, error, login }) {
  if (document.body.dataset.lan) {
    const query = host ? '?host' : '?room=' + room;
    const events = new EventSource('/events' + query);
    events.onmessage = event => {
      const { state, now } = JSON.parse(event.data);
      if (!state) events.close();
      receive(state, now);
    };
    events.onerror = () => error('連線中斷，正在重新連線…');
    return async data => {
      const response = await fetch('/action' + query, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      });
      const result = await response.json();
      if (result.error) throw new Error(result.error);
      return result;
    };
  }

  await import('../../shared/firebase.config.js');
  const sdk = 'https://www.gstatic.com/firebasejs/12.7.0/';
  const [appSdk, fs, fn] = await Promise.all([
    import(sdk + 'firebase-app.js'), import(sdk + 'firebase-firestore.js'), import(sdk + 'firebase-functions.js')
  ]);
  const app = appSdk.initializeApp(window.RUGATHA_FIREBASE_CONFIG);
  const command = fn.httpsCallable(fn.getFunctions(app, 'asia-east1'), 'xmasQuiz');
  const send = async data => {
    try {
      return (await command(data)).data;
    } catch (e) {
      if (e.code === 'functions/failed-precondition') throw new Error(e.message);
      throw new Error('無法連上問答服務，請確認網路及 Firebase 部署。');
    }
  };
  let offset = 0;
  if (host) {
    const [authSdk, { getSiteAuth }] = await Promise.all([import(sdk + 'firebase-auth.js'), import('../../shared/auth-session.js')]);
    const auth = getSiteAuth(app, authSdk);
    await auth.authStateReady();
    const user = auth.currentUser;
    const claims = user && (await user.getIdTokenResult()).claims;
    if (!claims?.admin && !(user?.emailVerified && user.email === 'rugathadnd@gmail.com')) {
      login(async () => {
        const provider = new authSdk.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await authSdk.signInWithPopup(auth, provider);
        location.reload();
      }, !!user);
      return;
    }
    const result = await send({ action: 'start' });
    offset = result.now - Date.now();
  }
  const ref = fs.doc(fs.getFirestore(app), host ? 'xmasQuiz/control' : 'xmasScreens/' + room);
  fs.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
    if (snap.metadata.fromCache) return error('正在同步場次…');
    const state = snap.data();
    receive(state, Date.now() + offset);
  }, () => error('無法讀取場次，請確認場次有效或重新掃碼。'));
  return async data => {
    const result = await send(data);
    offset = result.now - Date.now();
    return result;
  };
}
