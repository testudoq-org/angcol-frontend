if (!import.meta.hot && 'serviceWorker' in navigator) {
  const basePath = window.__BASE_PATH__ || '/';
  const registrationUrl = `${basePath}sw.js`;

  function showOfflineNotice() {
    if (document.querySelector('.pwa-offline-notice')) return;

    const notice = document.createElement('div');
    notice.className = 'pwa-offline-notice';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');

    const english = document.createElement('span');
    english.lang = 'en';
    english.textContent = 'You are offline. Only readings saved on this device are available.';

    const maori = document.createElement('span');
    maori.lang = 'mi';
    maori.textContent = 'Kua tuimotu koe. Ka wātea anake ngā pānuitanga kua tiakina ki tēnei pūrere.';

    notice.append(english, maori);
    document.body.appendChild(notice);
  }

  function clearOfflineNotice() {
    document.querySelector('.pwa-offline-notice')?.remove();
  }

  function showUpdateNotice() {
    if (document.querySelector('.pwa-update-notice')) return;

    const notice = document.createElement('div');
    notice.className = 'pwa-update-notice';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');

    const message = document.createElement('span');
    message.lang = 'en';
    message.textContent = 'An app update is ready.';

    const reload = document.createElement('button');
    reload.className = 'btn';
    reload.type = 'button';
    reload.textContent = 'Reload';
    reload.addEventListener('click', () => window.location.reload());

    notice.append(message, reload);
    document.body.appendChild(notice);
  }

  window.addEventListener('offline', showOfflineNotice);
  window.addEventListener('online', clearOfflineNotice);
  if (!navigator.onLine) showOfflineNotice();

  navigator.serviceWorker.register(registrationUrl, { scope: basePath })
    .then((registration) => {
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;

        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateNotice();
          }
        });
      });

      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdateNotice();
      }
    })
    .catch((error) => {
      console.error('[PWA] Service worker registration failed:', error);
    });
}
