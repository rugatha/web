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
const collection = 'd3StaffFeedbackEntries';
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
  return sdk.doc(db, 'd3FeedbackAccounts', uid, 'votes', feedbackId);
}

async function createFeedback(isPrivate = false) {
  const db = googleAccount(author.uid);
  const id = await assertSucceeds(submitFeedback(db, { ...feedback, isPrivate }, author, sdk));
  return sdk.getDoc(sdk.doc(db, collection, id));
}

test('Google login is required and verified author email stays out of the feedback list', async () => {
  const row = await createFeedback();
  assert.deepEqual(Object.keys(row.data()).sort(), ['body', 'category', 'createdAt', 'rating', 'visibility', 'votes']);
  assert.equal(row.data().body, feedback.body);
  assert.equal(row.data().visibility, 'public');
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
  incomplete.set(ref, { ...feedback, visibility: 'public', votes: 1, createdAt });
  incomplete.set(sdk.doc(ref, 'private', 'author'), { email: author.email, createdAt });
  await assertFails(incomplete.commit());

  const leaked = sdk.writeBatch(db);
  leaked.set(ref, { ...feedback, visibility: 'public', email: author.email, votes: 1, createdAt });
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

  const ownVotes = await assertSucceeds(sdk.getDocs(sdk.collection(phone, 'd3FeedbackAccounts', 'account-a', 'votes')));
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

function privateEntry(db, uid, id) {
  return sdk.doc(db, 'd3FeedbackAccounts', uid, 'privateEntries', id);
}

test('private feedback exposes only a placeholder and its body is restricted to the author and designated account', async () => {
  const row = await createFeedback(true);
  const owner = googleAccount(author.uid);
  const peer = googleAccount('peer');
  const publicView = (await sdk.getDoc(sdk.doc(peer, collection, row.id))).data();
  assert.deepEqual(Object.keys(publicView).sort(), ['createdAt', 'visibility']);
  assert.equal(publicView.visibility, 'private');

  const ownEntry = (await sdk.getDoc(privateEntry(owner, author.uid, row.id))).data();
  assert.equal(ownEntry.body, feedback.body);
  assert.equal(ownEntry.rating, feedback.rating);
  assert.equal(ownEntry.email, author.email);
  const ownPrivate = sdk.collection(owner, 'd3FeedbackAccounts', author.uid, 'privateEntries');
  assert.equal((await sdk.getDocs(ownPrivate)).size, 1);
  const reviewer = (verified, provider) => env.authenticatedContext('reviewer', {
    email: 'rugathadnd@gmail.com',
    email_verified: verified,
    firebase: { sign_in_provider: provider }
  }).firestore();
  const designated = reviewer(true, 'google.com');
  const list = db => sdk.getDocs(sdk.collectionGroup(db, 'privateEntries'));
  const reviewed = await assertSucceeds(list(designated));
  assert.equal(reviewed.size, 1);
  assert.equal(reviewed.docs[0].data().body, feedback.body);
  assert.equal((await assertSucceeds(sdk.getDoc(privateEntry(designated, author.uid, row.id)))).data().body, feedback.body);
  for (const account of [visitor, peer, admin, reviewer(false, 'google.com'), reviewer(true, 'password')]) {
    await assertFails(sdk.getDoc(privateEntry(account, author.uid, row.id)));
    await assertFails(sdk.getDocs(sdk.collection(account, 'd3FeedbackAccounts', author.uid, 'privateEntries')));
    await assertFails(list(account));
  }
  await assertFails(list(owner));

  const peerCard = sdk.doc(peer, collection, row.id);
  await assertFails(addFeedbackVote(peer, row.id, 'peer', sdk));
  await assertFails(addFeedbackVote(designated, row.id, 'reviewer', sdk));
  await assertFails(sdk.updateDoc(peerCard, { votes: 1 }));
  assert.equal((await sdk.getDoc(receipt(owner, author.uid, row.id))).exists(), true);
  assert.equal(await addFeedbackVote(owner, row.id, author.uid, sdk), false);
});

test('private feedback must be created with its protected body and cannot leak text into the placeholder', async () => {
  const db = googleAccount(author.uid);
  const id = 'P'.repeat(20);
  const ref = sdk.doc(db, collection, id);
  const createdAt = sdk.serverTimestamp();
  const missingBody = sdk.writeBatch(db);
  missingBody.set(ref, { visibility: 'private', createdAt });
  missingBody.set(receipt(db, author.uid, id), { createdAt });
  await assertFails(missingBody.commit());

  const leaked = sdk.writeBatch(db);
  leaked.set(ref, { visibility: 'private', body: feedback.body, createdAt });
  leaked.set(privateEntry(db, author.uid, id), { ...feedback, email: author.email, createdAt });
  leaked.set(receipt(db, author.uid, id), { createdAt });
  await assertFails(leaked.commit());
  assert.equal((await sdk.getDocs(sdk.collection(db, collection))).size, 0);
});

test('previous entries are archived outside the new board with administrator-only access', async () => {
  const archive = 'd3StaffFeedback';
  const id = 'L'.repeat(20);
  await env.withSecurityRulesDisabled(async context => {
    await sdk.setDoc(sdk.doc(context.firestore(), archive, id), { ...feedback, votes: 3 });
  });
  const db = googleAccount('reader');
  assert.equal((await sdk.getDocs(sdk.collection(db, collection))).size, 0);
  await assertFails(sdk.getDocs(sdk.collection(db, archive)));
  await assertFails(sdk.getDoc(sdk.doc(db, archive, id)));
  await assertFails(sdk.updateDoc(sdk.doc(db, archive, id), { votes: 4 }));
  assert.equal((await sdk.getDoc(sdk.doc(admin, archive, id))).data().votes, 3);
});
