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
const feedback = { author: '非預設名單的工作人員', category: 'booth', rating: 'happy', body: '**好建議**\n\n- 第一段\n- 第二段' };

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

async function createFeedback() {
  await assertSucceeds(submitFeedback(visitor, feedback, sdk));
  const responses = await sdk.getDocs(sdk.collection(visitor, collection));
  assert.equal(responses.size, 1);
  return responses.docs[0];
}

test('visitors can read complete feedback while the author field is stored separately', async () => {
  const row = await createFeedback();
  assert.deepEqual(Object.keys(row.data()).sort(), ['body', 'category', 'createdAt', 'rating', 'votes']);
  assert.equal(row.data().body, feedback.body);
  const author = db => sdk.doc(db, collection, row.id, 'private', 'author');
  assert.equal((await assertSucceeds(sdk.getDoc(author(admin)))).data().name, feedback.author);
  await assertFails(sdk.getDoc(author(visitor)));
  await assertFails(sdk.getDoc(author(member)));
  await assertFails(sdk.getDocs(sdk.collection(row.ref, 'votes')));
});

test('visitors cannot publish author metadata, invalid choices or unpaired records', async () => {
  for (const patch of [{ body: '   \n ' }, { category: 'wrong' }, { rating: 'wrong' }, { author: ' ' }]) {
    await assertFails(submitFeedback(visitor, { ...feedback, ...patch }, sdk));
  }
  const id = 'A'.repeat(20);
  const ref = sdk.doc(visitor, collection, id);
  const createdAt = sdk.serverTimestamp();
  await assertFails(sdk.setDoc(ref, { category: 'booth', rating: 'happy', body: '內容', votes: 0, createdAt }));
  await assertFails(sdk.setDoc(sdk.doc(ref, 'private', 'author'), { name: '姓名', createdAt }));
  const batch = sdk.writeBatch(visitor);
  batch.set(ref, { ...feedback, votes: 0, createdAt });
  batch.set(sdk.doc(ref, 'private', 'author'), { name: feedback.author, createdAt });
  await assertFails(batch.commit());
});

function googleAccount(uid) {
  return env.authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com' } }).firestore();
}

function receipt(db, uid, feedbackId) {
  return sdk.doc(db, 'd3FeedbackVoters', uid, 'votes', feedbackId);
}

test('two devices with the same Google account count once per feedback', async () => {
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
  const updated = (await sdk.getDoc(row.ref)).data();
  assert.equal(updated.votes, 2);
  assert.equal(updated.lastVote, undefined);

  const ownVotes = await assertSucceeds(sdk.getDocs(sdk.collection(phone, 'd3FeedbackVoters', 'account-a', 'votes')));
  assert.deepEqual(ownVotes.docs.map(doc => doc.id), [row.id]);
  await assertFails(sdk.getDoc(receipt(other, 'account-a', row.id)));
  await assertFails(sdk.getDoc(receipt(visitor, 'account-a', row.id)));

  await submitFeedback(visitor, feedback, sdk);
  const rows = await sdk.getDocs(sdk.collection(visitor, collection));
  const next = rows.docs.find(doc => doc.id !== row.id);
  assert.equal(await addFeedbackVote(desktop, next.id, 'account-a', sdk), true);
  assert.equal((await sdk.getDoc(next.ref)).data().votes, 1);
});

test('a vote requires Google sign-in, matching ownership and a paired increment', async () => {
  const row = await createFeedback();
  const google = googleAccount('account-a');
  const rowForVoter = sdk.doc(google, collection, row.id);
  await assertFails(addFeedbackVote(visitor, row.id, 'account-a', sdk));
  await assertFails(addFeedbackVote(member, row.id, 'member', sdk));
  await assertFails(addFeedbackVote(google, row.id, 'account-b', sdk));
  await assertFails(sdk.setDoc(receipt(google, 'account-a', row.id), { createdAt: sdk.serverTimestamp() }));
  await assertFails(sdk.updateDoc(rowForVoter, { votes: 1 }));
  await assertFails(sdk.updateDoc(rowForVoter, { body: '不同內容' }));
});

test('account voting preserves counts on older feedback', async () => {
  const row = await createFeedback();
  await env.withSecurityRulesDisabled(async context => {
    const legacy = sdk.doc(context.firestore(), collection, row.id);
    await sdk.updateDoc(legacy, { votes: 3, lastVote: 'a'.repeat(64) });
  });
  assert.equal(await addFeedbackVote(googleAccount('account-a'), row.id, 'account-a', sdk), true);
  assert.equal((await sdk.getDoc(row.ref)).data().votes, 4);
  await assertFails(sdk.getDoc(sdk.doc(row.ref, 'votes', 'a'.repeat(64))));
});
