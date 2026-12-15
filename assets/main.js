(function () {
  'use strict';

  var btn = document.getElementById('menuBtn');
  var overlay = document.getElementById('overlay');
  var lastFocus = null;

  // ── Mobile menu ──
  function setMenu(open) {
    btn.classList.toggle('open', open);
    overlay.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.classList.toggle('menu-open', open);
    if (open) {
      overlay.removeAttribute('inert');
      lastFocus = document.activeElement;
      var first = overlay.querySelector('a');
      if (first) first.focus({ preventScroll: true });
    } else {
      overlay.setAttribute('inert', '');
      if (lastFocus) btn.focus({ preventScroll: true });
    }
  }
  btn.addEventListener('click', function () { setMenu(!overlay.classList.contains('open')); });
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay || e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overlay.classList.contains('open')) setMenu(false);
  });
  window.matchMedia('(min-width:1100px)').addEventListener('change', function (e) {
    if (e.matches && overlay.classList.contains('open')) setMenu(false);
  });

  // ── Scroll reveal ──
  var animated = document.querySelectorAll('.reveal, .stagger');
  document.querySelectorAll('.stagger').forEach(function (group) {
    Array.prototype.forEach.call(group.children, function (child, i) {
      child.style.setProperty('--i', i);
    });
  });
  if ('IntersectionObserver' in window) {
    var revealObs = new IntersectionObserver(function (entries, o) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target); }
      });
    }, { threshold: 0.1 });
    animated.forEach(function (el) { revealObs.observe(el); });
  } else {
    animated.forEach(function (el) { el.classList.add('in'); });
  }

  // ── Active section highlighting ──
  var links = document.querySelectorAll('[data-nav]');
  var sections = Array.prototype.map.call(
    document.querySelectorAll('section[id]'), function (s) { return s; });
  if ('IntersectionObserver' in window) {
    var navObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) {
          var on = a.getAttribute('href') === '#' + e.target.id;
          a.classList.toggle('is-active', on);
          if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { navObs.observe(s); });
  }

  // ── Mobile book bar (after the hero) ──
  var bar = document.getElementById('bookBar');
  var hero = document.getElementById('hero');
  if (bar && hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var on = !entries[0].isIntersecting;
      bar.classList.toggle('show', on);
      document.body.classList.toggle('has-bar', on);
    }).observe(hero);
  }

  // ── Reviews carousel buttons ──
  var track = document.getElementById('reviewTrack');
  document.querySelectorAll('[data-scroll]').forEach(function (b) {
    b.addEventListener('click', function () {
      var card = track.querySelector('.review-card');
      var step = card ? card.offsetWidth + 14 : 340;
      track.scrollBy({ left: step * Number(b.getAttribute('data-scroll')), behavior: 'smooth' });
    });
  });

  // ── Gallery lightbox ──
  var lb = document.getElementById('lightbox');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.fade-card'));
  var idx = 0;
  if (lb && typeof lb.showModal === 'function') {
    var lbImg = lb.querySelector('img');
    var lbCap = lb.querySelector('.lightbox-cap');
    var show = function (i) {
      idx = (i + cards.length) % cards.length;
      var img = cards[idx].querySelector('img');
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt;
      lbCap.textContent = img.alt;
    };
    cards.forEach(function (c, i) {
      c.addEventListener('click', function () { show(i); lb.showModal(); });
    });
    lb.querySelector('.lb-close').addEventListener('click', function () { lb.close(); });
    lb.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1); });
    lb.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  } else {
    cards.forEach(function (c) { c.style.cursor = 'default'; });
  }

  // ── Instagram toast (once per session, dismissible) ──
  var toast = document.getElementById('igToast');
  var seen = false;
  try { seen = sessionStorage.getItem('igToast') === '1'; } catch (e) {}
  if (toast && !seen) {
    setTimeout(function () { toast.classList.add('show'); }, 5000);
    var hide = function () {
      toast.classList.remove('show');
      try { sessionStorage.setItem('igToast', '1'); } catch (e) {}
    };
    setTimeout(hide, 14000);
    toast.querySelector('button').addEventListener('click', hide);
  }
})();
