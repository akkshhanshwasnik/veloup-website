// VeloUp chat assistant: a launcher button and a chat panel on every page.
// Answers come from boards.veloup.in/api/site-chat (an AI model); the contact form posts to /api/site-lead
// and never goes to the AI. The chat is kept for this browser tab only (sessionStorage).
(function () {
  'use strict';
  var cfg = window.config || {};
  var API = cfg.agentApi;
  if (!API || !window.fetch) { return; }
  var KEY = 'veloup-agent';
  var GREETING = "Hi! I'm VeloUp's assistant. Ask me anything about our AI assistants for your business, or tell me what you do and I'll suggest what fits.";
  var SUGGESTIONS = ['What do you offer?', 'How much does it cost?', 'Which service fits my business?'];

  var state = load();
  function load() {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || { messages: [], open: false }; }
    catch (e) { return { messages: [], open: false }; }
  }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: chat just won't persist */ } }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    return n;
  }

  // ----- markup -----
  var launcher = el('button', 'agent-launcher');
  launcher.type = 'button';
  launcher.setAttribute('aria-controls', 'agent-panel');
  launcher.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/></svg><span class="agent-launcher-text">Ask us</span>';

  var panel = el('div', 'agent-panel'); // not <section>: the site pads every section
  panel.id = 'agent-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Chat with the VeloUp assistant');
  panel.innerHTML =
    '<header class="agent-head"><div><p class="agent-title">VeloUp assistant</p><p class="agent-sub">AI answers · it can make mistakes</p></div>' +
    '<button type="button" class="agent-close" aria-label="Close chat">&times;</button></header>' +
    '<div class="agent-log" role="log" aria-live="polite"></div>' +
    '<div class="agent-chips"></div>' +
    '<form class="agent-form" autocomplete="off"><label class="visually-hidden" for="agent-input">Your message</label>' +
    '<input id="agent-input" maxlength="800" placeholder="Type your question…" enterkeyhint="send">' +
    '<button type="submit" aria-label="Send">&#10148;</button></form>' +
    '<p class="agent-note">Answers come from a free AI model whose provider, outside India, may keep and learn from what you type. Please don\'t share personal details here. For adults (18+). <a href="privacy.html">Privacy policy</a></p>';
  document.body.appendChild(launcher);
  document.body.appendChild(panel);

  var log = panel.querySelector('.agent-log');
  var chips = panel.querySelector('.agent-chips');
  var form = panel.querySelector('.agent-form');
  var input = panel.querySelector('#agent-input');
  var busy = false;

  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function bubble(role, text) {
    var b = el('p', 'agent-msg agent-' + role, text);
    log.appendChild(b);
    scrollDown();
    return b;
  }

  function bookHref() { return cfg.bookingLink || 'contact.html'; }
  function waHref() { var a = document.querySelector('.wa-float'); return a ? a.href : 'contact.html'; }

  function actions(list) {
    if (!list || !list.length) { return; }
    var row = el('div', 'agent-actions');
    list.forEach(function (a) {
      if (a === 'lead') { var b = el('button', 'agent-btn', 'Leave your details'); b.type = 'button'; b.addEventListener('click', leadForm); row.appendChild(b); return; }
      var link = el('a', 'agent-btn', a === 'book' ? 'Book a free 15-minute call' : 'Chat on WhatsApp');
      link.href = a === 'book' ? bookHref() : waHref();
      if (/^https?:/.test(link.href) && link.hostname !== location.hostname) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
      row.appendChild(link);
    });
    log.appendChild(row);
    scrollDown();
  }

  function render() {
    log.innerHTML = '';
    bubble('bot', GREETING);
    state.messages.forEach(function (m) { bubble(m.role === 'user' ? 'user' : 'bot', m.content); if (m.actions) { actions(m.actions); } });
    chips.hidden = state.messages.length > 0;
  }

  SUGGESTIONS.forEach(function (s) {
    var c = el('button', 'agent-chip', s); c.type = 'button';
    c.addEventListener('click', function () { send(s); });
    chips.appendChild(c);
  });

  function send(text) {
    text = text.trim().slice(0, 800);
    if (!text || busy) { return; }
    busy = true;
    chips.hidden = true;
    state.messages.push({ role: 'user', content: text });
    save();
    bubble('user', text);
    var typing = el('p', 'agent-msg agent-bot agent-typing');
    typing.innerHTML = '<i></i><i></i><i></i><span class="visually-hidden">The assistant is typing</span>';
    log.appendChild(typing); scrollDown();
    var history = state.messages.slice(-12).map(function (m) { return { role: m.role, content: m.content }; });

    fetch(API + '/site-chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: history }) })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (d) {
        typing.remove();
        if (!d.reply) { bubble('error', d.error || "Sorry, I couldn't answer just now. You can message us on WhatsApp."); actions(['whatsapp']); return; }
        state.messages.push({ role: 'assistant', content: d.reply, actions: d.actions || [] });
        save();
        bubble('bot', d.reply);
        actions(d.actions);
      })
      .catch(function () { typing.remove(); bubble('error', "I can't connect right now. Please message us on WhatsApp."); actions(['whatsapp']); })
      .then(function () { busy = false; });
  }

  // ----- contact form: goes to the team's lead board, never to the AI -----
  function leadForm() {
    if (log.querySelector('.agent-lead')) { log.querySelector('.agent-lead input').focus(); return; }
    var f = el('form', 'agent-lead');
    f.innerHTML =
      '<p class="agent-lead-title">We\'ll get back to you</p>' +
      '<label>Your name<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label>' +
      '<label>Business (optional)<input name="business" maxlength="150" autocomplete="organization"></label>' +
      '<label>Phone / WhatsApp or email<input name="contact" required maxlength="200" autocomplete="tel"></label>' +
      '<input name="website" class="agent-hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      // notice at the point of collection (DPDP Act s.5): what we take, why, and where the rights are explained
      '<p class="agent-lead-notice">We\'ll save these details and your questions from this chat in our lead list, only to contact you about your enquiry. They don\'t go to the AI. You can ask us to delete them any time: see our <a href="privacy.html">privacy policy</a>.</p>' +
      '<button type="submit" class="agent-btn">Send</button><p class="agent-lead-status" role="status"></p>';
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var status = f.querySelector('.agent-lead-status');
      var contact = f.elements.contact.value.trim();
      var isEmail = contact.indexOf('@') > 0;
      if (!isEmail && contact.replace(/\D/g, '').length < 8) { status.textContent = 'Please enter a phone number or an email.'; return; }
      f.querySelector('button').disabled = true;
      status.textContent = 'Sending…';
      fetch(API + '/site-lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        name: f.elements.name.value, business: f.elements.business.value,
        phone: isEmail ? '' : contact, email: isEmail ? contact : '', website: f.elements.website.value,
        note: 'From the website chat: ' + state.messages.filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.content; }).join(' / ').slice(0, 400)
      }) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (d) {
          if (d.ok) { f.replaceWith(el('p', 'agent-msg agent-bot', 'Thank you! The VeloUp team will contact you soon.')); scrollDown(); return; }
          status.textContent = d.error || 'Something went wrong. Please message us on WhatsApp.';
          f.querySelector('button').disabled = false;
        })
        .catch(function () { status.textContent = "Couldn't send. Please message us on WhatsApp."; f.querySelector('button').disabled = false; });
    });
    log.appendChild(f);
    scrollDown();
    f.elements.name.focus();
  }

  // ----- open / close -----
  function setOpen(open) {
    state.open = open; save();
    panel.classList.toggle('is-open', open);
    launcher.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('agent-open', open);
    if (open) { scrollDown(); input.focus(); } else { launcher.focus(); }
  }
  launcher.addEventListener('click', function () { setOpen(!state.open); });
  panel.querySelector('.agent-close').addEventListener('click', function () { setOpen(false); });
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); } });
  form.addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; send(v); });

  render();
  if (state.open) { panel.classList.add('is-open'); launcher.setAttribute('aria-expanded', 'true'); document.documentElement.classList.add('agent-open'); }
  else { launcher.setAttribute('aria-expanded', 'false'); }
})();
