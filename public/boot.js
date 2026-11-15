// Applies the saved theme before first paint (external file: works under a strict CSP).
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('cx.prefs') || '{}');
    var r = document.documentElement;
    if (p.theme === 'light' || p.theme === 'dark') r.setAttribute('data-theme', p.theme);
    var dark = p.theme === 'dark' || (p.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    r.style.background = dark ? '#000' : '#fff';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#000000' : '#ffffff');
  } catch (e) {}
})();
