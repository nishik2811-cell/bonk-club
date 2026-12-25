// Shows notifications while the site is closed, and opens the right page when one is tapped.
self.addEventListener("push", (e) => {
  const n = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(n.title ?? "Bonk Club", { body: n.body, tag: n.tag, icon: "/icon-192.png", data: n.url }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data ?? "/", location.origin).href;
  e.waitUntil((async () => {
    const [open] = await clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!open) return clients.openWindow(url);
    await open.focus();
    return open.navigate(url).catch(() => clients.openWindow(url));
  })());
});
