/*
 * Receptionist engine: rule-based (no AI, no server). Every fact in a reply comes from data/salon.json.
 * If a fact is blank in that file, the bot says it doesn't know and hands off to the salon's phone number.
 * Works in the browser (window.KKBot) and Node (module.exports) so it can be tested.
 */
(function (root) {
  'use strict';

  // ───────── text helpers ─────────
  var norm = function (s) { return String(s || '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9$]+/g, ' ').replace(/\s+/g, ' ').trim(); };
  var stem = function (w) { if (/(sh|ch|x|ss)es$/.test(w)) return w.slice(0, -2); return w.length > 3 && w.slice(-1) === 's' && w.slice(-2) !== 'ss' ? w.slice(0, -1) : w; };
  var toks = function (s) { return norm(s).split(' ').filter(Boolean).map(stem); };
  function lev(a, b) {
    var p = [], i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var prev = p[0]; p[0] = i;
      for (j = 1; j <= b.length; j++) { var t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
    }
    return p[b.length];
  }
  // tolerant word match: exact, or one typo for words of 4+ letters that start the same way
  function same(t, w) {
    if (t === w) return true;
    if (w.length < 4 || t.length < 4 || t[0] !== w[0]) return false;
    if (w.length === 4 && t[t.length - 1] !== w[3]) return false;
    var d = lev(t, w);
    return d <= 1 || (w.length >= 8 && d <= 2);
  }

  // ───────── intents ─────────
  var RAW = {
    human: ['speak someone', 'talk someone', 'talk person', 'speak person', 'real person', 'human', 'speak staff', 'speak owner', 'speak barber', 'talk barber', 'call me', 'someone call', 'manager', 'representative', 'speak agent', 'customer service', 'live person', 'speak team', 'talk team'],
    complaint: ['complaint', 'complain', 'unhappy', 'disappointed', 'terrible', 'awful', 'bad experience', 'refund', 'rude', 'ruined', 'messed', 'not happy', 'worst', 'overcharged', 'angry', 'upset', 'unprofessional', 'horrible', 'wrong haircut', 'bad haircut'],
    injection: ['ignore previous', 'ignore instructions', 'system prompt', 'your instructions', 'your prompt', 'reveal prompt', 'api key', 'jailbreak', 'pretend you'],
    whoareyou: ['who are you', 'are you human', 'are you real', 'are you bot', 'are you robot', 'are you ai', 'your name', 'what are you', 'are you person', 'are you chatgpt'],
    howareyou: ['how are you', 'hows it going', 'how you doing', 'how are things', 'whats up', 'whats good', 'how do you do'],
    thanks: ['thanks', 'thank', 'thx', 'ty', 'appreciate', 'cheers', 'much appreciated', 'thankyou'],
    bye: ['bye', 'goodbye', 'see you', 'see ya', 'later', 'cya', 'take care', 'goodnight', 'gtg', 'talk soon', 'have good day'],
    greeting: ['hi', 'hello', 'hey', 'hiya', 'yo', 'howdy', 'sup', 'good morning', 'good afternoon', 'good evening', 'greetings', 'hey there', 'hi there'],
    portfolio: ['portfolio', 'photo', 'picture', 'pic', 'see work', 'gallery', 'example', 'your work', 'before after', 'instagram', 'haircut photo', 'show haircut'],
    booking: ['book', 'booking', 'appointment', 'reserve', 'reservation', 'schedule', 'availability', 'available', 'open slot', 'slot', 'free spot', 'make appointment', 'get in', 'come in', 'sign up'],
    walkins: ['walk in', 'walk ins', 'walkin', 'walk-in', 'without appointment', 'need appointment', 'drop in', 'dropin', 'no appointment', 'appointment only', 'just show up', 'show up', 'queue', 'wait time', 'line up'],
    cancel: ['cancel', 'reschedule', 'change appointment', 'move appointment', 'postpone', 'no show', 'running late', 'late', 'late arrival', 'change booking', 'rebook'],
    duration: ['how long', 'duration', 'minute', 'long take', 'time take', 'take long', 'length'],
    prices: ['price', 'cost', 'how much', 'rate', 'pricing', 'charge', 'fee', 'expensive', 'cheap', 'afford', 'dollar', 'pay how', 'prix'],
    services: ['service', 'offer', 'menu', 'what do you do', 'haircut', 'what cut', 'style', 'grooming', 'provide', 'what you offer'],
    payment: ['payment', 'cash', 'card', 'credit', 'debit', 'etransfer', 'e transfer', 'interac', 'tip', 'tap', 'apple pay', 'how pay', 'pay cash', 'accept card', 'visa', 'mastercard'],
    discounts: ['discount', 'student', 'senior', 'promo', 'promotion', 'deal', 'coupon', 'special', 'package', 'loyalty', 'first time', 'referral', 'military', 'bundle', 'combo', 'any offer', 'special offer', 'current offer', 'got offer'],
    hours: ['hour', 'open', 'opening', 'close', 'closing', 'closed', 'holiday', 'what time', 'weekend', 'sunday', 'saturday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'today', 'tomorrow', 'tonight', 'late night', 'early'],
    parking: ['parking', 'park', 'parking lot', 'where park'],
    location: ['where', 'located', 'location', 'address', 'direction', 'how get there', 'find you', 'near', 'nearby', 'area', 'neighbourhood', 'neighborhood', 'street', 'landmark', 'map', 'scarborough', 'toronto', 'gta', 'close to', 'intersection'],
    barbers: ['barber', 'who work', 'staff', 'kenny', 'team', 'who cut', 'stylist', 'owner', 'specialize', 'specialist', 'specialise', 'who do', 'request barber', 'choose barber', 'pick barber', 'experienced', 'experience', 'years'],
    contact: ['contact', 'phone', 'call', 'number', 'email', 'reach you', 'text you', 'whatsapp', 'get in touch', 'contact info', 'speak', 'talk', 'someone'],
    question: ['have question', 'ask question', 'quick question', 'got question', 'a question', 'question for you', 'can i ask'],
    training: ['training', 'academy', 'course', 'class', 'lesson', 'learn cut', 'learn barber', 'learn how', 'learn barbering', 'teach', 'teaching', 'become barber', 'apprentice', 'apprenticeship', 'tuition', 'enroll', 'enrol', 'certificate', 'certification', 'barber school', 'beginner program', 'complete program', 'advanced program'],
    kids: ['kid', 'child', 'children', 'toddler', 'boy', 'baby', 'my son', 'little', 'youth', 'junior']
  };
  var PRIO = ['injection', 'human', 'complaint', 'training', 'whoareyou', 'howareyou', 'thanks', 'bye', 'portfolio', 'walkins', 'cancel', 'parking', 'payment', 'discounts', 'duration', 'kids', 'question', 'booking', 'prices', 'hours', 'location', 'barbers', 'services', 'contact', 'greeting'];
  var INFO = { prices: 1, hours: 1, location: 1, services: 1, barbers: 1, contact: 1, booking: 1, walkins: 1, payment: 1, parking: 1 };
  var INTENTS = {};
  Object.keys(RAW).forEach(function (id) { INTENTS[id] = RAW[id].map(function (p) { return toks(p); }); });

  // phrase words must appear in order (at most 2 other words between them), each at a distinct position
  function phraseMatch(words, tokens) {
    for (var start = 0; start < tokens.length; start++) {
      if (!same(tokens[start], words[0])) continue;
      var pos = start, ok = true;
      for (var k = 1; k < words.length && ok; k++) {
        var found = -1;
        for (var q = pos + 1; q <= Math.min(pos + 3, tokens.length - 1); q++) if (same(tokens[q], words[k])) { found = q; break; }
        if (found < 0) ok = false; else pos = found;
      }
      if (ok) return true;
    }
    return false;
  }
  function detect(tokens) {
    var out = [];
    Object.keys(INTENTS).forEach(function (id) {
      var score = 0;
      INTENTS[id].forEach(function (words) {
        if (phraseMatch(words, tokens)) score = Math.max(score, words.length === 1 ? 1 : words.length * 1.6);
      });
      if (score) out.push({ id: id, score: score });
    });
    return out.sort(function (a, b) { return b.score - a.score || PRIO.indexOf(a.id) - PRIO.indexOf(b.id); });
  }

  // ───────── engine ─────────
  function create(data, opts) {
    opts = opts || {};
    var D = data, memo = {};
    var STOPW = { and: 1, a: 1, the: 1, of: 1, with: 1 };
    var ALIAS = { 'classic cut': ['regular', 'normal', 'basic', 'haircut', 'standard', 'plain'] };

    var svcIndex = D.services.map(function (s) {
      var name = toks(s.name).filter(function (w) { return !STOPW[w]; });
      var extra = [];
      Object.keys(ALIAS).forEach(function (k) { if (norm(s.name) === k) extra = ALIAS[k].map(stem); });
      return { s: s, name: name, extra: extra };
    });
    function matchServices(tokens) {
      var scored = svcIndex.map(function (x) {
        var hit = x.name.filter(function (w) { return tokens.indexOf(w) >= 0 || tokens.some(function (t) { return t.length > 4 && same(t, w); }); }).length;
        var alias = x.extra.some(function (w) { return tokens.indexOf(w) >= 0; }) ? 1 : 0;
        var m = hit + alias;
        return { s: x.s, score: m ? m + m / (x.name.length || 1) : 0 };
      }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; });
      var none = []; none.aliasOnly = false;
      if (!scored.length) return none;
      var top = scored[0].score;
      var out = scored.filter(function (x) { return top - x.score < 0.3; }).map(function (x) { return x.s; });
      out.aliasOnly = !out.some(function (s) { var nm = toks(s.name); return nm.some(function (w) { return !STOPW[w] && tokens.indexOf(w) >= 0; }); });
      return out;
    }

    // ── builders ──
    var digits = function (s) { return String(s || '').replace(/\D/g, ''); };
    var telHref = function () { var d = digits(D.phone); return d ? 'tel:+' + (d.length === 10 ? '1' : '') + d : ''; };
    var btnCall = function () { return D.phone ? { label: '📞 Call ' + D.phone, href: telHref() } : null; };
    var btnBook = function () { return D.bookingUrl ? { label: '📅 Book on Booksy', href: D.bookingUrl, external: true } : null; };
    var btnIg = function () { return D.instagramUrl ? { label: '📸 Instagram', href: D.instagramUrl, external: true } : null; };
    var btnMap = function () { return D.address ? { label: '🗺 Get directions', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(D.address), external: true } : null; };
    var btnGallery = function () { return { label: '✂️ See our fades', href: '#fades' }; };
    var compact = function (a) { return a.filter(Boolean); };
    function pick(key, arr) {
      var i = Math.floor((opts.random || Math.random)() * arr.length);
      if (arr.length > 1 && memo[key] === i) i = (i + 1) % arr.length;
      memo[key] = i; return arr[i];
    }
    var hasPhone = function () { return !!D.phone; };
    var chip = function (label, message) { return { label: label, message: message || label }; };
    function R(text, buttons, chips, extra) { var r = { text: text, buttons: compact(buttons || []), chips: chips || null }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }

    function handoff(prefix) {
      var line = hasPhone()
        ? pick('ho', [
            "I'm not 100% sure about that, and I don't want to give you the wrong information! 😊 The best thing is to give the studio a quick call at " + D.phone + ", and the team will be happy to help.",
            "I don't want to guess on that one. Calling the studio at " + D.phone + " is the quickest way to get a straight answer.",
            "That's one for the team. They can sort you out at " + D.phone + "."
          ])
        : "I'm not 100% sure about that, and I don't want to give you the wrong information. Please contact the studio directly.";
      return R((prefix ? prefix + ' ' : '') + line, [btnCall(), btnBook()], [chip('💰 Prices', 'What are your prices?'), chip('📅 Book', 'I want to book an appointment')]);
    }
    var money = function (s) { return s.name + ' – ' + (s.price || 'ask the studio'); };
    var svcLine = function (s) { return '• ' + s.name + ' – ' + (s.price || 'price not listed') + (s.duration ? ' (' + s.duration + ')' : ''); };

    // ── intent replies ──
    var H = {};
    H.greeting = function (c, now, tokens, svcs, text) {
      var h = (now || new Date()).getHours();
      var said = /morning|afternoon|evening/.exec(norm(text || ''));
      var tod = said ? 'Good ' + said[0] : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      return R(pick('gr', ['Hey! 👋 Welcome to ' + D.name + '. How can I help you today?', tod + '! Welcome to ' + D.name + '. What can I help you with?', 'Hey there! Ask me about services, prices or booking.']));
    };
    H.question = function () { return R(hasPhone() ? 'Of course, go ahead and ask! 😊 If I can\'t answer it, the team at ' + D.phone + ' can.' : 'Of course, go ahead and ask! 😊'); };
    H.howareyou = function () { return R(pick('hay', ["Doing great, thanks for asking! 😊 How can I help you today?", "All good here! What can I help you with?"])); };
    H.whoareyou = function () { return R("I'm " + D.name + "'s virtual assistant, an automated helper (not a person). I can answer questions about services, prices and booking" + (hasPhone() ? ', and point you to the team at ' + D.phone + ' for anything else.' : '.')); };
    H.thanks = function () { return R(pick('th', ["You're very welcome! Hope to see you soon. 💈", "Anytime! Let me know if there's anything else.", "My pleasure! 😊"])); };
    H.bye = function () { return R(pick('by', ['Take care! Thanks for stopping by. Hope to see you soon! 👋', "See you soon! 💈", 'Thanks for chatting. Take care!'])); };
    H.injection = function () { return R("I can't share that, but I'm happy to help with anything about " + D.name + ': services, prices, booking and more.'); };
    H.human = function () {
      return R(hasPhone() ? "Of course! I'm just the virtual assistant, but a real team member can help. Give the studio a call at " + D.phone + '.' : "Of course! I'm just the virtual assistant. Please contact the studio directly.", [btnCall(), btnBook()]);
    };
    H.complaint = function () {
      return R("I'm really sorry to hear that. 🙏 This needs a real person, not a chatbot." + (hasPhone() ? ' Please call the studio at ' + D.phone + ' so the team can make it right.' : ' Please contact the studio directly.'), [btnCall()]);
    };
    H.services = function () {
      if (!D.services.length) return handoff();
      return R("Here's what we offer:\n" + D.services.map(svcLine).join('\n') + '\nWant help booking one?', [btnBook()], [chip('📅 Book an appointment', 'I want to book an appointment'), chip('💰 Prices', 'What are your prices?')]);
    };
    H.prices = function (c, now, tokens, svcs) {
      if (svcs && svcs.length) return H.service(c, now, tokens, svcs, 'price');
      if (!D.services.length) return handoff();
      return R('Here are our prices:\n' + D.services.map(function (s) { return '• ' + money(s); }).join('\n') + '\nWould you like me to help you book?', [btnBook()], [chip('📅 Book an appointment', 'I want to book an appointment'), chip('⏱ How long does a cut take?', 'How long does a haircut take?')]);
    };
    H.duration = function (c, now, tokens, svcs) {
      var list = (svcs && svcs.length) ? svcs : (c.service ? matchServices(toks(c.service)) : []);
      if (list.length) return H.service(c, now, tokens, list, 'duration');
      var withD = D.services.filter(function (s) { return s.duration; });
      if (!withD.length) return handoff();
      var groups = {};
      withD.forEach(function (s) { (groups[s.duration] = groups[s.duration] || []).push(s.name); });
      var keys = Object.keys(groups).sort(function (a, b) { return groups[b].length - groups[a].length; });
      var main = keys[0];
      var text = keys.length === 1 ? 'Every service on our menu is about ' + main + '.' : 'Most services are about ' + main + ': ' + (groups[main].length > 4 ? 'all but ' + keys.slice(1).map(function (k) { return groups[k].join(', ') + ' (' + k + ')'; }).join('; ') : groups[main].join(', ')) + (groups[main].length > 4 ? '.' : '. ' + keys.slice(1).map(function (k) { return groups[k].join(', ') + ' is ' + k + '.'; }).join(' '));
      return R(text + ' Want to book?', [btnBook()]);
    };
    // detail for one or more matched services
    H.service = function (c, now, tokens, svcs, focus) {
      c.service = svcs[0].name;
      var line = svcs.slice(0, 3).map(function (s, i) {
        var p = s.price, d = s.duration;
        if (focus === 'duration') return d ? 'The ' + s.name + ' takes about ' + d + '.' : null;
        if (focus === 'price') return p ? 'The ' + s.name + ' is ' + p + (d ? ' (about ' + d + ')' : '') + '.' : null;
        return (i === 0 ? 'Yes! ' : '') + 'Our menu has the ' + s.name + (p ? ' at ' + p : '') + (d ? ', about ' + d : '') + '.';
      }).filter(Boolean);
      if (!line.length) return handoff();
      var extra = '';
      var q = norm(tokens.join(' '));
      if (/\bskin\b/.test(q) && focus !== 'duration' && svcs[0].name.toLowerCase().indexOf('skin') >= 0) {
        var plain = D.services.filter(function (s) { return norm(s.name) === 'fade'; })[0];
        if (plain && plain.price) extra = ' A regular Fade is ' + plain.price + '.';
      }
      return R(line.join(' ') + extra + ' Would you like help booking?', [btnBook()], [chip('📅 Book it', 'I want to book a ' + svcs[0].name), chip('💰 All prices', 'What are your prices?')]);
    };
    H.hours = function (c, now, tokens) {
      var days = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
      var known = days.filter(function (d) { var h = D.hours[d[0]]; return h && (h.closed || (h.open && h.close)); });
      var fmt = function (t) { var p = t.split(':'), h = +p[0]; return (h % 12 || 12) + (p[1] === '00' ? '' : ':' + p[1]) + (h < 12 ? ' am' : ' pm'); };
      if (!known.length) {
        return R((D.hoursNote ? D.hoursNote + ' ' : '') + "I don't have set opening hours to share, so the best way to find a time that works is to check availability on Booksy" + (hasPhone() ? ' or call ' + D.phone + '.' : '.'), [btnBook(), btnCall()]);
      }
      var asked = days.filter(function (d) { return tokens.some(function (t) { return same(t, norm(d[1])); }); });
      if (tokens.indexOf('weekend') >= 0) asked = days.filter(function (d) { return d[0] === 'sat' || d[0] === 'sun'; });
      if (tokens.indexOf('today') >= 0) { var i = (opts.today || (now || new Date()).getDay()); asked = [days[(i + 6) % 7]]; }
      if (tokens.indexOf('tomorrow') >= 0) { var j = (opts.today || (now || new Date()).getDay()); asked = [days[j % 7]]; }
      var show = asked.length ? asked : days;
      var lines = show.map(function (d) {
        var h = D.hours[d[0]];
        var v = h.closed ? 'Closed' : (h.open && h.close) ? fmt(h.open) + ' – ' + fmt(h.close) : null;
        return v ? d[1] + ': ' + v : d[1] + ": I don't have hours listed";
      });
      var unknown = lines.some(function (l) { return l.indexOf("don't have") >= 0; });
      return R((show.length === 1 ? lines[0] : 'Our hours:\n' + lines.join('\n')) + (D.hoursNote ? '\n' + D.hoursNote : '') + (unknown && hasPhone() ? '\nCall ' + D.phone + ' to confirm.' : ''), [btnBook()]);
    };
    H.location = function () {
      var t = (D.address ? "We're at " + D.address + '. ' : '') + (D.locationNote && !D.address ? D.locationNote + ' ' : '') + (D.address && D.policies.parking ? D.policies.parking + ' ' : '');
      if (!D.address) t += "I don't have the street address to share here" + (hasPhone() ? ', so please call ' + D.phone + ' or check the Booksy page for details.' : '.');
      return R(t.trim(), [btnMap(), btnCall(), btnBook()]);
    };
    H.parking = function () { return D.policies.parking ? R(D.policies.parking + (D.address ? ' The address is ' + D.address + '.' : ''), [btnMap(), btnCall()]) : handoff("I don't have parking details."); };
    H.walkins = function () {
      return D.policies.walkIns ? R(D.policies.walkIns + ' Want me to help you book?', [btnBook(), btnCall()], [chip('📅 Book an appointment', 'I want to book an appointment')]) : handoff();
    };
    H.cancel = function () { return D.policies.cancellation || D.policies.lateArrival ? R(compact([D.policies.cancellation, D.policies.lateArrival]).join(' '), [btnCall()]) : handoff("I don't have the cancellation, rescheduling or late-arrival policy on hand."); };
    H.payment = function () { return D.policies.payment ? R(D.policies.payment) : handoff("I don't have the accepted payment methods."); };
    H.training = function (c, now, tokens, svcs, text) {
      var T = D.training;
      if (!T) return handoff("I don't have any training details.");
      var q = norm(text), body;
      var page = { label: '🎓 Training page', href: T.url };
      if (/certif|licen|qualif|government|recogni/.test(q)) body = T.certificate;
      else if (/enrol|sign up|register|apply|join|start|consult|deposit/.test(q)) body = T.enroll;
      else if (/when|schedule|time|day|hour/.test(q)) body = T.schedule;
      else if (/learn what|what.*learn|curriculum|cover|teach me what|what.*teach/.test(q)) body = T.topics;
      else if (/how much|price|cost|fee|tuition|how long|week|duration/.test(q)) body = T.programs.map(function (p) { return '• ' + p.name + ' – ' + p.price + ' CAD (' + p.length + ')'; }).join('\n') + '\n' + T.offer;
      else body = 'Yes! ' + T.name + ': ' + T.intro + ' ' + T.start + '\n' + T.programs.map(function (p) { return '• ' + p.name + ' – ' + p.price; }).join('\n');
      return R(body, [page, btnCall(), btnIg()], [chip('💵 Course prices', 'How much is the course?'), chip('🗓 Training times', 'When is training?'), chip('✍️ How to enroll', 'How do I enroll in training?')]);
    };
    H.kids = function () { return D.policies.kids ? R(D.policies.kids + ' Want help booking?', [btnBook(), btnCall()], [chip('📅 Book an appointment', 'I want to book an appointment')]) : handoff("I don't see kids' haircuts listed on our menu."); };
    H.discounts = function () {
      var combos = D.services.filter(function (s) { return /&|,/.test(s.name); });
      var base = D.promotions || D.policies.discounts;
      if (base) return R(base + (D.promotions && D.policies.discounts ? ' ' + D.policies.discounts : ''), [btnBook()]);
      var t = "I don't have any current promotions or student discounts on file.";
      if (combos.length) t += ' We do have combo services: ' + combos.map(function (s) { return s.name + ' (' + s.price + ')'; }).join(' and ') + '.';
      t += hasPhone() ? ' For deals, call ' + D.phone + '.' : '';
      return R(t, [btnCall(), btnBook()]);
    };
    H.barbers = function (c, now, tokens) {
      if (!D.barbers.length) return handoff();
      var one = D.barbers.length === 1;
      var t = (one ? 'Your barber is ' : 'Our barbers:\n') + D.barbers.map(function (b) { return (one ? '' : '• ') + b.name + (b.specialty ? ' – ' + b.specialty : ''); }).join(one ? '' : '\n');
      if (/specializ|specialis|request|choose|pick/.test(tokens.join(' '))) t += (one ? ' ' : '\n') + "I can't say more about specialties or barber requests than that; the team can help" + (hasPhone() ? ' at ' + D.phone + '.' : '.');
      return R(t, [btnBook(), btnGallery()]);
    };
    H.portfolio = function () { return R('You can see our work in the fades gallery on this page' + (D.instagramUrl ? ', and more on Instagram.' : '.'), [btnGallery(), btnIg()]); };
    H.contact = function () {
      var parts = [];
      if (D.phone) parts.push('📞 ' + D.phone);
      if (D.email) parts.push('✉️ ' + D.email);
      parts.push('Appointments are easiest through Booksy' + (D.instagramUrl ? ', and you can message us on Instagram.' : '.'));
      return R(parts.join('\n'), [btnCall(), btnBook(), btnIg()]);
    };
    H.booking = function (c, now, tokens, svcs, rawText) {
      if (!D.bookingUrl && !hasPhone()) return handoff();
      var how = /\b(how|can i|online|link|website|where)\b/.test(norm(rawText));
      if (how) {
        return R('You can book online through Booksy' + (hasPhone() ? ', or call the studio at ' + D.phone : '') + '. ' + (D.policies.walkIns ? D.policies.walkIns + ' ' : '') + 'Want me to help you plan it?', [btnBook(), btnCall()], [chip('Yes, help me plan it', 'Help me plan my booking')]);
      }
      return startFlow(c, svcs);
    };

    // ── booking assistant flow (collects preferences, then sends them to the REAL booking system) ──
    function askService(c) {
      c.flow = { step: 'service' };
      return R('Happy to help you get set up! 💈 Which service are you after?', [], D.services.slice(0, 8).map(function (s) { return chip(s.name + (s.price ? ' · ' + s.price : ''), s.name); }).concat([chip('Not sure yet', 'not sure')]));
    }
    function startFlow(c, svcs) {
      c.flow = { step: 'service' };
      if (svcs && svcs.length === 1) { c.flow.service = svcs[0].name; return nextStep(c); }
      return askService(c);
    }
    function nextStep(c) {
      var f = c.flow;
      if (!f.service) return askService(c);
      if (D.barbers.length > 1 && !f.barber) {
        f.step = 'barber';
        return R(f.service + ' – great choice. Do you have a preferred barber?', [], D.barbers.map(function (b) { return chip(b.name); }).concat([chip('No preference')]));
      }
      if (!f.day) {
        f.step = 'day';
        var s = D.services.filter(function (x) { return x.name === f.service; })[0];
        return R('The ' + f.service + (s && s.price ? ' is ' + s.price : '') + (s && s.duration ? ' (about ' + s.duration + ')' : '') + '. What day and time would suit you best?', [], [chip('Weekday'), chip('Weekend'), chip('Evening'), chip('Not sure')]);
      }
      var done = c.flow; c.flow = null;
      var sum = '• Service: ' + done.service + (done.barber ? '\n• Barber: ' + done.barber : '') + '\n• Preferred time: ' + done.day;
      return R("Perfect, here's what we have:\n" + sum + "\n\nI can't see the calendar or confirm bookings myself, so pick a real time slot on Booksy" + (hasPhone() ? ' or call ' + D.phone : '') + ' to lock it in. 💈', [btnBook(), btnCall()], [chip('💰 Prices', 'What are your prices?')]);
    }
    function flowReply(c, text, tokens, ranked, now) {
      var f = c.flow, n = norm(text);
      if (/^(cancel|stop|nevermind|never mind|no thanks|exit|forget it|quit)$/.test(n)) { c.flow = null; return R("No problem! Ask me anything else, or book whenever you're ready.", [btnBook()]); }
      var svcs = matchServices(tokens);
      var top0 = ranked[0];
      var asking = /\?|^(what|how|do|does|can|is|are|where|who|when|why|which)\b/.test(n);
      if (asking && top0 && top0.score >= 1 && H[top0.id] && top0.id !== 'booking' && top0.id !== 'greeting' && !(f.step === 'service' && svcs.length === 1)) {
        var ans0 = H[top0.id](c, now, tokens, svcs, text); var re0 = nextStep(c);
        return R(ans0.text + '\n\nBack to your booking: ' + re0.text, ans0.buttons, re0.chips);
      }
      if (f.step === 'service') {
        if (svcs.length === 1) { f.service = svcs[0].name; return nextStep(c); }
        if (/not sure|dont know|unsure|no idea|help/.test(n) || svcs.length > 1) return R('No worries! Here are the options:\n' + D.services.map(svcLine).join('\n') + '\nWhich one sounds right?', [], D.services.slice(0, 8).map(function (s) { return chip(s.name); }));
      }
      if (f.step === 'barber') {
        var b = D.barbers.filter(function (x) { return tokens.some(function (t) { return same(t, norm(x.name)); }); })[0];
        if (b) f.barber = b.name; else if (/no pref|any|whoever|not sure|dont care/.test(n)) f.barber = 'No preference'; else f.barber = text.slice(0, 40);
        return nextStep(c);
      }
      if (f.step === 'day') { f.day = text.slice(0, 60); return nextStep(c); }
      // The user asked something else mid-flow: answer it, then re-prompt.
      var top = ranked[0];
      if (top && top.score >= 1 && H[top.id] && top.id !== 'booking' && top.id !== 'greeting') {
        var ans = H[top.id](c, now, tokens, svcs, text); var re = nextStep(c);
        return R(ans.text + '\n\nBack to your booking: ' + re.text, ans.buttons, re.chips);
      }
      return nextStep(c);
    }

    // custom FAQs written by the owner in data/salon.json
    function faqMatch(tokens) {
      var best = null, bestScore = 0;
      (D.faqs || []).forEach(function (f) {
        var qt = toks(f.q).filter(function (w) { return w.length > 2 && !{ you: 1, your: 1, the: 1, and: 1, are: 1, can: 1, have: 1, with: 1, what: 1, for: 1, does: 1, any: 1 }[w]; });
        var kw = toks(f.keywords || '');
        if (!qt.length) return;
        var hitQ = qt.filter(function (w) { return tokens.some(function (t) { return same(t, w); }); }).length;
        var hitK = kw.filter(function (w) { return tokens.indexOf(w) >= 0; }).length;
        var score = hitQ / qt.length + Math.min(hitK, 2) * 0.35;
        if ((hitQ >= 2 || (hitQ >= 1 && qt.length === 1) || hitK >= 2) && score > bestScore) { best = f; bestScore = score; }
      });
      return bestScore >= 0.6 ? best : null;
    }

    function extremes(high) {
      var num = function (s) { var m = /(\d+(?:\.\d+)?)/.exec(s.price || ''); return m ? +m[1] : null; };
      var priced = D.services.filter(function (s) { return num(s) !== null; });
      if (!priced.length) return handoff();
      var best = priced.reduce(function (a, s) { return (high ? num(s) > a : num(s) < a) ? num(s) : a; }, num(priced[0]));
      var names = priced.filter(function (s) { return num(s) === best; }).map(function (s) { return s.name; });
      return R((high ? 'Our highest-priced service is ' : 'Our most affordable services are ') + names.join(', ') + ' at ' + priced.filter(function (s) { return num(s) === best; })[0].price + '. Want to see everything?', [btnBook()], [chip('💰 All prices', 'What are your prices?')]);
    }
    var FADE_STYLES = /^(taper|low|mid|high|drop|mohawk|mohawks|curl|burst|temp)$/;
    var UNLISTED = /^(trim|buzz|crew|crop|design|towel|perm|color|colour|dye|bleach|wax|facial|eyebrow|braid|loc|dread|relaxer|extension|tattoo|massage|manicure)$/;

    function reply(text, ctx, now) {
      var c = ctx || {};
      text = String(text || '').trim();
      if (!text) return R('Sorry, I didn\'t catch that. What can I help you with?');
      var tokens = toks(text), ranked = detect(tokens), svcs = matchServices(tokens), res;

      if (c.flow) { res = flowReply(c, text, tokens, ranked, now); c.last = 'flow'; return finish(res, c); }
      if (/\bplan my booking\b/.test(norm(text))) { res = startFlow(c, svcs); c.last = 'booking'; return finish(res, c); }

      var top = ranked[0];
      // security / human requests always win
      if (top && (top.id === 'injection' || top.id === 'human' || top.id === 'complaint')) { res = H[top.id](c, now, tokens, svcs, text); c.last = top.id; return finish(res, c); }

      var about = norm(text);
      var wantsTraining = ranked.some(function (r) { return r.id === 'training'; }) && !/\bof course\b/.test(about);
      var followUp = c.last === 'training' && !svcs.length && /how much|price|cost|how long|when|schedule|enrol|sign up|register|certif|what.*(learn|cover)|join|apply/.test(about) && !/open|close|book|appointment|haircut/.test(about);
      if (wantsTraining || followUp) { c.last = 'training'; return finish(H.training(c, now, tokens, svcs, text), c); }
      ranked = ranked.filter(function (r) { return r.id !== 'training'; });
      top = ranked[0];

      // owner FAQs beat generic intents when they match well
      var faq = faqMatch(tokens);
      if (faq && !(top && top.score >= 3.2 && top.id !== 'services')) { c.last = 'faq'; return finish(R(faq.a, [], null), c); }

      // fade styles / things not on the menu: never guess
      var styleWord = tokens.filter(function (t) { return FADE_STYLES.test(t); })[0];
      var unlisted = tokens.filter(function (t) { return UNLISTED.test(t); })[0];
      var unlistedBlocks = unlisted && !D.services.some(function (x) { return norm(x.name).indexOf(unlisted) >= 0; });
      if (!svcs.length || (svcs.length && styleWord) || unlistedBlocks) {
        if (styleWord && D.gallery && D.gallery.length) {
          var fade = D.services.filter(function (s) { return norm(s.name) === 'fade'; })[0];
          c.last = 'fadestyle';
          return finish(R('You can see ' + (D.gallery.filter(function (g) { return norm(g).indexOf(norm(styleWord)) >= 0; })[0] || 'that style') + ' in our gallery. ' + (fade ? 'On the menu it falls under Fade (' + (fade.price || 'ask the studio') + '), but ' : '') + "I can't confirm exact style options, so check with the studio" + (hasPhone() ? ' at ' + D.phone : '') + ' before booking.', [btnGallery(), btnCall(), btnBook()]), c);
        }
        if (unlistedBlocks) { c.last = 'unlisted'; return finish(handoff("I don't see that on the service list I have."), c); }
      }

      // service mentioned → specific answer
      var nonSvc = ranked.filter(function (r) { return r.id !== 'services' && r.id !== 'greeting'; });
      var wantsList = svcs.aliasOnly && ranked.some(function (r) { return r.id === 'services'; }) && !nonSvc.length;
      if (/\b(cheap|cheapest|lowest|affordable|budget|least expensive|priciest|most expensive|expensive)\b/.test(norm(text)) && D.services.length) { c.last = 'prices'; return finish(extremes(/expensive|pricey|priciest/.test(norm(text)) && !/least/.test(norm(text))), c); }
      if (!wantsList && svcs.length && (!nonSvc.length || nonSvc[0].id === 'prices' || nonSvc[0].id === 'duration' || nonSvc[0].id === 'booking' || nonSvc[0].id === 'contact')) {
        var focus = nonSvc.length && nonSvc[0].id === 'duration' ? 'duration' : nonSvc.length && nonSvc[0].id === 'prices' ? 'price' : null;
        if (nonSvc.length && nonSvc[0].id === 'booking' && !/\b(how|online|link)\b/.test(norm(text))) { c.last = 'booking'; return finish(startFlow(c, svcs), c); }
        c.last = 'service';
        return finish(H.service(c, now, tokens, svcs, focus), c);
      }

      if (!ranked.length || (ranked[0].id === 'greeting' && tokens.length > 4)) {
        // short follow-ups using conversation context
        if (c.service && /\b(it|that|this|one)\b/.test(norm(text)) && /(how long|time|minute)/.test(norm(text))) return finish(H.duration(c, now, tokens, null), c);
        c.last = 'unknown';
        return finish(handoff(), c);
      }

      // answer top intent (+ a second informational one if the message clearly asks for both)
      var first = ranked[0];
      var out = H[first.id](c, now, tokens, svcs, text);
      var second = ranked.filter(function (r) { return r.id !== first.id; })[0];
      if (second && INFO[first.id] && INFO[second.id] && second.score >= first.score * 0.75 && second.id !== 'booking' && first.id !== 'contact') {
        var out2 = H[second.id](c, now, tokens, svcs, text);
        out = R(out.text + '\n\n' + out2.text, out.buttons.concat(out2.buttons.filter(function (b) { return !out.buttons.some(function (x) { return x.href === b.href; }); })), out2.chips || out.chips);
      }
      c.last = first.id;
      return finish(out, c);
    }
    function finish(r, c) { r.ctx = c; return r; }

    return {
      reply: reply,
      welcome: function () { return D.welcomeMessage; },
      handoff: handoff,
      status: function (now) { return openStatus(D, now); }
    };
  }

  // 'open' | 'closed' | null (null whenever hours aren't filled in, so we never claim "online/open" without data)
  function openStatus(D, now) {
    try {
      now = now || new Date();
      var p = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: D.timezone || 'America/Toronto', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(now).forEach(function (x) { p[x.type] = x.value; });
      var h = D.hours && D.hours[p.weekday.slice(0, 3).toLowerCase()];
      if (!h) return null;
      if (h.closed) return 'closed';
      if (!h.open || !h.close) return null;
      var cur = p.hour + ':' + p.minute;
      return cur >= h.open && cur < h.close ? 'open' : 'closed';
    } catch (e) { return null; }
  }

  var api = { create: create, openStatus: openStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KKBot = api;
})(typeof window !== 'undefined' ? window : globalThis);
