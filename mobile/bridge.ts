// Runs inside the game page: tells the app when to buzz, when a match ends and when to share.
export const bridge = `(function () {
  var send = function (kind) { window.ReactNativeWebView.postMessage(kind); };
  var BUTTONS = '#shoot, #pass, #through, #extra, #tackle';
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest(BUTTONS)) send('tap');
  }, true);
  ['score-you', 'score-them'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    var last = Number(el.textContent) || 0;
    new MutationObserver(function () {
      var now = Number(el.textContent) || 0;
      if (now > last) send('goal');
      last = now;
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });
  var full = document.querySelector('[data-screen="full"]');
  if (full) {
    var shown = !full.hidden, ends = 0;
    new MutationObserver(function () {
      if (full.hidden === !shown) return;
      shown = !full.hidden;
      if (!shown) return;
      // offer the reminder once, after the second match, so it never lands on the sign-up offer
      var ask = ++ends > 1 && !localStorage.getItem('small-poles-remind-asked');
      if (ask) localStorage.setItem('small-poles-remind-asked', '1');
      send(ask ? 'fulltime-ask' : 'fulltime');
    }).observe(full, { attributes: true, attributeFilter: ['hidden'] });
  }
  // Android's page view has no share sheet of its own
  if (!navigator.share) navigator.share = function (data) {
    send('share:' + [data.text, data.url].filter(Boolean).join(' '));
    return Promise.resolve();
  };
})();
true;`;
