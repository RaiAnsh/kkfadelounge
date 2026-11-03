(function () {
  'use strict';
  var script = document.currentScript;
    var KEY = 'kk-chat-v1';
  var cfg = null, bot = null;
  var state = { id: '', msgs: [], open: false, busy: false, started: false, ctx: {}, chips: null };

  // ── persistence (per tab session) ──
  function load() {
    try {
      var s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (s && s.id) { state.id = s.id; state.msgs = s.msgs || []; state.started = !!s.started; state.open = !!s.open; state.ctx = s.ctx || {}; state.chips = s.chips || null; }
    } catch (e) {}
    if (!state.id) state.id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'c-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify({ id: state.id, msgs: state.msgs.slice(-40), started: state.started, open: state.open, ctx: state.ctx, chips: state.chips })); } catch (e) {} }

  // ── helpers ──
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function digits(s) { return (s || '').replace(/\D/g, ''); }
  function fmtTime(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }

  // Safe formatter: escape first, then add links, bold and bullets.
  function format(text) {
    var out = esc(text);
    out = out.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + (u.length > 38 ? u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 34) + '…' : u) + '</a>'; });
    out = out.replace(/(\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})(?![^<]*<\/a>)/g, function (p) { var d = digits(p), lead = (p.match(/^\s*/) || [''])[0]; return d.length >= 10 ? lead + '<a href="tel:+' + (d.length === 10 ? '1' + d : d) + '">' + p.trim() + '</a>' : p; });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    var lines = out.split('\n'), html = '', inList = false;
    lines.forEach(function (l) {
      var m = l.match(/^\s*[-•*]\s+(.*)/);
      if (m) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + m[1] + '</li>'; }
      else { if (inList) { html += '</ul>'; inList = false; } html += (html && !/<\/ul>$/.test(html) ? '<br>' : '') + l; }
    });
    return html + (inList ? '</ul>' : '');
  }

  // ── DOM ──
  var root, win, msgsEl, chipsEl, input, sendBtn, fab, badge, hint, statusText, statusDot, typingEl;
  var ICON = {
    chat: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5C6.8 2.5 2.6 6.2 2.6 10.8c0 2.4 1.1 4.5 2.9 6l-.9 3.6c-.1.5.4.9.9.7l4-1.9c.8.2 1.6.3 2.5.3 5.2 0 9.4-3.7 9.4-8.3S17.2 2.5 12 2.5z"/><circle cx="8" cy="10.8" r="1.3" fill="#c9a84c"/><circle cx="12" cy="10.8" r="1.3" fill="#c9a84c"/><circle cx="16" cy="10.8" r="1.3" fill="#c9a84c"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
  };

  function build() {
    root = el('div', 'kk-root');
    var tel = cfg.phone ? 'tel:+' + (digits(cfg.phone).length === 10 ? '1' : '') + digits(cfg.phone) : '';
    root.innerHTML =
      '<button class="kk-fab" type="button" aria-label="Chat with ' + esc(cfg.name) + '" aria-expanded="false" aria-controls="kk-win">' +
        '<span class="kk-ico kk-chat">' + ICON.chat + '</span><span class="kk-ico kk-x">' + ICON.x + '</span><span class="kk-badge"></span></button>' +
      '<div class="kk-hint" role="button" tabindex="-1">Questions? Ask me 💈</div>' +
      '<section class="kk-win" id="kk-win" role="dialog" aria-label="Chat with ' + esc(cfg.name) + '" aria-modal="false">' +
        '<header class="kk-head"><div class="kk-avatar" aria-hidden="true"></div>' +
          '<div class="kk-title"><div class="kk-name">' + esc(cfg.name) + '</div><div class="kk-status"><span class="kk-dot"></span><span class="kk-st"></span></div></div>' +
          (tel ? '<a class="kk-ibtn" href="' + tel + '" aria-label="Call the salon">' + ICON.phone + '</a>' : '') +
          '<button class="kk-ibtn kk-reset" type="button" aria-label="Start a new chat" title="New chat">' + ICON.reset + '</button>' +
          '<button class="kk-ibtn kk-close" type="button" aria-label="Close chat">' + ICON.x + '</button></header>' +
        '<div class="kk-msgs" role="log" aria-live="polite" aria-relevant="additions"></div>' +
        '<div class="kk-chips" aria-label="Suggested questions"></div>' +
        '<form class="kk-form" autocomplete="off"><textarea class="kk-input" rows="1" maxlength="600" placeholder="Type your message…" aria-label="Your message" enterkeyhint="send"></textarea>' +
          '<button class="kk-send" type="submit" aria-label="Send message" disabled>' + ICON.send + '</button></form>' +
        '<div class="kk-foot">Automated virtual assistant. For anything it can\'t answer, please contact the studio.' + (tel ? ' <a href="' + tel + '">Call ' + esc(cfg.phone) + '</a>' : '') + '</div>' +
      '</section>';
    document.body.appendChild(root);
    win = root.querySelector('.kk-win'); msgsEl = root.querySelector('.kk-msgs'); chipsEl = root.querySelector('.kk-chips');
    input = root.querySelector('.kk-input'); sendBtn = root.querySelector('.kk-send'); fab = root.querySelector('.kk-fab');
    badge = root.querySelector('.kk-badge'); hint = root.querySelector('.kk-hint');
    statusText = root.querySelector('.kk-st'); statusDot = root.querySelector('.kk-dot');
    setStatus();

    fab.addEventListener('click', function () { toggle(!state.open); });
    root.querySelector('.kk-close').addEventListener('click', function () { toggle(false); fab.focus(); });
    root.querySelector('.kk-reset').addEventListener('click', reset);
    hint.addEventListener('click', function () { toggle(true); });
    root.querySelector('.kk-form').addEventListener('submit', function (e) { e.preventDefault(); sendFromInput(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendFromInput(); } });
    input.addEventListener('input', function () { autosize(); updateSend(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.open) { toggle(false); fab.focus(); } });
    msgsEl.addEventListener('click', function (e) { var a = e.target.closest('a[href^="#"]'); if (a) { toggle(false); } });
    window.addEventListener('kk-open-chat', function () { toggle(true); });
  }

  function setStatus() {
    if (cfg.status === 'open') { statusDot.classList.add('kk-on'); statusText.textContent = 'Studio open now · Virtual assistant'; }
    else { statusDot.classList.remove('kk-on'); statusText.textContent = 'Virtual assistant · Replies instantly'; }
  }
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; }
  function updateSend() { sendBtn.disabled = state.busy || !input.value.trim(); }
  function setBusy(b) {
    state.busy = b; updateSend();
    sendBtn.innerHTML = b ? '<span class="kk-spin" aria-hidden="true"></span>' : ICON.send;
    sendBtn.setAttribute('aria-label', b ? 'Sending…' : 'Send message');
    chipsEl.querySelectorAll('button').forEach(function (c) { c.disabled = b; c.style.opacity = b ? .5 : ''; });
  }
  function scroll(force) {
    var near = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 140;
    if (force || near) msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function toggle(open) {
    state.open = open; root.classList.toggle('kk-open', open); fab.setAttribute('aria-expanded', open); save();
    hint.classList.remove('kk-show'); badge.hidden = true;
    if (open) { if (!state.started && !msgsEl.children.length) renderWelcome(); setTimeout(function () { input.focus({ preventScroll: true }); scroll(true); }, 280); }
  }

  // ── rendering ──
  function addMsg(role, text, at, opts) {
    var m = el('div', 'kk-m ' + (role === 'user' ? 'kk-me' : 'kk-bot') + (opts && opts.error ? ' kk-err' : ''));
    var b = el('div', 'kk-b'); b.innerHTML = format(text);
    var t = el('div', 'kk-time', '<span>' + fmtTime(at || Date.now()) + '</span>');
    m.appendChild(b); m.appendChild(t); msgsEl.appendChild(m); scroll(true);
    return { wrap: m, bubble: b, time: t };
  }
  function showTyping() {
    if (typingEl) return;
    typingEl = el('div', 'kk-typing', '<i></i><i></i><i></i>'); typingEl.setAttribute('role', 'status'); typingEl.setAttribute('aria-label', 'Assistant is typing');
    msgsEl.appendChild(typingEl); scroll(true);
  }
  function hideTyping() { if (typingEl) { typingEl.remove(); typingEl = null; } }

  function renderWelcome() {
    var m = addMsg('assistant', cfg.welcomeMessage, Date.now());
    state.welcomeAt = Date.now();
    renderChips(cfg.suggestions, false);
  }
  function renderChips(list, compact) {
    chipsEl.innerHTML = ''; chipsEl.classList.toggle('kk-compact', !!compact);
    (list || []).forEach(function (s, i) {
      var b = el('button', 'kk-chip', esc(s.label)); b.type = 'button'; b.style.animationDelay = (i * 45) + 'ms';
      b.addEventListener('click', function () { if (!state.busy) send(s.message || s.label); });
      chipsEl.appendChild(b);
    });
  }
  function followUps(lastUser) {
    var seen = (lastUser || '').toLowerCase();
    var pool = cfg.suggestions.filter(function (s) { return s.message.toLowerCase() !== seen; });
    var pick = [];
    ['book', 'prices', 'contact', 'hours', 'location', 'services'].forEach(function (id) {
      var s = pool.filter(function (x) { return x.id === id; })[0]; if (s && pick.length < 3) pick.push(s);
    });
    return pick.length ? pick : pool.slice(0, 3);
  }

  function restore() {
    if (!state.msgs.length) return;
    state.msgs.forEach(function (m) { var u = addMsg(m.role, m.content, m.at); if (m.buttons) addButtons(u.wrap, m.buttons); });
    renderChips(state.chips || followUps(lastUserText()), true);
  }
  function lastUserText() { for (var i = state.msgs.length - 1; i >= 0; i--) if (state.msgs[i].role === 'user') return state.msgs[i].content; return ''; }

  function reset() {
    if (state.busy) return;
    state.msgs = []; state.ctx = {}; state.chips = null; state.started = false; state.id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'c-' + Date.now();
    msgsEl.innerHTML = ''; save(); renderWelcome();
  }

  // ── sending: typing dots, then the reply appears word by word ──
  function sendFromInput() { var t = input.value.trim(); if (!t || state.busy) return; input.value = ''; autosize(); send(t); }

  function send(text) {
    if (state.busy) return;
    text = text.trim().slice(0, 600); if (!text) return;
    state.started = true; chipsEl.innerHTML = '';
    var now = Date.now(); state.msgs.push({ role: 'user', content: text, at: now }); addMsg('user', text, now);
    save(); setBusy(true); showTyping();
    var r;
    try { r = bot.reply(text, state.ctx, new Date()); } catch (e) { r = bot.handoff(); }
    state.ctx = r.ctx || state.ctx;
    // a human-feeling pause that grows a little with the length of the answer
    var wait = Math.min(1700, 650 + r.text.length * 4) + Math.random() * 250;
    setTimeout(function () { reveal(r, text); }, wait);
  }

  function reveal(r, userText) {
    var words = r.text.match(/\s*\S+\s*|\s+/g) || [r.text], i = 0, shown = '';
    hideTyping();
    var ui = addMsg('assistant', '', Date.now());
    (function tick() {
      var n = words.length - i > 40 ? 3 : words.length - i > 18 ? 2 : 1;
      shown += words.slice(i, i + n).join(''); i += n;
      ui.bubble.innerHTML = format(shown); scroll(false);
      if (i < words.length) return setTimeout(tick, 26 + Math.random() * 34);
      addButtons(ui.wrap, r.buttons);
      state.msgs.push({ role: 'assistant', content: r.text, at: Date.now(), buttons: r.buttons });
      state.chips = r.chips || null;
      save(); setBusy(false); scroll(true);
      renderChips(r.chips || followUps(userText), true);
      if (state.open && window.innerWidth > 600) input.focus({ preventScroll: true });
    })();
  }

  function addButtons(wrap, buttons) {
    if (!buttons || !buttons.length) return;
    var row = el('div', 'kk-cta');
    buttons.forEach(function (b) {
      var a = el('a', 'kk-cta-btn', esc(b.label)); a.href = b.href;
      if (b.external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      row.appendChild(a);
    });
    wrap.insertBefore(row, wrap.querySelector('.kk-time'));
  }

  // ── init ──
  function init() {
    var src = (script && script.getAttribute('data-src')) || '/data/salon.json';
    fetch(src).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || d.chatEnabled === false || !window.KKBot) return;
      bot = KKBot.create(d);
      cfg = { name: d.name, phone: d.phone, bookingUrl: d.bookingUrl, welcomeMessage: bot.welcome(), status: bot.status(), suggestions: (d.suggestions || []).filter(function (x) { return x.enabled; }) };
      load(); build();
      if (state.msgs.length) restore(); else if (state.open) renderWelcome();
      if (state.open) { root.classList.add('kk-open'); fab.setAttribute('aria-expanded', 'true'); }
      else if (!state.started) {
        setTimeout(function () { if (!state.open) { hint.classList.add('kk-show'); badge.hidden = false; } }, 6000);
        setTimeout(function () { hint.classList.remove('kk-show'); }, 16000);
      }
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
