import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import * as authSdk from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js';
import { getSiteAuth } from '/shared/auth-session.js?v=20261019-character-books-1';
import { addFeedbackVote, submitFeedback, watchFeedback, watchFeedbackVotes } from './feedback-store.js?v=20261214-feedback-cloud';

const $ = id => document.getElementById(id);
const responses = $('responses');
const responsesStatus = $('responses-status');
const form = $('feedback-form');
const submitStatus = $('submit-status');
const submitButton = form.querySelector('button');
const login = $('feedback-login');
const loginStatus = $('login-status');
const gate = $('feedback-gate');
const workspace = $('feedback-workspace');
const voteStatus = $('vote-status');
const categories = new Map([...form.elements.category.options].map(option => [option.value, option.text]));
const ratings = new Map([...form.elements.rating].map(input => [input.value, input]));
const renderer = new window.marked.Renderer();
const cards = new Map();
let account = null;
let votedIds = new Set();
let votesReady = false;

function escapeText(text) {
  const element = document.createElement('span');
  element.textContent = text;
  return element.innerHTML;
}

// Treat raw HTML as text. Only allow ordinary web links and render image descriptions as text.
renderer.html = ({ text }) => escapeText(text);
renderer.image = ({ text }) => escapeText(text);
renderer.link = function ({ href, tokens }) {
  const label = this.parser.parseInline(tokens);
  try {
    const url = new URL(href, location.href);
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      const link = document.createElement('a');
      link.href = url.href;
      link.innerHTML = label;
      return link.outerHTML;
    }
  } catch {}
  return label;
};

function hasLegacyVote(id) {
  try { return localStorage.getItem(`rugatha-d3-feedback-voted:${id}`) === '1'; }
  catch { return false; }
}

function updateVoteButton({ id, vote, count, legacyVote }) {
  const voted = legacyVote || votedIds.has(id);
  vote.textContent = `${voted ? '已 +1' : '+1'} · ${count}`;
  vote.setAttribute('aria-pressed', String(voted));
  vote.disabled = !votesReady || voted || vote.dataset.pending === 'true';
}

function refreshVoteButtons() {
  cards.forEach(updateVoteButton);
}

function connectAccount(app, db) {
  const auth = getSiteAuth(app, authSdk);
  const provider = new authSdk.GoogleAuthProvider();
  let stopFeedback;
  let stopVotes;
  let tokenCheck = 0;

  function showAccount(next) {
    if (account?.uid === next?.uid && account?.email === next?.email) return;
    account = next;
    stopFeedback?.();
    stopVotes?.();
    cards.clear();
    responses.replaceChildren();
    votesReady = false;
    votedIds.clear();
    form.reset();
    submitButton.disabled = false;
    submitStatus.textContent = '';
    voteStatus.textContent = '';
    $('account-email').textContent = next?.email || '';
    gate.hidden = Boolean(next);
    workspace.hidden = !next;
    if (!next) return;

    responsesStatus.textContent = '正在載入回饋…';
    stopFeedback = watchFeedback(db, sdk, snapshot => {
      if (account === next) renderResponses(snapshot, db);
    }, () => {
      if (account === next) responsesStatus.textContent = '無法載入回饋，請重新整理後再試。';
    });
    stopVotes = watchFeedbackVotes(db, next.uid, sdk, snapshot => {
      if (account !== next) return;
      votedIds = new Set(snapshot.docs.map(doc => doc.id));
      votesReady = true;
      refreshVoteButtons();
    }, () => {
      if (account !== next) return;
      votesReady = false;
      refreshVoteButtons();
      voteStatus.textContent = '無法載入投票紀錄，請重新整理後再試。';
    });
  }

  authSdk.onIdTokenChanged(auth, async user => {
    const current = ++tokenCheck;
    try {
      const token = user && await authSdk.getIdTokenResult(user);
      if (current !== tokenCheck) return;
      const email = token?.claims.email;
      const verified = token?.signInProvider === 'google.com' && token.claims.email_verified === true && typeof email === 'string';
      showAccount(verified ? { uid: user.uid, email } : null);
      login.hidden = verified;
      login.disabled = false;
      loginStatus.textContent = user && !verified ? '請使用已驗證電子郵件的 Google 帳號登入。' : '';
    } catch {
      if (current !== tokenCheck) return;
      showAccount(null);
      login.hidden = false;
      login.disabled = false;
      loginStatus.textContent = '無法確認登入狀態，請再試一次。';
    }
  });

  login.addEventListener('click', async () => {
    login.disabled = true;
    loginStatus.textContent = '';
    try {
      await authSdk.signInWithPopup(auth, provider);
    } catch (error) {
      loginStatus.textContent = error.code === 'auth/popup-blocked'
        ? '請允許彈出式視窗後再登入。'
        : 'Google 登入未完成，請再試一次。';
    } finally {
      login.disabled = false;
    }
  });
}

function createCard(id, data, db) {
  const card = document.createElement('article');
  card.className = 'response';
  card.dataset.category = data.category;

  const category = document.createElement('p');
  category.className = 'category-label';
  category.textContent = categories.get(data.category);

  const row = document.createElement('div');
  row.className = 'response-row';
  const rating = ratings.get(data.rating);
  const face = rating.labels[0].querySelector('.face').cloneNode(true);
  face.classList.add('response-face', data.rating);
  face.removeAttribute('aria-hidden');
  face.setAttribute('role', 'img');
  face.setAttribute('aria-label', rating.getAttribute('aria-label'));
  const body = document.createElement('div');
  body.className = 'markdown';
  body.innerHTML = window.marked.parse(data.body, { renderer, breaks: true });
  const vote = document.createElement('button');
  vote.type = 'button';
  vote.className = 'button vote';
  const entry = { id, card, vote, count: data.votes, legacyVote: hasLegacyVote(id) };
  vote.addEventListener('click', async () => {
    const voter = account;
    if (!voter || vote.disabled) return;
    vote.dataset.pending = 'true';
    vote.disabled = true;
    voteStatus.textContent = '';
    try {
      const added = await addFeedbackVote(db, id, voter.uid, sdk);
      if (account === voter) {
        votedIds.add(id);
        voteStatus.textContent = added ? '已送出 +1。' : '你已經對這則回饋按過 +1。';
      }
    } catch {
      if (account === voter) voteStatus.textContent = '無法送出 +1，請確認連線後再試。';
    } finally {
      vote.dataset.pending = 'false';
      updateVoteButton(entry);
    }
  });
  row.append(face, body, vote);
  card.append(category, row);
  return entry;
}

function renderResponses(snapshot, db) {
  for (const { type, doc, oldIndex, newIndex } of snapshot.docChanges()) {
    const id = doc.id;
    if (type === 'removed') {
      cards.get(id)?.card.remove();
      cards.delete(id);
      continue;
    }
    const data = doc.data();
    const entry = cards.get(id) || createCard(id, data, db);
    if (oldIndex !== newIndex) {
      entry.card.remove();
      responses.insertBefore(entry.card, responses.children[newIndex] || null);
    }
    cards.set(id, entry);
    entry.count = data.votes;
    updateVoteButton(entry);
  }
  responsesStatus.textContent = snapshot.empty ? '目前還沒有回饋。' : '';
}

function connect() {
  const app = initializeApp(window.RUGATHA_FIREBASE_CONFIG);
  const db = sdk.getFirestore(app);

  connectAccount(app, db);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const author = account;
    if (!author || submitButton.disabled) return;

    const data = new FormData(form);
    const body = data.get('body').trim();
    if (!body) {
      submitStatus.textContent = '請填寫回饋內容。';
      return;
    }

    submitButton.disabled = true;
    submitStatus.textContent = '正在送出…';
    try {
      const id = await submitFeedback(db, { body, category: data.get('category'), rating: data.get('rating') }, author, sdk);
      if (account !== author) return;
      votedIds.add(id);
      refreshVoteButtons();
      form.reset();
      submitStatus.textContent = '回饋已送出，並已替這則回饋加 1 票。';
    } catch {
      if (account === author) submitStatus.textContent = '回饋送出失敗，請重試。';
    } finally {
      if (account === author) submitButton.disabled = false;
    }
  });
}

try { connect(); }
catch { loginStatus.textContent = '無法連線至回饋服務，請重新整理後再試。'; }
