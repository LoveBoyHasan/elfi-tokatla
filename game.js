/* Elfi Tokatla - oyun mantığı (saf JS, bağımlılık yok, hiçbir şey saklanmaz) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var el = {
    stage: $('stage'), elf: $('elf'), head: $('head'), hair: $('hair'), feat: $('feat'), face: $('face'),
    bubble: $('bubble'), fx: $('fx'), hint: $('hint'), printL: $('printL'), printR: $('printR')
  };

  var LINES = ['Saçımı bozma!', 'Ben ölümsüzüm, sen değilsin!', 'Bu yüz 900 yaşında, saygı göster!',
    'Annemi arıyorum!', 'Hiç acımadı... aslında acıdı.', 'Kulaklarıma dokunma!'];
  var STREAK_GAP = 450, STREAK_GOAL = 5, KO_MS = 1500;

  var S = { streak: 0, lastSlap: 0, ko: false, hinted: false, stateTimer: 0, bubbleTimer: 0, koTimer: 0 };
  var anims = { head: null, hair: null, feat: null, stage: null, printL: null, printR: null };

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
  // Ses çalmayı dener; bağlam uykudaysa önce uyandırır (iOS Safari)
  function slapSound(ko) {
    if (!ctx) return;
    if (ctx.state !== 'running') { try { ctx.resume().then(function () { playSlap(ko); }, function () {}); } catch (e) {} return; }
    playSlap(ko);
  }
  function playSlap(ko) {
    try {
      var t = ctx.currentTime, r = function () { return 0.9 + Math.random() * 0.2; }, k = ko ? 1.25 : 1;
      noise(t, 800 * r(), 'peaking', 2500 * r(), 1, 1.0 * r() * k, 0.09 * r(), 9);   // ana "şlap" çatırtısı
      noise(t, 4000, 'bandpass', 6000 * r(), 1.5, 0.45 * r() * k, 0.02, 0);          // keskin ten çıtırtısı
      var o = ctx.createOscillator(), og = ctx.createGain();                        // hafif et sesi
      o.frequency.setValueAtTime(160 * r(), t); o.frequency.exponentialRampToValueAtTime(70, t + 0.06);
      og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.25, t + 0.003);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.08);
      if (ko) {
        noise(t, 6000, 'bandpass', 8000, 1.2, 0.35, 0.05, 0);                       // daha parlak katman
        var w = ctx.createOscillator(), wg = ctx.createGain();                      // inen "bwiiuu" ıslığı
        w.type = 'sine'; w.frequency.setValueAtTime(900, t + 0.05); w.frequency.exponentialRampToValueAtTime(250, t + 0.35);
        wg.gain.setValueAtTime(0.0001, t + 0.05); wg.gain.linearRampToValueAtTime(0.09, t + 0.07);
        wg.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        w.connect(wg); wg.connect(master); w.start(t + 0.05); w.stop(t + 0.37);
      }
    } catch (e) { /* ses çalınamadı */ }
  }

  // --- Yardımcılar ---
  function setState(s) { el.elf.setAttribute('class', 'state-' + s); }
  function say(text) {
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
  function printHit(key) { // vurulan yanakta kırmızı el izi, 1.5 sn'de silinir
    play(key, el[key], [{ opacity: 0.75 }, { opacity: 0.75, offset: 0.25 }, { opacity: 0 }], { duration: 1500 });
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
    popText(st.width / 2, st.height * 0.28, Math.random() < 0.5 ? 'BAYILDI!' : 'ŞAP ŞAP ŞAP!', 'big');
    S.koTimer = setTimeout(function () { S.ko = false; S.streak = 0; setState('normal'); }, KO_MS);
  }

  function slap(e) {
    e.preventDefault();
    initAudio();
    if (!S.hinted) { S.hinted = true; el.hint.classList.add('gone'); }
    var r = el.face.getBoundingClientRect(), st = el.stage.getBoundingClientRect();
    var hitLeft = e.clientX < r.left + r.width / 2;
    var dir = hitLeft ? 1 : -1;               // sola vurunca sağa savrulur
    var now = performance.now();
    S.streak = (now - S.lastSlap <= STREAK_GAP) ? S.streak + 1 : 1;
    S.lastSlap = now;

    popText(e.clientX - st.left, e.clientY - st.top, '<span class="hand">🖐️</span>ŞAP!');
    printHit(hitLeft ? 'printL' : 'printR');
    if (S.ko) { slapSound(false); return; }  // sersemleme sürerken dönüş bölünmez

    if (S.streak >= STREAK_GOAL) { slapSound(true); knockout(); return; }
    slapSound(false);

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

    if (el.bubble.hidden && Math.random() < 1 / 6) say(LINES[Math.floor(Math.random() * LINES.length)]);
  }

  // --- Olaylar ---
  el.head.addEventListener('pointerdown', slap);
  // iOS Safari sesi ilk dokunuşta açar; tekrar çağırmak zararsız
  ['pointerdown', 'touchend', 'click'].forEach(function (n) { document.addEventListener(n, initAudio, { passive: true }); });
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();
