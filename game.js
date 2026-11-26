/* Elfi Tokatla - oyun mantığı (saf JS, bağımlılık yok, hiçbir şey saklanmaz) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var el = {
    stage: $('stage'), elf: $('elf'), head: $('head'), hair: $('hair'), feat: $('feat'), face: $('face'),
    bubble: $('bubble'), fx: $('fx'), hint: $('hint'), printL: $('printL'), printR: $('printR')
  };

  // Konuşma havuzları: her biri "karıştırılmış torba" (tükenene dek tekrar yok, art arda aynı satır yok)
  var SLAP_LINES = ['Saçımı bozma!', 'Bu yüz sigortalı!', 'Elf hakları ihlal ediliyor!', 'Ok yayım nerede?!',
    'Hiç acımadı... aslında acıdı.', 'Bunu konseye bildireceğim!', 'Kulaklarıma dokunma!', 'Ben bir asilim!',
    'Annemi arıyorum!', 'Ben ölümsüzüm, sen değilsin!', '900 yaşındayım, saygı!', 'Yanağım! Peri kızları görmesin!',
    'Bu bir tokat mıydı? Sinek gibiydi.', 'Güzelliğime kıskançlık bu!', 'Çok şükür, kulaklar sağlam.',
    'Ormandaki en yakışıklıyım, dur!', 'Ok atarım ha, uyarıyorum!', 'Bu tokat bana yakıştı mı?',
    'Hıh! Hissetmedim bile.', 'Bu yanak sanatsal değeri yüksek!', 'Ağaçlar şahit, rezil oldum!',
    'Dur, saçım rüzgârda daha güzel!', 'Elfler tokat yemez, ben istisnayım.', 'Pardon, rahatsız olmuş gibiyim.',
    'Gülüşümü bozamazsın!', 'Bu olay tarihe geçecek!', 'Önce nazikçe sorsaydın!', 'Neden ben, neden hep ben?',
    'Kulağım çınlıyor... ya da yüzüm.', 'Mızrak yerine tokat, çok şık.'];
  var SPIN_LINES = ['Dünya dönüyor mu, ben mi?', 'Kaç tane güneş var?', 'Yıldızlar... çok güzel...',
    'Başım... bir dakika... iki dakika...', 'Bu yer çekimi bana mı kızgın?', 'Her yer elf... yani ben!',
    'Ağaçlar dans ediyor mu?', 'Kulaklarım pervane gibi döndü!'];
  var WAKE_LINES = ['Bayılmadım, meditasyon yapıyordum.', 'Ben... ben iyiyim.', 'Neredeyim? Kimim? Çok yakışıklıyım.',
    'Yerdeki yaprakları inceliyordum.', 'Kimse görmedi, değil mi?', 'Tamam, bir saniyeliğine dinlendim.',
    'Saçım yerinde mi? Önemli olan o.', 'Ben düşmedim, yere indim.', 'Hiçbir şey olmadı, devam.', 'Bu planın bir parçasıydı!'];

  // Karıştırılmış torba: tükenince yeniden karıştırır, son gösterilen satırı tekrar etmez
  function makeBag(list) {
    var q = [], last = null;
    return function () {
      if (!q.length) {
        q = list.slice();
        for (var i = q.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = q[i]; q[i] = q[j]; q[j] = t; }
      }
      if (q.length > 1 && q[q.length - 1] === last) { var s = q[0]; q[0] = q[q.length - 1]; q[q.length - 1] = s; }
      last = q.pop();
      return last;
    };
  }
  var nextSlapLine = makeBag(SLAP_LINES), nextSpinLine = makeBag(SPIN_LINES), nextWakeLine = makeBag(WAKE_LINES);

  var RALLY_GAP = 700, STREAK_GAP = 450, STREAK_GOAL = 5, KO_MS = 1500;
  var FALL_MS = 700, LIE_MS = 2500, UP_MS = 1000, SHAKE_MS = 600; // bayılma zaman çizelgesi

  var S = { streak: 0, lastSlap: 0, ko: false, faint: false, rally: 0, thr: 0, hinted: false, stateTimer: 0, bubbleTimer: 0, koTimer: 0, ft: [] };
  function rollThreshold() { S.thr = 20 + Math.floor(Math.random() * 6); } // 20-25 art arda tokat
  rollThreshold();
  var anims = { elf: null, head: null, hair: null, feat: null, stage: null, printL: null, printR: null };

  // --- Ses: Web Audio ile üretilen "ŞLAP" ---
  var ctx = null, noiseBuf = null, master = null;
  function initAudio() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.18), ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      master = ctx.createGain(); master.gain.value = 0.9;
      var comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  function noise(t, hpF, type, f, q, peakGain, decay, boostDb) {
    var n = ctx.createBufferSource(); n.buffer = noiseBuf;
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = hpF;
    var bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q; bp.gain.value = boostDb || 0;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peakGain, t + 0.002);          // anında vuruş
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);        // hızlı sönüm
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(master);
    n.start(t); n.stop(t + decay + 0.02);
  }
  // Ses çalmayı dener; bağlam uykudaysa önce uyandırır (iOS Safari). kind: 'ko' | 'quiet' | 'thud' | 'boing'
  function slapSound(kind) {
    if (!ctx) return;
    if (ctx.state !== 'running') { try { ctx.resume().then(function () { playSlap(kind); }, function () {}); } catch (e) {} return; }
    playSlap(kind);
  }
  function tone(t, f0, f1, dur, gain) { // sinüs süpürmesi
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(gain, t + 0.01);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function playSlap(kind) {
    try {
      var t = ctx.currentTime, r = function () { return 0.9 + Math.random() * 0.2; };
      if (kind === 'thud') { tone(t, 90, 40, 0.18, 1.1); noise(t, 20, 'lowpass', 400, 0.7, 1.3, 0.12, 0); return; } // ağır düşüş
      if (kind === 'boing') { tone(t, 300, 700, 0.25, 0.1); return; }                                              // kalkarken "boing"
      var ko = kind === 'ko', k = ko ? 1.25 : kind === 'quiet' ? 0.4 : 1;
      noise(t, 800 * r(), 'peaking', 2500 * r(), 1, 1.0 * r() * k, 0.09 * r(), 9);   // ana "şlap" çatırtısı
      noise(t, 4000, 'bandpass', 6000 * r(), 1.5, 0.45 * r() * k, 0.02, 0);          // keskin ten çıtırtısı
      var o = ctx.createOscillator(), og = ctx.createGain();                        // hafif et sesi
      o.frequency.setValueAtTime(160 * r(), t); o.frequency.exponentialRampToValueAtTime(70, t + 0.06);
      og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.25 * k, t + 0.003);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.08);
      if (ko) {
        noise(t, 6000, 'bandpass', 8000, 1.2, 0.35, 0.05, 0);                       // daha parlak katman
        tone(t + 0.05, 900, 250, 0.3, 0.09);                                        // inen "bwiiuu" ıslığı
      }
    } catch (e) { /* ses çalınamadı */ }
  }

  // --- Yardımcılar ---
  function setState(s) { el.elf.setAttribute('class', 'state-' + s); }
  function say(text) {
    clearTimeout(S.bubbleTimer);
    el.bubble.textContent = text; el.bubble.hidden = false;
    S.bubbleTimer = setTimeout(function () { el.bubble.hidden = true; }, 1800);
  }
  function popText(x, y, html, cls) {
    var p = document.createElement('div');
    p.className = 'pop' + (cls ? ' ' + cls : ''); p.innerHTML = html;
    p.style.left = x + 'px'; p.style.top = y + 'px';
    el.fx.appendChild(p);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 650);
  }
  // Önceki animasyonu iptal edip yenisini başlatır (hızlı vuruşlarda temiz yeniden başlama)
  function play(key, node, frames, opts) {
    if (!node.animate) return;
    if (anims[key]) anims[key].cancel();
    anims[key] = node.animate(frames, opts);
  }

  // --- Tokat ---
  function printHit(key, ms) { // vurulan yanakta kırmızı el izi, 1.5 sn'de silinir
    play(key, el[key], [{ opacity: 0.75 }, { opacity: 0.75, offset: ms ? 0.9 : 0.25 }, { opacity: 0 }], { duration: ms || 1500 });
  }

  // 5 hızlı tokat: 360° dönüş + sersemleme
  function knockout() {
    S.ko = true;
    clearTimeout(S.stateTimer); clearTimeout(S.koTimer);
    ['head', 'hair', 'feat', 'stage'].forEach(function (k) { if (anims[k]) { anims[k].cancel(); anims[k] = null; } });
    setState('dizzy');
    printHit('printL'); printHit('printR');
    if (!reduced) {
      var wob = function (d, extra) { // 360° sonrası sönümlenen salınım
        return [{ transform: 'rotate(' + 360 + 'deg)', offset: 0.3, easing: 'ease-in-out' },
          { transform: 'rotate(' + 10 * d * extra + 'deg)', offset: 0.42, easing: 'ease-in-out' },
          { transform: 'rotate(' + -8 * d * extra + 'deg)', offset: 0.54, easing: 'ease-in-out' },
          { transform: 'rotate(' + 5 * d * extra + 'deg)', offset: 0.66, easing: 'ease-in-out' },
          { transform: 'rotate(' + -3 * d * extra + 'deg)', offset: 0.78, easing: 'ease-in-out' },
          { transform: 'rotate(0deg)', offset: 1 }];
      };
      play('head', el.head, [{ transform: 'rotate(0deg)', offset: 0, easing: 'ease-out' }].concat(wob(1, 1)), { duration: KO_MS });
      play('hair', el.hair, [{ transform: 'rotate(0deg)', offset: 0, easing: 'ease-out' }].concat(wob(-1, 1.5)), { duration: KO_MS, delay: 50 });
    }
    var st = el.stage.getBoundingClientRect();
    popText(st.width / 2, st.height * 0.28, Math.random() < 0.5 ? 'FIRIL FIRIL!' : 'ŞAP ŞAP ŞAP!', 'big');
    say(nextSpinLine());
    S.koTimer = setTimeout(function () { S.ko = false; S.streak = 0; setState('normal'); }, KO_MS);
  }

  // Bayılma: ayaklardan devrilir, yatar, sendeleyerek kalkar (tek WAAPI zaman çizelgesi, bitince sıfırlanır)
  function faint(dir) {
    S.faint = true; S.ko = false;
    clearTimeout(S.stateTimer); clearTimeout(S.koTimer); clearTimeout(S.bubbleTimer);
    el.bubble.hidden = true;
    ['head', 'hair', 'feat', 'stage'].forEach(function (k) { if (anims[k]) { anims[k].cancel(); anims[k] = null; } });
    setState('dizzy');
    printHit('printL', 3300); printHit('printR', 3300);

    var u = el.elf.getBoundingClientRect().width / 220, A = reduced ? 0 : 88, S1 = reduced ? 0.7 : 0.62, OP = reduced ? 0.4 : 1;
    var SH = reduced ? 0 : -dir * 250 * u * S1 / 2;           // yatan elfi sahnenin ortasına doğru kaydır
    var total = FALL_MS + LIE_MS + UP_MS;
    var pose = function (ms, a, p, easing) { // p: 0 = ayakta, 1 = yatıyor
      return { offset: ms / total, easing: easing || 'ease-in-out', opacity: 1 - (1 - OP) * p,
        transform: 'translateX(' + SH * p + 'px) rotate(' + (reduced ? 0 : a) + 'deg) scale(' + (1 - (1 - S1) * p) + ')' };
    };
    var up = FALL_MS + LIE_MS, lie = dir * A;
    play('elf', el.elf, [
      pose(0, 0, 0, 'cubic-bezier(.55,0,.9,.5)'),
      pose(430, lie * 1.03, 1, 'ease-out'),       // yere çarpar
      pose(540, lie * 0.94, 1, 'ease-in'),        // küçük zıplama
      pose(FALL_MS, lie, 1),
      pose(up, lie, 1),                            // yatma
      pose(up + 150, dir * 55, 0.63),             // sendeleyerek kalkış
      pose(up + 350, dir * 30, 0.34),
      pose(up + 700, -dir * 8, 0),                // dikeyi aşar
      pose(up + 850, dir * 3, 0),
      pose(total, 0, 0)
    ], { duration: total });

    var st = el.stage.getBoundingClientRect();
    var at = function (ms, fn) { S.ft.push(setTimeout(fn, ms)); };
    at(430, function () { // iniş: gümbürtü, sarsıntı, yazı
      slapSound('thud');
      if (!reduced) play('stage', el.stage, [{ transform: 'translateX(0)' }, { transform: 'translateX(' + dir * 5 + 'px)' },
        { transform: 'translateX(' + (-dir * 3) + 'px)' }, { transform: 'translateX(0)' }], { duration: 150 });
      popText(st.width / 2, st.height * 0.28, 'BAYILDI!', 'big');
    });
    [900, 1500, 2100, 2700].forEach(function (ms, i) { // yatan kafanın üstünde süzülen "z"ler
      at(ms, function () {
        var r = el.face.getBoundingClientRect(), z = document.createElement('div');
        z.className = 'zz'; z.textContent = i % 2 ? 'Z' : 'z';
        z.style.left = (r.left + r.width / 2 - st.left) + 'px'; z.style.top = (r.top - st.top) + 'px';
        el.fx.appendChild(z);
        setTimeout(function () { if (z.parentNode) z.parentNode.removeChild(z); }, 1500);
      });
    });
    at(up, function () { slapSound('boing'); });
    at(total, function () { // ayağa kalktı: kafa sallama + uyanma repliği
      say(nextWakeLine());
      play('head', el.head, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(8deg)' }, { transform: 'rotate(-8deg)' },
        { transform: 'rotate(6deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(0deg)' }], { duration: SHAKE_MS });
    });
    at(total + SHAKE_MS, function () { // her şeyi sıfırla
      S.ft = []; S.faint = false; S.rally = 0; S.streak = 0; S.lastSlap = 0; rollThreshold();
      if (anims.elf) { anims.elf.cancel(); anims.elf = null; }
      setState('normal');
    });
  }

  function slap(e) {
    e.preventDefault();
    initAudio();
    if (!S.hinted) { S.hinted = true; el.hint.classList.add('gone'); }
    var r = el.face.getBoundingClientRect(), st = el.stage.getBoundingClientRect();
    var hitLeft = e.clientX < r.left + r.width / 2;
    var dir = hitLeft ? 1 : -1;               // sola vurunca sağa savrulur
    var now = performance.now();
    if (S.faint) { // bayılma sürerken sayaçlar değişmez: sadece ses + yazı
      popText(e.clientX - st.left, e.clientY - st.top, '<span class="hand">🖐️</span>ŞAP!'); slapSound('quiet'); return;
    }
    // Seri: 700 ms içindeki her tokat artırır, daha uzun boşluk sıfırlar (5'li dönüş seriyi SIFIRLAMAZ)
    S.rally = (now - S.lastSlap <= RALLY_GAP) ? S.rally + 1 : 0;
    S.streak = (now - S.lastSlap <= STREAK_GAP) ? S.streak + 1 : 1;
    S.lastSlap = now;

    popText(e.clientX - st.left, e.clientY - st.top, '<span class="hand">🖐️</span>ŞAP!');
    printHit(hitLeft ? 'printL' : 'printR');
    if (S.rally >= S.thr) { slapSound(); faint(dir); return; } // bayılma, 5'li seriden önceliklidir
    if (S.ko) { slapSound(); return; }  // sersemleme sürerken dönüş bölünmez

    if (S.streak >= STREAK_GOAL) { slapSound('ko'); knockout(); return; }
    slapSound();

    var ang = reduced ? 8 : 32, tx = reduced ? 5 : 22, T = reduced ? 300 : 660;
    // zamanlama: 0-90ms hızlı savrulma, ~210ms'e kadar bekleme, sonra esneyerek geri dönüş
    var offs = [0, 0.14, 0.32, 0.62, 0.82, 1];
    play('head', el.head, [
      { transform: 'translateX(0) rotate(0deg)', offset: offs[0], easing: 'cubic-bezier(.1,.9,.3,1)' },
      { transform: 'translateX(' + dir * tx + 'px) rotate(' + dir * ang + 'deg)', offset: offs[1] },
      { transform: 'translateX(' + dir * tx + 'px) rotate(' + dir * ang + 'deg)', offset: offs[2], easing: 'ease-in-out' },
      { transform: 'translateX(' + (-dir * tx * 0.2) + 'px) rotate(' + (-dir * ang * 0.2) + 'deg)', offset: offs[3], easing: 'ease-in-out' },
      { transform: 'translateX(' + (dir * tx * 0.05) + 'px) rotate(' + (dir * ang * 0.05) + 'deg)', offset: offs[4], easing: 'ease-out' },
      { transform: 'translateX(0) rotate(0deg)', offset: offs[5] }
    ], { duration: T });
    // yüz detayları yatayda sıkışır ve dönen tarafa kayar (yaw hissi)
    var sx = reduced ? 0.95 : 0.85;
    play('feat', el.feat, [
      { transform: 'translateX(0) scaleX(1)', offset: 0, easing: 'cubic-bezier(.1,.9,.3,1)' },
      { transform: 'translateX(' + dir * 12 + 'px) scaleX(' + sx + ')', offset: 0.14 },
      { transform: 'translateX(' + dir * 12 + 'px) scaleX(' + sx + ')', offset: 0.32, easing: 'ease-in-out' },
      { transform: 'translateX(' + (-dir * 2) + 'px) scaleX(1.02)', offset: 0.7 },
      { transform: 'translateX(0) scaleX(1)', offset: 1 }
    ], { duration: T });
    // saç ve kulaklar biraz gecikmeli, daha fazla savrulur
    play('hair', el.hair, [
      { transform: 'rotate(0deg)', offset: 0, easing: 'ease-out' },
      { transform: 'rotate(' + dir * (reduced ? 3 : 12) + 'deg)', offset: 0.2 },
      { transform: 'rotate(' + (-dir * (reduced ? 1 : 6)) + 'deg)', offset: 0.65, easing: 'ease-in-out' },
      { transform: 'rotate(0deg)', offset: 1 }
    ], { duration: T + 80, delay: 40 });

    if (!reduced) {
      play('stage', el.stage, [
        { transform: 'translateX(0)' }, { transform: 'translateX(' + dir * 4 + 'px)' },
        { transform: 'translateX(' + (-dir * 2) + 'px)' }, { transform: 'translateX(0)' }
      ], { duration: 120 });
    }

    setState('slapped');
    clearTimeout(S.stateTimer);
    S.stateTimer = setTimeout(function () { setState('normal'); }, T * 0.85);

    if (el.bubble.hidden && Math.random() < 1 / 4) say(nextSlapLine());
  }

  // --- Olaylar ---
  el.head.addEventListener('pointerdown', slap);
  // iOS Safari sesi ilk dokunuşta açar; tekrar çağırmak zararsız
  ['pointerdown', 'touchend', 'click'].forEach(function (n) { document.addEventListener(n, initAudio, { passive: true }); });
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();
