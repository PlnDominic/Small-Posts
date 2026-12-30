// Runs inside the game page: tells the app when to buzz the phone.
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
})();
true;`;
