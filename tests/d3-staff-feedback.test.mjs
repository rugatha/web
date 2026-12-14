import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after, before, beforeEach } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import * as sdk from 'firebase/firestore';
import { addFeedbackVote, submitFeedback } from '../experience/cons/d3/2026/feedback/feedback-store.js';

let env;
let visitor;
let admin;
let member;
const collection = 'd3StaffFeedback';
const author = { uid: 'author', email: 'author@example.test' };
const feedback = { category: 'booth', rating: 'happy', body: '**好建議**\n\n- 第一段\n- 第二段' };

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rugatha-d3-feedback',
    firestore: { rules: readFileSync('config/firebase/firestore.rules', 'utf8') }
  });
  visitor = env.unauthenticatedContext().firestore();
  admin = env.authenticatedContext('admin', { admin: true }).firestore();
  member = env.authenticatedContext('member').firestore();
});
beforeEach(async () => env.clearFirestore());
after(async () => env?.cleanup());

function googleAccount(uid, verified = true) {
  return env.authenticatedContext(uid, {
    email: `${uid}@example.test`,
    email_verified: verified,
    firebase: { sign_in_provider: 'google.com' }
  }).firestore();
}

function receipt(db, uid, feedbackId) {
  return sdk.doc(db, 'd3FeedbackVoters', uid, 'votes', feedbackId);
}

async function createFeedback() {
  const db = googleAccount(author.uid);
  const id = await assertSucceeds(submitFeedback(db, feedback, author, sdk));
  return sdk.getDoc(sdk.doc(db, collection, id));
}

test('Google login is required and verified author email stays out of the feedback list', async () => {
  const row = await createFeedback();
  assert.deepEqual(Object.keys(row.data()).sort(), ['body', 'category', 'createdAt', 'rating', 'votes']);
  assert.equal(row.data().body, feedback.body);
  const privateAuthor = db => sdk.doc(db, collection, row.id, 'private', 'author');
  assert.equal((await assertSucceeds(sdk.getDoc(privateAuthor(admin)))).data().email, author.email);
  for (const db of [visitor, member, googleAccount('unverified', false)]) {
    await assertFails(sdk.getDocs(sdk.collection(db, collection)));
    await assertFails(submitFeedback(db, feedback, author, sdk));
  }
  await assertFails(sdk.getDoc(privateAuthor(googleAccount(author.uid))));
  await assertFails(sdk.getDoc(privateAuthor(googleAccount('reader'))));
});

test('new feedback automatically records one vote from its author', async () => {
  const row = await createFeedback();
  assert.equal(row.data().votes, 1);
  const otherDevice = googleAccount(author.uid);
  assert.equal((await sdk.getDoc(receipt(otherDevice, author.uid, row.id))).exists(), true);
  assert.equal(await addFeedbackVote(otherDevice, row.id, author.uid, sdk), false);
  assert.equal((await sdk.getDoc(row.ref)).data().votes, 1);
});

test('feedback, author email and initial vote must be valid and written together', async () => {
  const db = googleAccount(author.uid);
  for (const patch of [{ body: '   \n ' }, { category: 'wrong' }, { rating: 'wrong' }]) {
    await assertFails(submitFeedback(db, { ...feedback, ...patch }, author, sdk));
  }
  await assertFails(submitFeedback(db, feedback, { ...author, email: 'someone-else@example.test' }, sdk));
  await assertFails(submitFeedback(db, feedback, { ...author, uid: 'someone-else' }, sdk));

  const id = 'A'.repeat(20);
  const ref = sdk.doc(db, collection, id);
  const createdAt = sdk.serverTimestamp();
  const incomplete = sdk.writeBatch(db);
  incomplete.set(ref, { ...feedback, votes: 1, createdAt });
  incomplete.set(sdk.doc(ref, 'private', 'author'), { email: author.email, createdAt });
  await assertFails(incomplete.commit());

  const leaked = sdk.writeBatch(db);
  leaked.set(ref, { ...feedback, email: author.email, votes: 1, createdAt });
  leaked.set(sdk.doc(ref, 'private', 'author'), { email: author.email, createdAt });
  leaked.set(receipt(db, author.uid, id), { createdAt });
  await assertFails(leaked.commit());
  assert.equal((await sdk.getDocs(sdk.collection(db, collection))).size, 0);
});

test('concurrent votes from the same account count once and receipts stay private', async () => {
  const row = await createFeedback();
  const phone = googleAccount('account-a');
  const desktop = googleAccount('account-a');
  const other = googleAccount('account-b');
  const votes = await Promise.all([
    addFeedbackVote(phone, row.id, 'account-a', sdk),
    addFeedbackVote(desktop, row.id, 'account-a', sdk),
    addFeedbackVote(other, row.id, 'account-b', sdk)
  ]);
  assert.equal(votes.filter(Boolean).length, 2);
  assert.equal((await sdk.getDoc(row.ref)).data().votes, 3);

  const ownVotes = await assertSucceeds(sdk.getDocs(sdk.collection(phone, 'd3FeedbackVoters', 'account-a', 'votes')));
  assert.deepEqual(ownVotes.docs.map(doc => doc.id), [row.id]);
  await assertFails(sdk.getDoc(receipt(other, 'account-a', row.id)));
  await assertFails(sdk.getDoc(receipt(visitor, 'account-a', row.id)));
});

test('votes require a verified Google account, matching ownership and a paired increment', async () => {
  const row = await createFeedback();
  const google = googleAccount('account-a');
  const rowForVoter = sdk.doc(google, collection, row.id);
  await assertFails(addFeedbackVote(visitor, row.id, 'account-a', sdk));
  await assertFails(addFeedbackVote(member, row.id, 'member', sdk));
  await assertFails(addFeedbackVote(google, row.id, 'account-b', sdk));
  await assertFails(sdk.setDoc(receipt(google, 'account-a', row.id), { createdAt: sdk.serverTimestamp() }));
  await assertFails(sdk.updateDoc(rowForVoter, { votes: 2 }));
  await assertFails(sdk.updateDoc(rowForVoter, { body: '不同內容' }));
});

test('previous entries with a private name and pre-existing count remain readable and votable', async () => {
  const id = 'L'.repeat(20);
  await env.withSecurityRulesDisabled(async context => {
    const ref = sdk.doc(context.firestore(), collection, id);
    const batch = sdk.writeBatch(context.firestore());
    batch.set(ref, { ...feedback, votes: 3, lastVote: 'a'.repeat(64), createdAt: sdk.serverTimestamp() });
    batch.set(sdk.doc(ref, 'private', 'author'), { name: '舊填答者', createdAt: sdk.serverTimestamp() });
    await batch.commit();
  });
  const db = googleAccount('account-a');
  assert.equal((await sdk.getDoc(sdk.doc(db, collection, id))).data().body, feedback.body);
  assert.equal(await addFeedbackVote(db, id, 'account-a', sdk), true);
  assert.equal((await sdk.getDoc(sdk.doc(db, collection, id))).data().votes, 4);
});
