// يُنفَّذ قبل أول رسم حتى لا يومض المظهر الداكن عند من اختار غيره.
(function () {
  var root = document.documentElement;
  try {
    var look = JSON.parse(localStorage.getItem('mahami.look')) || {};
    var light = look.theme === 'light' || (look.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
    root.dataset.theme = light ? 'light' : 'dark';
    root.dataset.bg = look.background || 'plain';
    root.dataset.accent = look.accent || 'mint';
  } catch (e) { root.dataset.theme = 'dark'; }
}());
