// Daily Barakah Service Worker v1
// هذا هو المسؤول عن الإشعارات حتى لو التطبيق مغلق

const CACHE_NAME = 'barakah-v1';
const ASSETS = ['/', '/index.html', '/manifest.json'];

// ─── INSTALL ───
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE ───
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH (offline support) ───
self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).catch(() => caches.match('/index.html')))
  );
});

// ─── PUSH NOTIFICATIONS ───
self.addEventListener('push', e => {
  const data = e.data ? e.data.json() : {};
  const options = {
    body: data.body || '',
    icon: data.icon || '/icon-192.png',
    badge: '/icon-192.png',
    vibrate: [200, 100, 200],
    tag: data.tag || 'barakah',
    renotify: true,
    data: { url: data.url || '/' },
    actions: [
      { action: 'open', title: data.actionLabel || 'فتح التطبيق' }
    ]
  };
  e.waitUntil(self.registration.showNotification(data.title || 'Daily Barakah', options));
});

// ─── NOTIFICATION CLICK ───
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
      const c = cs.find(x => x.url.includes(url));
      if (c) return c.focus();
      return clients.openWindow(url);
    })
  );
});

// ─── BACKGROUND SYNC (for scheduled reminders) ───
self.addEventListener('sync', e => {
  if (e.tag === 'prayer-check') e.waitUntil(checkPrayerTimes());
  if (e.tag === 'water-reminder') e.waitUntil(waterReminder());
});

async function checkPrayerTimes() {
  // Read from IndexedDB and fire notification if prayer time reached
  const now = new Date();
  const hm = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
  // Actual check happens in main app — this fires the notification
}

async function waterReminder() {
  const now = new Date();
  const h = now.getHours();
  if (h >= 7 && h <= 22) {
    await self.registration.showNotification('💧 Daily Barakah', {
      body: 'اشرب كوب ماء الآن! 💧',
      icon: '/icon-192.png',
      tag: 'water',
      vibrate: [100, 50, 100],
      silent: false
    });
  }
}

// ─── PERIODIC BACKGROUND SYNC (Chrome Android) ───
self.addEventListener('periodicsync', e => {
  if (e.tag === 'water-hourly') e.waitUntil(waterReminder());
});

// ─── MESSAGE from main app ───
self.addEventListener('message', e => {
  if (e.data.type === 'SCHEDULE_ALARM') scheduleLocalAlarm(e.data);
  if (e.data.type === 'CANCEL_ALARM') cancelAlarm(e.data.tag);
  if (e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const alarmTimers = {};

function scheduleLocalAlarm({ tag, title, body, icon, delayMs, repeat, repeatMs }) {
  if (alarmTimers[tag]) clearTimeout(alarmTimers[tag]);
  alarmTimers[tag] = setTimeout(async () => {
    await self.registration.showNotification(title, {
      body, icon: icon || '/icon-192.png',
      tag, vibrate: [300, 100, 300], renotify: true
    });
    if (repeat && repeatMs) scheduleLocalAlarm({ tag, title, body, icon, delayMs: repeatMs, repeat, repeatMs });
  }, delayMs);
}

function cancelAlarm(tag) {
  if (alarmTimers[tag]) { clearTimeout(alarmTimers[tag]); delete alarmTimers[tag]; }
}
