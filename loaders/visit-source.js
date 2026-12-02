/**
 * ChatGPT visit source, plus Academy trial and upgrade events. A later ad click replaces an earlier organic ChatGPT visit. An earlier ad visit stays.
 * https://schema.alanranger.com/loaders/visit-source.js
 * Loaded from the site header and the landing-page loader. The first touch stays in memory until performance or marketing cookies are accepted.
 * The OpenAI pixel is separate: it loads only after marketing cookies are accepted, and only on ad landings, order confirmations and the Academy trial return.
 */
(function () {
  if (window.__arpVisitSource) return;
  window.__arpVisitSource = true;
  var KEY = 'arp_signup_source_v1';
  var API = 'https://alanranger-modules.vercel.app/api/academy/signup-source';
  var ORDER_API = 'https://ai-geo-audit.vercel.app/api/aigeo/order-visit';
  var TRIAL = 'pln_academy-trial-30-days--wb7v0hbh';
  var ANNUAL = 'pln_academy-annual-membership-h57x0h8g';
  var PAID_PENCE = 7900;
  var pending = null;
  var ran = false;

  function allowed() {
    try {
      var read = window.getSquarespaceCookies;
      if (read) {
        var cookies = read();
        return !!(cookies && cookies.performance === 'accepted');
      }
      return document.cookie.indexOf('ss_performanceCookiesAllowed=true') !== -1;
    } catch (e) {
      return false;
    }
  }

  function readStored() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }

  function writeStored(payload) {
    localStorage.setItem(KEY, JSON.stringify(payload));
    document.cookie = 'arp_signup_src=' + encodeURIComponent(payload.src) + '; path=/; max-age=2592000; SameSite=Lax';
  }

  function consented() {
    return allowed() || marketingAllowed();
  }

  function paidMedium(medium) {
    return medium === 'cpc' || medium === 'paid';
  }

  function visitFromQuery() {
    var qp = new URLSearchParams(location.search || '');
    var source = (qp.get('utm_source') || '').trim().toLowerCase();
    if (source !== 'chatgpt') return null;
    var medium = (qp.get('utm_medium') || '').trim().toLowerCase();
    return {
      src: paidMedium(medium) ? 'chatgpt-ads' : 'chatgpt',
      utm_source: source,
      utm_medium: medium || null,
      utm_campaign: qp.get('utm_campaign') || null,
      utm_content: qp.get('utm_content') || null,
      landing_path: location.pathname || null,
      at: new Date().toISOString()
    };
  }

  function earlierTouch(stored) {
    return {
      src: stored.src,
      utm_source: stored.utm_source,
      utm_medium: stored.utm_medium,
      utm_campaign: stored.utm_campaign,
      utm_content: stored.utm_content,
      landing_path: stored.landing_path,
      at: stored.at
    };
  }

  function adReplacesOrganic(stored, next) {
    return !!(stored && stored.src === 'chatgpt' && next && next.src === 'chatgpt-ads');
  }

  function draftVisit() {
    var next = visitFromQuery();
    if (!next) return;
    var stored = readStored();
    if ((stored && stored.src === 'chatgpt-ads') || (pending && pending.src === 'chatgpt-ads')) return;
    if (adReplacesOrganic(stored, next) || adReplacesOrganic(pending, next)) {
      next.previous = earlierTouch(stored && stored.src === 'chatgpt' ? stored : pending);
      pending = next;
      return;
    }
    if (pending || stored) return;
    pending = next;
  }

  function commitVisit() {
    if (!consented() || !pending) return;
    var stored = readStored();
    if (stored && stored.src === 'chatgpt-ads') return;
    if (stored && !adReplacesOrganic(stored, pending)) return;
    writeStored(pending);
    pending = null;
  }

  function capture() {
    draftVisit();
    commitVisit();
  }

  function wait(ms) {
    return new Promise(function (done) { setTimeout(done, ms); });
  }

  function eventOnce(name, params, memberId) {
    var mark = 'arp_evt_' + name + (memberId ? '_' + memberId : '');
    try {
      if (localStorage.getItem(mark)) return;
      localStorage.setItem(mark, '1');
    } catch (e) {
      return;
    }
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: name }, params || {}));
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }

  function checkoutTrial() {
    var path = location.pathname || '';
    var search = location.search || '';
    return path.indexOf('/academy/dashboard') !== -1 && /[?&]fromCheckout=true(?:&|$)/.test(search) && /trial/i.test(search);
  }

  async function member() {
    var ms = window.$memberstackDom;
    if (!ms || typeof ms.getCurrentMember !== 'function') return null;
    try {
      var res = await ms.getCurrentMember();
      return (res && (res.data || res)) || null;
    } catch (e) {
      return null;
    }
  }

  function onTrial(person) {
    var plans = (person && person.planConnections) || [];
    return plans.some(function (plan) { return plan && plan.planId === TRIAL && plan.status !== 'CANCELED'; });
  }

  async function flush(person) {
    var stored = readStored();
    var id = person && (person.id || person.memberId);
    if (!stored || !id) return;
    await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        member_id: id,
        signup_source: stored.src,
        utm_source: stored.utm_source,
        utm_medium: stored.utm_medium,
        utm_campaign: stored.utm_campaign,
        utm_content: stored.utm_content,
        landing_path: stored.landing_path
      }),
      keepalive: true
    });
  }

  async function memberReady() {
    var n = 0;
    while (n < 24) {
      var person = await member();
      if (person && (person.id || person.memberId)) return person;
      n += 1;
      await wait(500);
    }
    return null;
  }

  async function run() {
    if (!consented()) return;
    capture();
    var person = await memberReady();
    var id = person && (person.id || person.memberId);
    var onLogin = onTrial(person) && /\/academy\/login/.test(location.pathname);
    if (checkoutTrial() || onLogin) eventOnce('trial_start', {}, id);
    if (/[?&]upgraded=1(?:&|$)/.test(location.search)) eventOnce('academy_upgrade', { value: 79, currency: 'GBP' }, id);
    await flush(person);
    await postOrder();
  }

  function readOrderNumber(doc) {
    var node = doc.querySelector('script#bootstrap-data');
    if (!node) return null;
    try {
      var data = JSON.parse(node.textContent || '');
      var raw = data && data.order && data.order.orderNumber;
      return raw == null ? null : String(raw);
    } catch (e) {
      return null;
    }
  }

  function onGiftConfirm() {
    return (location.pathname || '').indexOf('/checkout/gift-card-order-confirmed') !== -1;
  }

  async function giftOrderNumber() {
    var n = 0;
    while (n < 20) {
      var text = document.body ? document.body.innerText : '';
      var match = text.match(/Order Number:?\s*#?\s*(\d{1,6})/i);
      if (match) return match[1];
      n += 1;
      await wait(500);
    }
    return null;
  }

  async function orderNumber() {
    if (onGiftConfirm()) return giftOrderNumber();
    var found = readOrderNumber(document);
    if (found) return found;
    try {
      var res = await fetch(location.href, { credentials: 'same-origin' });
      var html = await res.text();
      return readOrderNumber(new DOMParser().parseFromString(html, 'text/html'));
    } catch (e) {
      return null;
    }
  }

  async function postOrder() {
    var path = location.pathname || '';
    if (path.indexOf('/commerce/orders/') === -1 && !onGiftConfirm()) return;
    var stored = readStored();
    var number = await orderNumber();
    if (!stored || !number) return;
    var mark = 'arp_order_' + number;
    try { if (localStorage.getItem(mark)) return; } catch (e) { return; }
    try {
      var res = await fetch(ORDER_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_number: number,
          signup_source: stored.src,
          utm_source: stored.utm_source,
          utm_medium: stored.utm_medium,
          utm_campaign: stored.utm_campaign,
          utm_content: stored.utm_content,
          landing_path: stored.landing_path,
          captured_at: stored.at
        }),
        keepalive: true
      });
      var json = await res.json();
      if (res.ok && json && json.ok) localStorage.setItem(mark, '1');
    } catch (e) {}
  }

  var PIXEL = 'BDexbNkWQFxbejp6FtADNR';
  var pixelReady = null;
  var pixelOn = false;
  var pixelBusy = false;
  var pixelLoaded = false;
  var triedThisView = false;
  var SDK_CAP = 3;

  function marketingAllowed() {
    try {
      var read = window.getSquarespaceCookies;
      if (read) {
        var cookies = read();
        return !!(cookies && cookies.marketing === 'accepted');
      }
      return document.cookie.indexOf('ss_marketingCookiesAllowed=true') !== -1;
    } catch (e) {
      return false;
    }
  }

  function pixelPage() {
    var path = location.pathname || '';
    var search = location.search || '';
    if (path.indexOf('/commerce/orders/') !== -1) return true;
    if (onGiftConfirm()) return true;
    if (path.indexOf('/academy/dashboard') !== -1) return true;
    if (path.indexOf('/academy/login') !== -1) return true;
    if (/[?&]oppref=/.test(search)) return true;
    return /[?&]utm_source=chatgpt(?:&|$)/i.test(search);
  }

  function sdkFails() {
    try { return parseInt(sessionStorage.getItem('oaiq_sdk_fails') || '0', 10) || 0; } catch (e) { return 0; }
  }

  function noteSdkFail() {
    try { sessionStorage.setItem('oaiq_sdk_fails', String(sdkFails() + 1)); } catch (e) {}
  }

  function loadPixel() {
    if (pixelLoaded) return Promise.resolve(true);
    if (pixelReady) return pixelReady;
    if (triedThisView || sdkFails() >= SDK_CAP) return Promise.resolve(false);
    triedThisView = true;
    pixelReady = new Promise(function (resolve) {
      var q = window.oaiq;
      if (!q) {
        q = function () { q.q.push(arguments); };
        q.q = [];
        q.stub = true;
        window.oaiq = q;
      }
      q('consent', false);
      q('init', { pixelId: PIXEL });
      var js = document.createElement('script');
      js.async = true;
      js.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
      js.onload = function () {
        if (window.oaiq && window.oaiq.stub) { pixelReady = null; noteSdkFail(); resolve(false); return; }
        pixelLoaded = true;
        resolve(true);
      };
      js.onerror = function () { pixelReady = null; noteSdkFail(); resolve(false); };
      document.head.appendChild(js);
    });
    return pixelReady;
  }

  function minorUnits(pounds) {
    var n = Number(String(pounds == null ? '' : pounds).replace(/,/g, ''));
    if (!isFinite(n)) return null;
    return Math.round(n * 100);
  }

  function paidFromText(text) {
    var yours = text.match(/Your order of £\s*([0-9]+(?:\.[0-9]{2})?)/i);
    if (yours) return yours[1];
    var total = text.match(/Total[^£]{0,40}£\s*([0-9]+(?:\.[0-9]{2})?)/i);
    if (total) return total[1];
    var all = text.match(/£\s*[0-9]+(?:\.[0-9]{2})?/g) || [];
    if (all.length === 1) return all[0].replace(/[^0-9.]/g, '');
    return null;
  }

  async function orderPaid() {
    if (onGiftConfirm()) {
      var n = 0;
      while (n < 20) {
        var text = document.body ? document.body.innerText : '';
        var num = (text.match(/Order Number:?\s*#?\s*(\d{1,6})/i) || [])[1];
        var pounds = paidFromText(text);
        if (num && pounds != null) return { number: num, pounds: pounds };
        n += 1;
        await wait(500);
      }
      return null;
    }
    var node = document.querySelector('script#bootstrap-data');
    if (!node) {
      try {
        var res = await fetch(location.href, { credentials: 'same-origin' });
        var html = await res.text();
        node = new DOMParser().parseFromString(html, 'text/html').querySelector('script#bootstrap-data');
      } catch (e) {
        return null;
      }
    }
    if (!node) return null;
    try {
      var data = JSON.parse(node.textContent || '');
      var order = data && data.order;
      var paid = order && order.grandTotal;
      if (!order || order.orderNumber == null || !paid) return null;
      return { number: String(order.orderNumber), pounds: paid.value };
    } catch (e) {
      return null;
    }
  }

  function adsVisit() {
    var stored = readStored();
    return !!(stored && stored.src === 'chatgpt-ads');
  }

  function seen(mark) {
    try { return !!localStorage.getItem(mark); } catch (e) { return false; }
  }

  function remember(mark, send) {
    if (!pixelLoaded || (window.oaiq && window.oaiq.stub) || seen(mark)) return;
    try { send(); } catch (e) { return; }
    try { localStorage.setItem(mark, '1'); } catch (e) {}
  }

  function stamp(value) {
    if (value == null || value === '') return null;
    if (typeof value === 'number') return value < 1e12 ? value * 1000 : value;
    var n = Date.parse(value);
    return isNaN(n) ? null : n;
  }

  function trialPlan(person) {
    var plans = (person && person.planConnections) || [];
    var i;
    for (i = 0; i < plans.length; i++) {
      if (plans[i] && plans[i].planId === TRIAL && plans[i].status !== 'CANCELED') return plans[i];
    }
    return null;
  }

  function triallingBeforeTouch(person) {
    var stored = readStored();
    var plan = trialPlan(person);
    var pay = plan && plan.payment;
    var start = stamp(plan && (plan.startDate || plan.createdAt)) || stamp(pay && pay.startDate) || stamp(person && person.createdAt);
    var touch = stamp(stored && stored.at);
    if (start == null || touch == null) return false;
    return start + 120000 < touch;
  }

  async function measureOrder() {
    var path = location.pathname || '';
    if (path.indexOf('/commerce/orders/') === -1 && !onGiftConfirm()) return;
    var found = await orderPaid();
    var amount = found ? minorUnits(found.pounds) : null;
    if (!found || amount == null || amount === 0) return;
    var eventId = 'sq-order-' + String(parseInt(found.number, 10));
    remember('oaiq_order_' + eventId, function () {
      window.oaiq('measure', 'order_created', { type: 'contents', amount: amount, currency: 'GBP' }, { event_id: eventId });
    });
  }

  async function trialEventId(memberId) {
    if (!window.crypto || !crypto.subtle) return null;
    var bytes = new TextEncoder().encode(String(memberId));
    var buf = await crypto.subtle.digest('SHA-256', bytes);
    var hex = '';
    var view = new Uint8Array(buf);
    for (var i = 0; i < view.length; i++) hex += ('0' + view[i].toString(16)).slice(-2);
    return 'sq-trial-' + hex.slice(0, 16);
  }

  async function measureTrial(person) {
    var id = person && (person.id || person.memberId);
    if (!adsVisit() || !id || !onTrial(person) || triallingBeforeTouch(person)) return;
    var eventId = await trialEventId(id);
    if (!eventId) return;
    remember('oaiq_trial_' + eventId, function () {
      window.oaiq('measure', 'trial_started', { type: 'plan_enrollment', plan_id: TRIAL }, { event_id: eventId });
    });
  }

  function paidAnnual(person) {
    var plans = (person && person.planConnections) || [];
    var i;
    for (i = 0; i < plans.length; i++) {
      var plan = plans[i];
      var pay = plan && plan.payment;
      if (!plan || plan.planId !== ANNUAL) continue;
      if (String(plan.type || '').toUpperCase() !== 'SUBSCRIPTION') continue;
      if (String(plan.status || '').toUpperCase() === 'CANCELED') continue;
      if (String(pay && pay.status || '').toUpperCase() !== 'PAID') continue;
      return plan;
    }
    return null;
  }

  function paidTooEarly(plan) {
    var stored = readStored();
    var pay = plan && plan.payment;
    var start = stamp(plan && (plan.startDate || plan.createdAt)) || stamp(pay && pay.startDate);
    var touch = stamp(stored && stored.at);
    if (start == null || touch == null) return true;
    return start + 120000 < touch;
  }

  async function measurePaid(person) {
    var id = person && (person.id || person.memberId);
    var plan = paidAnnual(person);
    if (!adsVisit() || !id || !plan || paidTooEarly(plan)) return;
    var eventId = await trialEventId(id);
    if (!eventId) return;
    var paidId = eventId.replace('sq-trial-', 'sq-sub-');
    remember('oaiq_sub_' + paidId, function () {
      window.oaiq('measure', 'subscription_created', {
        type: 'plan_enrollment', plan_id: ANNUAL, amount: PAID_PENCE, currency: 'GBP'
      }, { event_id: paidId });
    });
  }

  function personForTrial() {
    var path = location.pathname || '';
    if (path.indexOf('/academy/') !== -1) return memberReady();
    return member();
  }

  async function pixelTick() {
    if (pixelBusy) return;
    if (!(pixelPage() || adsVisit()) || !marketingAllowed()) {
      if (pixelOn && window.oaiq) window.oaiq('consent', false);
      pixelOn = false;
      return;
    }
    pixelBusy = true;
    try {
      var loaded = await loadPixel();
      if (!loaded || !window.oaiq || window.oaiq.stub) return;
      window.oaiq('consent', true);
      pixelOn = true;
      await measureOrder();
      var person = await personForTrial();
      await measureTrial(person);
      await measurePaid(person);
    } finally {
      pixelBusy = false;
    }
  }

  function onConsent() {
    if (!consented() || ran) return;
    ran = true;
    run();
  }

  draftVisit();
  onConsent();
  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('button, a') : null;
    if (!el || !el.closest('.gdpr-cookie-banner')) return;
    setTimeout(onConsent, 100);
    setTimeout(onConsent, 600);
  }, true);
  setInterval(onConsent, 1000);
  if (pixelPage() || adsVisit()) {
    setInterval(pixelTick, 2000);
    pixelTick();
  }
})();
(function () {
  var KEY = 'ar_cookie_banner_at';
  var DELAY = 10000;
  function saved() {
    return document.cookie.indexOf('ss_performanceCookiesAllowed=') !== -1
      || document.cookie.indexOf('ss_marketingCookiesAllowed=') !== -1;
  }
  function stamp() {
    try {
      var n = parseInt(sessionStorage.getItem(KEY) || '0', 10);
      if (n) return n;
      n = Date.now();
      sessionStorage.setItem(KEY, String(n));
      return n;
    } catch (e) {
      return Date.now();
    }
  }
  function banner() {
    return document.querySelector('.gdpr-cookie-banner');
  }
  function show() {
    document.documentElement.classList.add('ar-cookie-show');
    var el = banner();
    if (!el) return;
    el.removeAttribute('inert');
    el.removeAttribute('aria-hidden');
  }
  function quiet() {
    if (document.documentElement.classList.contains('ar-cookie-show')) return;
    var el = banner();
    if (!el) return;
    el.setAttribute('inert', '');
    el.setAttribute('aria-hidden', 'true');
  }
  if (saved()) { show(); return; }
  var wait = Math.max(0, DELAY - (Date.now() - stamp()));
  if (!wait) show();
  else {
    quiet();
    var poll = setInterval(quiet, 300);
    setTimeout(function () { clearInterval(poll); show(); }, wait);
  }
  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('button, a') : null;
    if (!el || el.closest('.gdpr-cookie-banner')) return;
    if (!/cookie preferences/i.test(el.textContent || '')) return;
    show();
  }, true);
})();
