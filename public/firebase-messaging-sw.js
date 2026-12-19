/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyAyKy6aTuZyJx_wDjyg8oEb80vnwPqq2_I",
  authDomain: "oneclick-internet.firebaseapp.com",
  projectId: "oneclick-internet",
  storageBucket: "oneclick-internet.firebasestorage.app",
  messagingSenderId: "946474977733",
  appId: "1:946474977733:web:871935f57385a8bb09e3ac",
  measurementId: "G-HTLKCENDBZ"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title =
    (payload && payload.notification && payload.notification.title) ||
    (payload && payload.data && payload.data.title) ||
    'ONECLICK INTERNET BROADBAND SERVICES';
  const body =
    (payload && payload.notification && payload.notification.body) ||
    (payload && payload.data && payload.data.body) ||
    'New broadband service notice available.';
  const targetUrl = (payload && payload.data && payload.data.url) || '/';

  self.registration.showNotification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: (payload && payload.data && payload.data.notice_id) || 'oneclick-fcm-alert',
    data: {
      url: targetUrl,
      ...(payload && payload.data ? payload.data : {}),
    },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
