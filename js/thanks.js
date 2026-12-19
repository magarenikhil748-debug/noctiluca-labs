(function () {
  try {
    var raw = new URLSearchParams(window.location.search).get('name') || '';
    var name = raw.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim().slice(0, 80);
    var heading = document.getElementById('thanks-heading');
    if (!heading) return;
    heading.textContent = '';
    if (name) {
      heading.append(document.createTextNode('Got it, '));
      var em = document.createElement('em');
      em.textContent = name + '.';
      heading.append(em, document.createTextNode(' I\u2019ll reply within one working day.'));
    } else {
      heading.textContent = 'Got it.';
    }
  } catch (e) {}
})();
