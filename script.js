/* =========================================================
   Palma dom — script.js
   Зависимости (уже подключены в HTML): GSAP, ScrollTrigger, Lenis.
   Если библиотеки не загрузились — сайт работает без анимаций.
   ========================================================= */
(function () {
  'use strict';

  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var root = document.documentElement;
  var body = document.body;

  var hasGSAP = typeof window.gsap !== 'undefined';
  var hasST   = hasGSAP && typeof window.ScrollTrigger !== 'undefined';
  var hasLenis = typeof window.Lenis !== 'undefined';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (hasST) gsap.registerPlugin(ScrollTrigger);

  /* ---------- Слабое устройство → экономный режим ---------- */
  if ((navigator.deviceMemory && navigator.deviceMemory <= 2) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)) {
    body.classList.add('is-lowpower');
  }
  var lowPower = body.classList.contains('is-lowpower');

  /* =========================================================
     1. ПЛАВНЫЙ СКРОЛЛ (Lenis) + ЯКОРЯ
     ========================================================= */
  var lenis = null;
  if (hasLenis && hasGSAP && !reduced) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    if (hasST) lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    lenis.stop(); // пока идёт загрузчик
  }

  function headerOffset() {
    var h = $('#header');
    return -(h ? h.offsetHeight : 0) + 1;
  }

  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (!id || id === '#') return;
      var target = $(id);
      if (!target) return;
      e.preventDefault();
      var isTop = id === '#top';
      if (lenis) {
        lenis.scrollTo(isTop ? 0 : target, { offset: isTop ? 0 : headerOffset(), duration: 1.6 });
      } else {
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
    });
  });

  /* =========================================================
     2. НЕБО, ЧАСЫ, СОЛНЕЧНЫЕ ЧАСЫ, ШКАЛА (зависят от скролла)
     ========================================================= */
  var scenes = $$('.scene[data-time]');
  var railLinks = $$('#rail a');
  var clockEl = $('#clockTime');
  var gnomon = $('#gnomon');

  function hexToRgb(h) {
    h = h.trim().replace('#', '');
    if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // «Сутки»: 06:00 → 14 → 16 → 19 → 21 → 24 (полночь) → 35 (11:00) → 36 (12:00)
  function parseTime(str) {
    var p = str.split(':');
    return parseInt(p[0], 10) + parseInt(p[1] || 0, 10) / 60;
  }

  var anchors = [];
  function measure() {
    var vh = window.innerHeight;
    var sy = window.scrollY;
    var prevH = 0;
    anchors = scenes.map(function (s, i) {
      var r = s.getBoundingClientRect();
      var top = r.top + sy;
      var sky = (s.getAttribute('data-sky') || '#C9D2C4,#EEE6D2').split(',');
      var h = parseTime(s.getAttribute('data-time') || '12:00');
      // после полуночи время продолжает расти (00:00 → 24, 11:00 → 35)
      if (i > 0 && h <= prevH) h += 24;
      prevH = h;
      return {
        id: s.id,
        top: top,
        bottom: top + r.height,
        y: top + Math.min(r.height, vh) / 2,
        h: h,
        a: hexToRgb(sky[0]),
        b: hexToRgb(sky[1])
      };
    });
  }

  var lastNight = null;
    var lastOnVideo = null;
  var lastActive = null;

  function update() {
    if (!anchors.length) return;
    var vh = window.innerHeight;
    var sy = window.scrollY;
    var maxScroll = Math.max(1, root.scrollHeight - vh);
    var progress = Math.min(1, Math.max(0, sy / maxScroll));
    var sample = sy + vh / 2;

    // между какими двумя сценами мы сейчас
    var i = 0;
    while (i < anchors.length - 1 && sample > anchors[i + 1].y) i++;
    var A = anchors[i];
    var B = anchors[Math.min(i + 1, anchors.length - 1)];
    var t = 0;
    if (B !== A) t = Math.min(1, Math.max(0, (sample - A.y) / (B.y - A.y)));
    if (sample < anchors[0].y) { A = B = anchors[0]; t = 0; }
    var e = t * t * (3 - 2 * t); // сглаживание

    var skyA = mix(A.a, B.a, e);
    var skyB = mix(A.b, B.b, e);
    var l = lum(skyB);
    var style = root.style;
    style.setProperty('--sky-a', rgb(skyA));
    style.setProperty('--sky-b', rgb(skyB));
    style.setProperty('--glow', 'rgba(' + Math.round(skyB[0]) + ',' + Math.round(skyB[1]) + ',' + Math.round(skyB[2]) + ',' + (0.1 + 0.3 * l).toFixed(3) + ')');
    style.setProperty('--leaf-o', (0.05 + 0.12 * l).toFixed(3));
    style.setProperty('--progress', progress.toFixed(4));

    // ночь → шапка и шкала светлеют
    var night = lum(skyA) < 0.4;
    if (night !== lastNight) {
      body.classList.toggle('is-night', night);
      lastNight = night;
    }
        // пока виден первый экран с видео — шапка светлая
    var onVideo = sy < anchors[0].bottom - 80;
    if (onVideo !== lastOnVideo) {
      body.classList.toggle('is-on-video', onVideo);
      lastOnVideo = onVideo;
    }

    // часы
    if (clockEl) {
      var hh = A.h + (B.h - A.h) * e;
      hh = ((hh % 24) + 24) % 24;
      var H = Math.floor(hh);
      var M = Math.floor((hh - H) * 60);
      clockEl.textContent = pad(H) + ':' + pad(M);
    }

    // стрелка солнечных часов
    if (gnomon) {
      gnomon.style.transform = 'rotate(' + (-70 + progress * 280).toFixed(1) + 'deg)';
    }

    // активный пункт шкалы
    if (railLinks.length) {
      var active = null;
      for (var k = 0; k < anchors.length; k++) {
        if (sample >= anchors[k].top && sample < anchors[k].bottom) { active = anchors[k].id; break; }
      }
      if (active !== lastActive) {
        lastActive = active;
        railLinks.forEach(function (a) {
          a.classList.toggle('is-active', a.getAttribute('data-target') === active);
        });
      }
    }
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }

  var measureQueued = false;
  function remeasure() {
    if (measureQueued) return;
    measureQueued = true;
    requestAnimationFrame(function () {
      measureQueued = false;
      measure();
      update();
    });
  }

  measure();
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', remeasure);
  window.addEventListener('load', function () {
    remeasure();
    if (hasST) ScrollTrigger.refresh();
  });
  if (window.ResizeObserver) new ResizeObserver(remeasure).observe(body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);

  /* =========================================================
     3. АНИМАЦИИ ПОЯВЛЕНИЯ (после загрузчика)
     ========================================================= */
  var animate = hasGSAP && hasST && !reduced;

  // прячем заранее (под загрузчиком), чтобы не было вспышки
  if (animate) {
    gsap.set('.line__in', { yPercent: 110 });
    gsap.set('.reveal', { opacity: 0, y: 28 });
  }

  function buildScrollAnimations() {
    if (!animate) return;

    // заголовки: строки выезжают из «масок»
    $$('.display').forEach(function (h) {
      var inHero = !!h.closest('.scene--hero');
      gsap.to($$('.line__in', h), {
        yPercent: 0,
        duration: 1.3,
        ease: 'power4.out',
        stagger: 0.12,
        delay: inHero ? 0.1 : 0,
        scrollTrigger: { trigger: h, start: 'top 88%', once: true }
      });
    });

    // остальное: мягкий подъём
    var heroIdx = 0;
    $$('.reveal').forEach(function (el) {
      var inHero = !!el.closest('.scene--hero');
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: 1,
        ease: 'power3.out',
        delay: inHero ? 0.45 + 0.12 * heroIdx++ : 0,
        scrollTrigger: { trigger: el, start: 'top 90%', once: true }
      });
    });

    // параллакс фото (когда в .media появятся <img>/<video>)
    if (!lowPower) {
      $$('[data-parallax]').forEach(function (fig) {
        var media = $('img, video', fig);
        if (!media) return;
        var k = parseFloat(fig.getAttribute('data-parallax')) || 0.1;
        gsap.fromTo(media, { yPercent: -k * 50 }, {
          yPercent: k * 50,
          ease: 'none',
          scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      });
    }
  }

  /* =========================================================
     4. ЗАГРУЗЧИК
     ========================================================= */
  var loader = $('#loader');
  var introDone = false;

  function finishIntro() {
    if (introDone) return;
    introDone = true;
    if (loader) loader.classList.add('is-done');
    body.classList.remove('is-loading');
    if (lenis) lenis.start();
    buildScrollAnimations();
    remeasure();
  }

  function runLoader() {
    if (!loader) { finishIntro(); return; }
    if (!hasGSAP || reduced) {
      var w = $('.loader__word', loader);
      if (w) w.style.opacity = 1;
      setTimeout(finishIntro, reduced ? 200 : 600);
      return;
    }
        gsap.set('.loader__logo', { opacity: 0, scale: 0.85 });
    gsap.set('.loader__word', { y: 12 });
    var tl = gsap.timeline({ onComplete: finishIntro });
    tl.to('.loader__logo', { opacity: 1, scale: 1, duration: 1.1, ease: 'power3.out' })
      .to('.loader__word', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, '-=0.5')
      .to({}, { duration: 0.35 }); // короткая пауза
  }

  var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  var fontsTimeout = new Promise(function (res) { setTimeout(res, 1500); });
  Promise.race([fontsReady, fontsTimeout]).then(runLoader);
  // страховка на случай любой ошибки
  setTimeout(finishIntro, 7000);

  /* =========================================================
     5. МАГНИТНЫЕ КНОПКИ + КУРСОР (только мышь)
     ========================================================= */
  if (finePointer && hasGSAP && !reduced) {
    $$('[data-magnetic]').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - (r.left + r.width / 2)) * 0.25;
        var y = (e.clientY - (r.top + r.height / 2)) * 0.35;
        gsap.to(el, { x: x, y: y, duration: 0.4, ease: 'power3.out', overwrite: 'auto' });
      });
      el.addEventListener('mouseleave', function () {
        gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.5)', overwrite: 'auto' });
      });
    });
  }

  if (finePointer && !reduced) {
    var cursor = document.createElement('div');
    cursor.className = 'cursor';
    cursor.setAttribute('aria-hidden', 'true');
    body.appendChild(cursor);

    var mx = -100, my = -100, cx = -100, cy = -100;
    window.addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
    (function loop() {
      cx += (mx - cx) * 0.22;
      cy += (my - cy) * 0.22;
      cursor.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      requestAnimationFrame(loop);
    })();

    var hoverSel = 'a, button, label, summary, input';
    document.addEventListener('mouseover', function (e) {
      if (e.target.closest && e.target.closest(hoverSel)) cursor.classList.add('is-big');
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest && e.target.closest(hoverSel)) cursor.classList.remove('is-big');
    });
    document.addEventListener('mouseleave', function () { mx = my = -100; });
  }
    /* ---------- Видео на главной ---------- */
  var heroVideo = $('#heroVideo');
  if (heroVideo) {
    if (reduced || lowPower) {
      // у тех, кто отключил анимации, и на слабых телефонах — просто картинка
      heroVideo.removeAttribute('autoplay');
      heroVideo.pause();
    } else {
      var p = heroVideo.play();
      if (p && p.catch) p.catch(function () {}); // iOS в режиме экономии может запретить автоплей
    }
  }

  /* =========================================================
     6. БИЛЕТ: КАЛЬКУЛЯТОР БРОНИРОВАНИЯ
     ========================================================= */
  var form = $('#ticketForm');
  if (!form) return;

  // Пакеты, у которых цена указана «от» (700–800 BYN)
  var FROM_PACKS = ['two'];
  var MAX_GUESTS = 20;
  var DAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  var DAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

  var elDate   = $('#fDate');
  var elHint   = $('#dateHint');
  var elGuests = $('#fGuests');
  var btnMinus = $('#guestsMinus');
  var btnPlus  = $('#guestsPlus');
  var packs    = $$('input[name="pack"]', form);
  var extras   = $$('input[name="extra"]', form);

  var sDate = $('#sDate'), sDay = $('#sDay'), sGuests = $('#sGuests');
  var sPack = $('#sPack'), sExtras = $('#sExtras'), sTotal = $('#sTotal'), sNote = $('#sNote');
  var orderText = $('#orderText');
  var toast = $('#toast');

  var guests = parseInt(elGuests.textContent, 10) || 4;

  function fmt(n) { return Math.round(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' '); }

  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // "YYYY-MM-DD" → Date в местном времени (без сдвига часовых поясов)
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }

  // Дата по умолчанию: ближайшая суббота; не раньше сегодняшнего дня
  (function initDate() {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    elDate.min = iso(today);
    if (!elDate.value) {
      var d = new Date(today);
      var add = (6 - d.getDay() + 7) % 7;
      d.setDate(d.getDate() + (add === 0 ? 7 : add));
      elDate.value = iso(d);
    }
  })();

  function isWeekend(d) {
    var g = d.getDay();
    return g === 5 || g === 6 || g === 0; // пт, сб, вс
  }

  function currentPack() {
    return packs.filter(function (p) { return p.checked; })[0] || packs[0];
  }

  // Какие пакеты подходят по числу гостей
  function syncPacks() {
    packs.forEach(function (p) {
      p.disabled = guests > (parseInt(p.getAttribute('data-max'), 10) || MAX_GUESTS);
    });
    var cur = currentPack();
    if (cur.disabled) {
      var ok = packs.filter(function (p) { return !p.disabled; })[0];
      if (ok) ok.checked = true;
    }
  }

  // Скрываем доп. услуги, которые уже входят в пакет
  function syncExtras() {
    var inc = (currentPack().getAttribute('data-includes') || '').split(',')
      .map(function (s) { return s.trim(); }).filter(Boolean);
    extras.forEach(function (c) {
      var wrap = c.closest('.check');
      var included = inc.indexOf(c.value) !== -1;
      if (included) c.checked = false;
      if (wrap) wrap.classList.toggle('is-hidden', included);
    });
  }

  var shownTotal = 0;
  var totalTween = null;
  function showTotal(value, text) {
    if (totalTween) { totalTween.kill(); totalTween = null; }
    if (typeof value !== 'number') { sTotal.textContent = text; shownTotal = 0; return; }
    if (hasGSAP && !reduced) {
      var o = { v: shownTotal };
      totalTween = gsap.to(o, {
        v: value, duration: 0.5, ease: 'power2.out',
        onUpdate: function () { sTotal.textContent = (text.prefix || '') + fmt(o.v) + ' BYN'; },
        onComplete: function () { sTotal.textContent = (text.prefix || '') + fmt(value) + ' BYN'; }
      });
    } else {
      sTotal.textContent = (text.prefix || '') + fmt(value) + ' BYN';
    }
    shownTotal = value;
  }

  var lastOrder = '';

  function render() {
    syncPacks();
    syncExtras();

    var pack = currentPack();
    var name = pack.getAttribute('data-name');
    var date = parseISO(elDate.value);

    // гости
    elGuests.textContent = guests;
    sGuests.textContent = guests;
    var maxForPack = parseInt(pack.getAttribute('data-max'), 10) || MAX_GUESTS;
    btnMinus.disabled = guests <= 1;
    btnPlus.disabled = guests >= MAX_GUESTS;

    sPack.textContent = name;

    // доп. услуги
    var picked = extras.filter(function (c) { return c.checked; });
    var extrasSum = picked.reduce(function (s, c) { return s + (parseFloat(c.getAttribute('data-price')) || 0); }, 0);
    var extrasNames = picked.map(function (c) { return c.getAttribute('data-name'); });
    sExtras.textContent = extrasNames.length ? extrasNames.join(', ') : '—';

    var note = 'Предварительный расчёт. Точную цену и свободные даты подтвердим лично.';
    var dayLine = '—';
    var dateLine = '—';
    var totalValue = null;
    var prefix = '';
    var weekend = false;

    if (!date) {
      sDate.textContent = '—';
      sDay.textContent = '—';
      elHint.textContent = 'Выберите дату заезда';
      showTotal(null, '—');
      note = 'Выберите дату — и мы посчитаем цену.';
    } else {
      weekend = isWeekend(date);
      dateLine = pad(date.getDate()) + '.' + pad(date.getMonth() + 1) + '.' + date.getFullYear();
      dayLine = DAYS[date.getDay()] + ' · ' + (weekend ? 'выходной' : 'будни');
      sDate.textContent = dateLine;
      sDay.textContent = dayLine;
      elHint.textContent = weekend
        ? 'Выходной день (пт–вс) — цены выходных'
        : 'Будний день (пн–чт) — цены будней';

      var base = parseFloat(pack.getAttribute(weekend ? 'data-weekend' : 'data-weekday')) || 0;
      if (base > 0) {
        totalValue = base + extrasSum;
        if (FROM_PACKS.indexOf(pack.value) !== -1 && !weekend) {
          prefix = 'от ';
          note = 'Пакет «' + name + '»: 700–800 BYN в зависимости от количества спален. Точную цену подтвердим лично.';
        }
        showTotal(totalValue, { prefix: prefix });
      } else {
        showTotal(null, 'уточняйте');
        note = 'Пакет «' + name + '» на выходные — только накануне (за 2–3 дня), если дата свободна. Цену подтвердим лично.';
      }
    }
    sNote.textContent = note;

    // текст заявки
    var lines = [
      'Здравствуйте! Хочу забронировать Palma dom.',
      'Дата заезда: ' + (date ? dateLine + ' (' + DAYS_SHORT[date.getDay()] + ', ' + (weekend ? 'выходной' : 'будни') + ')' : 'уточню'),
      'Гостей: ' + guests,
      'Пакет: ' + name,
      'Дополнительно: ' + (extrasNames.length ? extrasNames.join(', ') : 'нет')
    ];
    if (totalValue !== null) lines.push('Предварительная цена: ' + prefix + fmt(totalValue) + ' BYN');
    lines.push('Подскажите, пожалуйста, свободна ли эта дата?');
    lastOrder = lines.join('\n');
    if (orderText) orderText.value = lastOrder;
  }

  // события
  btnMinus.addEventListener('click', function () { if (guests > 1) { guests--; render(); } });
  btnPlus.addEventListener('click', function () { if (guests < MAX_GUESTS) { guests++; render(); } });
  elDate.addEventListener('input', render);
  elDate.addEventListener('change', render);
  packs.forEach(function (p) { p.addEventListener('change', render); });
  extras.forEach(function (c) { c.addEventListener('change', render); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  /* ---------- Копирование заявки ---------- */
  var toastTimer = null;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.textContent = ''; }, 3500);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        orderText.value = text;
        orderText.removeAttribute('aria-hidden');
        orderText.select();
        orderText.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy');
        orderText.setAttribute('aria-hidden', 'true');
        orderText.blur();
        ok ? resolve() : reject();
      } catch (err) { reject(err); }
    });
  }

  var btnCopy = $('#btnCopy');
  if (btnCopy) {
    btnCopy.addEventListener('click', function () {
      copyText(lastOrder).then(
        function () { say('Заявка скопирована — вставьте её в сообщение'); },
        function () { say('Не удалось скопировать. Выделите текст вручную.'); }
      );
    });
  }

  // Instagram не умеет принимать готовый текст по ссылке — копируем заявку заранее
  var btnDirect = $('#btnDirect');
  if (btnDirect) {
    btnDirect.addEventListener('click', function () {
      copyText(lastOrder).then(function () {
        say('Заявка скопирована — вставьте её в чат');
      }, function () {});
    });
  }

  render();
})();