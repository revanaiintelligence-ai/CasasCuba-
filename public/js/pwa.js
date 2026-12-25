// Registra el service worker (instalación de la app en Android y uso sin conexión).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}
// Sin aviso emergente de instalación: la app se puede instalar desde el menú ⋮ de Chrome («Instalar aplicación»).
