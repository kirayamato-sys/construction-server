// src/services/pushService.js
let admin;
try {
  admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId:   process.env.FIREBASE_PROJECT_ID,
        privateKey:  process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      }),
    });
  }
} catch (e) {
  console.warn('Firebase 초기화 실패 (푸시 알림 비활성화):', e.message);
}

async function sendPush(fcmToken, { title, body, data = {} }) {
  if (!admin || !fcmToken) return;
  try {
    await admin.messaging().send({
      token: fcmToken,
      notification: { title, body },
      data,
      android: { priority: 'high' },
      apns:    { payload: { aps: { sound: 'default' } } },
    });
  } catch (e) {
    console.error('푸시 알림 전송 실패:', e.message);
  }
}

async function sendMulticast(fcmTokens, { title, body, data = {} }) {
  if (!admin || !fcmTokens?.length) return;
  try {
    await admin.messaging().sendEachForMulticast({
      tokens: fcmTokens,
      notification: { title, body },
      data,
      android: { priority: 'high' },
      apns:    { payload: { aps: { sound: 'default' } } },
    });
  } catch (e) {
    console.error('멀티캐스트 실패:', e.message);
  }
}

module.exports = { sendPush, sendMulticast };
