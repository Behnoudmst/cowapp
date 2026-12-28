self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const openWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  const { title, body, url, tag } = event.data.json();
  event.waitUntil(
    Promise.all([
      // iOS cancels the subscription if a push does not show a notification.
      self.registration.showNotification(title, {
        body,
        tag,
        icon: "/icon-192.png",
        badge: "/badge.png",
        data: { url },
      }),
      openWindows().then((windows) => windows.forEach((page) => page.postMessage({ type: "new-mail" }))),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  event.waitUntil(
    openWindows().then(async ([page]) => {
      if (!page) return self.clients.openWindow(url);
      page.postMessage({ type: "open", url });
      return page.focus();
    }),
  );
});
