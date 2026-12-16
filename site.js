(function () {
  var STORE = 'course-notes-key';

  function setupFolds(root) {
    root.querySelectorAll('.callout[data-fold]').forEach(function (c) {
      if (c.getAttribute('data-fold') === 'closed') c.classList.add('collapsed');
      var t = c.querySelector(':scope > .callout-title');
      if (t) t.addEventListener('click', function () { c.classList.toggle('collapsed'); });
    });
  }

  function setupCopy(root) {
    root.querySelectorAll('pre').forEach(function (pre) {
      if (pre.parentNode.classList && pre.parentNode.classList.contains('code-box')) return;
      var box = document.createElement('div');
      box.className = 'code-box';
      pre.parentNode.insertBefore(box, pre);
      box.appendChild(pre);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.textContent = 'Copy';
      box.insertBefore(btn, pre);
      btn.addEventListener('click', function () {
        var text = pre.textContent;
        var done = function () { btn.textContent = 'Copied!'; setTimeout(function () { btn.textContent = 'Copy'; }, 2000); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { selectAll(pre); btn.textContent = 'Press Ctrl+C'; });
        } else { selectAll(pre); btn.textContent = 'Press Ctrl+C'; }
      });
    });
  }

  function selectAll(el) {
    var r = document.createRange(); r.selectNodeContents(el);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  function typeset(el) {
    if (window.MathJax && MathJax.startup && MathJax.startup.promise) {
      MathJax.startup.promise.then(function () { return MathJax.typesetPromise([el]); });
    }
  }

  function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function toB64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }

  function getSaved(salt) {
    try { var v = JSON.parse(localStorage.getItem(STORE) || 'null'); return v && v.salt === salt ? v.key : null; }
    catch (e) { return null; }
  }
  function save(salt, key) {
    try { localStorage.setItem(STORE, JSON.stringify({ salt: salt, key: key })); } catch (e) {}
  }

  function decrypt(payload, rawKey) {
    return crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']).then(function (k) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(payload.iv) }, k, b64(payload.ct));
    }).then(function (buf) { return new TextDecoder().decode(buf); });
  }

  function deriveKey(password, payload) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
      .then(function (base) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(payload.salt),
          iterations: payload.iter }, base, 256);
      });
  }

  function show(htmlText) {
    var content = document.getElementById('content');
    content.innerHTML = htmlText;
    content.hidden = false;
    var lock = document.getElementById('lock');
    if (lock) lock.remove();
    setupFolds(content);
    setupCopy(content);
    typeset(content);
  }

  function init() {
    var payloadEl = document.getElementById('payload');
    if (!payloadEl) { setupFolds(document); setupCopy(document); return; }
    var payload = JSON.parse(payloadEl.textContent);
    var saved = getSaved(payload.salt);
    if (saved) {
      decrypt(payload, b64(saved)).then(show).catch(function () {});
    }
    document.getElementById('lock-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = document.getElementById('pw').value;
      var err = document.getElementById('lock-error');
      deriveKey(pw, payload).then(function (raw) {
        return decrypt(payload, raw).then(function (text) {
          save(payload.salt, toB64(raw));
          show(text);
        });
      }).catch(function () { err.hidden = false; });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
