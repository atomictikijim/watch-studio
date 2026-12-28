'use strict';

/* Fills and drives the themed message box window. The options come from the main process
 * through the preload, and every choice goes back the same way: a button index, or the
 * cancel choice on Escape. Enter runs the focused button, which starts as the default one. */
(function () {
  const api = window.boxApi;
  const opts = api && typeof api.options === 'function' ? api.options() : null;
  if (!opts) return;

  /* The window takes the title from the page once it loads, so the box sets it here rather
   * than leaving the static page title on every message. */
  document.title = opts.title || 'Watch Studio';

  const box = document.getElementById('box');
  const msg = document.getElementById('msg');
  const detail = document.getElementById('detail');
  const actions = document.getElementById('actions');

  box.dataset.type = opts.type || 'info';
  msg.textContent = opts.message || '';
  if (opts.detail) {
    detail.textContent = opts.detail;
  } else {
    detail.hidden = true;
    box.removeAttribute('aria-describedby');
  }
  if (opts.stacked) actions.classList.add('stacked');

  opts.buttons.forEach(function (label, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'boxbtn' + index;
    button.textContent = label;
    button.className = index === opts.defaultId ? 'primary' : '';
    button.addEventListener('click', function () { api.answer(index); });
    actions.appendChild(button);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      api.answer(opts.cancelId);
    }
  });

  const first = document.getElementById('boxbtn' + opts.defaultId);
  if (first) first.focus();

  /* The window is sized to the card: the height is sent once the words and buttons are laid
   * out, and the main process shows the window at that height. */
  function sendSize() {
    api.size(Math.ceil(box.getBoundingClientRect().height));
  }
  sendSize();
  window.addEventListener('load', sendSize);
})();
