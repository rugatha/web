import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { updateSubscription } from './newsletter-store.js';

initializeApp();
const secret = defineSecret('NEWSLETTER_HMAC_KEY');
const emulated = process.env.FUNCTIONS_EMULATOR === 'true';
const demoEmulator = emulated && process.env.GCLOUD_PROJECT?.startsWith('demo-');
export const experienceNewsletter = onCall({
  region: 'asia-east1', secrets: demoEmulator ? [] : [secret], maxInstances: 3, timeoutSeconds: 15,
  memory: '256MiB', invoker: 'public',
  cors: emulated ? true : ['https://rugatha.com', 'https://www.rugatha.com'],
}, async request => {
  try {
    return await updateSubscription(getFirestore(), request.data, {
      secret: demoEmulator ? 'local-newsletter-emulator-only-key-not-for-production' : secret.value(),
      ip: request.rawRequest.ip,
      timestamp: () => FieldValue.serverTimestamp(),
    });
  } catch (error) {
    const code = ['invalid-argument', 'resource-exhausted', 'failed-precondition', 'unavailable'].includes(error.code)
      ? error.code : 'internal';
    // Do not include submitted addresses or database errors in logs or responses.
    throw new HttpsError(code, code);
  }
});

export const xmasQuiz = onCall({
  region: 'asia-east1', maxInstances: 1, concurrency: 60, timeoutSeconds: 30, invoker: 'public',
  cors: emulated ? true : ['https://rugatha.com', 'https://www.rugatha.com'],
}, async request => {
  // The private question bank isn't needed to load or deploy the newsletter.
  const { quizCommand, QuizError } = await import('./quiz/store.js');
  const token = request.auth?.token;
  const host = token?.admin === true ||
    (token?.email_verified === true && token.email === 'rugathadnd@gmail.com');
  try {
    return await quizCommand(getFirestore(), request.data, host);
  } catch (error) {
    if (error instanceof QuizError) throw new HttpsError('failed-precondition', error.message);
    throw new HttpsError('internal', '連線忙碌，請再試一次');
  }
});
