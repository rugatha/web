const collectionName = 'd3StaffFeedbackEntries';

export async function submitFeedback(db, { category, rating, body, isPrivate }, { uid, email }, sdk) {
  const feedback = sdk.doc(sdk.collection(db, collectionName));
  const batch = sdk.writeBatch(db);
  const createdAt = sdk.serverTimestamp();
  if (isPrivate) {
    batch.set(feedback, { visibility: 'private', createdAt });
    batch.set(sdk.doc(accountCollection(db, uid, 'privateEntries', sdk), feedback.id), { category, rating, body, email, createdAt });
  } else {
    batch.set(feedback, { visibility: 'public', category, rating, body, votes: 1, createdAt });
    batch.set(sdk.doc(feedback, 'private', 'author'), { email, createdAt });
  }
  batch.set(sdk.doc(accountCollection(db, uid, 'votes', sdk), feedback.id), { createdAt });
  await batch.commit();
  return feedback.id;
}

function accountCollection(db, uid, subcollection, sdk) {
  return sdk.collection(db, 'd3FeedbackAccounts', uid, subcollection);
}

export async function addFeedbackVote(db, feedbackId, uid, sdk) {
  const feedback = sdk.doc(db, collectionName, feedbackId);
  const receipt = sdk.doc(accountCollection(db, uid, 'votes', sdk), feedbackId);
  const batch = sdk.writeBatch(db);
  batch.set(receipt, { createdAt: sdk.serverTimestamp() });
  batch.update(feedback, { votes: sdk.increment(1) });
  try {
    await batch.commit();
    return true;
  } catch (error) {
    // Another tab or device may already have created the receipt.
    if (error.code !== 'permission-denied' || !(await sdk.getDocFromServer(receipt)).exists()) throw error;
    return false;
  }
}

export function watchFeedbackVotes(db, uid, sdk, onChange, onError) {
  return sdk.onSnapshot(accountCollection(db, uid, 'votes', sdk), onChange, onError);
}

export function watchPrivateFeedback(db, { uid, email }, sdk, onChange, onError) {
  const entries = email === 'rugathadnd@gmail.com'
    ? sdk.collectionGroup(db, 'privateEntries')
    : accountCollection(db, uid, 'privateEntries', sdk);
  return sdk.onSnapshot(entries, onChange, onError);
}

export function watchFeedback(db, sdk, onChange, onError) {
  const responses = sdk.query(sdk.collection(db, collectionName), sdk.orderBy('createdAt', 'desc'));
  return sdk.onSnapshot(responses, onChange, onError);
}
