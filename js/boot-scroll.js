if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.classList.add('js');
  document.addEventListener('DOMContentLoaded', function () {
    if (!window.__nlBootOk) {
      document.documentElement.classList.remove('js');
      var f = document.getElementById('contact-form');
      if (f) f.noValidate = false;
    }
  });
}
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}
(function () {
  try {
    var e = performance.getEntriesByType && performance.getEntriesByType('navigation');
    var t = e && e[0] ? e[0].type : '';
    var r =
      t === 'reload' ||
      t === 'back_forward' ||
      (performance.navigation && (performance.navigation.type === 1 || performance.navigation.type === 2));
    if (r && window.location.hash && window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch (_) {}
})();
