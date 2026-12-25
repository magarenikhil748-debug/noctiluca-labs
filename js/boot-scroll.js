(function () {
  var BOOT_VERSION = '7a1';

  function sanitizePath(raw) {
    if (!raw) return '';
    try {
      var u = new URL(String(raw), window.location.href);
      return u.pathname;
    } catch (_) {
      return String(raw).split(/[?#]/)[0].slice(0, 120);
    }
  }

  function sanitizeText(raw) {
    if (!raw) return '';
    return String(raw).replace(/\s+/g, ' ').trim().slice(0, 200);
  }

  var diag = {
    version: BOOT_VERSION,
    status: 'pending',
    reason: null,
    detail: null,
    moduleErrors: []
  };

  if (typeof window !== 'undefined') {
    window.__nlBoot = diag;
  }

  function recordDiagnostic(status, reason, detail) {
    diag.status = status;
    diag.reason = reason || null;
    diag.detail = detail ? sanitizeText(detail) : null;
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.add('js');

    window.addEventListener('error', function (ev) {
      if (window.__nlBootOk) return;
      var target = ev && ev.target;
      if (target && target.tagName === 'SCRIPT') {
        var src = sanitizePath(target.getAttribute('src') || target.src || '');
        if (src && src.indexOf('/js/') !== -1) {
          diag.moduleErrors.push(src);
          if (diag.status === 'pending') {
            recordDiagnostic('module-load-error', 'script-load-failed', src);
          }
        }
        return;
      }
      if (ev && ev.message && diag.status === 'pending') {
        var file = sanitizePath(ev.filename || '');
        if (!file || file.indexOf('/js/') !== -1) {
          recordDiagnostic(
            'init-error',
            'module-runtime-error',
            (file ? file + ': ' : '') + ev.message
          );
        }
      }
    }, true);

    document.addEventListener('DOMContentLoaded', function () {
      if (!window.__nlBootOk) {
        document.documentElement.classList.remove('js');
        var f = document.getElementById('contact-form');
        if (f) f.noValidate = false;
        if (diag.status === 'pending') {
          if (diag.moduleErrors.length > 0) {
            recordDiagnostic('module-load-error', 'module-load-failed', diag.moduleErrors.join(', '));
          } else {
            recordDiagnostic(
              'module-load-error',
              'module-did-not-complete',
              'hero-main.js did not complete boot (missing/blocked module, stale cache, or top-level error)'
            );
          }
        }
        if (typeof console !== 'undefined' && typeof console.error === 'function') {
          console.error('[noctiluca-boot]', diag.status, diag.reason, diag.detail || '');
        }
      }
    });
  }
})();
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
