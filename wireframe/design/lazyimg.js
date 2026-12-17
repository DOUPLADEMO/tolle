/* Tolle lazy képbetöltő
   - minden kártyán előbb egy 24 px-es, beágyazott WebP előnézet (LQIP, nagyításkor magától lágy) látszik csillogó fénysávval; a valódi kép egyből megjelenik fölötte, az előnézet elhalványul
   - IntersectionObserver: a képet már a látótér előtt ~350 px-szel elkezdi tölteni (adattakarékos módban csak a látótérben)
   - legfeljebb 3 kép töltődik egyszerre; ha a kártya kigördül, mielőtt sorra kerülne, nem tölt feleslegesen
   - decode() után cserél, így a kép nem akad be; az előnézet soronként lépcsőzve halványul el (szűrőt nem animálunk: iOS-en fehér négyzetet és villogást okozott)
   - újrarenderelésnél (nyelv- vagy kategóriaváltás) az már betöltött kép azonnal, animáció nélkül jelenik meg
   - hiba esetén egyszer újrapróbálja, majd a böngésző "online" eseményére
   Használat: a kártya `.lz.lz-wait` elem, benne <img class="lq" src="LQIP"><img class="hi" data-src="valódi kép">; renderelés után TolleLazy.scan(tároló) */
(function (w) {
  var MAX = 3, queue = [], active = 0, done = {}, watched = [], io = null;
  var saveData = false;
  try { saveData = !!(navigator.connection && navigator.connection.saveData); } catch (e) {}

  function fetchImg(url) {
    return new Promise(function (ok, fail) {
      var p = new Image();
      p.decoding = 'async';
      p.onload = function () { (p.decode ? p.decode() : Promise.resolve()).then(ok, ok); };
      p.onerror = fail;
      p.src = url;
    });
  }

  function show(box, img, url, instant) {
    img.src = url;
    img.dataset.state = 'done';
    if (instant) box.classList.add('lz-instant');
    box.classList.remove('lz-wait');
    box.classList.add('lz-ok');
  }

  function start(box, img) {
    var url = img.dataset.src, tries = 0;
    active++;
    img.dataset.state = 'loading';
    (function attempt() {
      fetchImg(url).then(function () {
        done[url] = 1;
        if (img.isConnected) show(box, img, url, false);
        active--; pump();
      }, function () {
        if (tries++ < 1) { setTimeout(attempt, 700); return; }
        img.dataset.state = 'error';
        box.classList.remove('lz-wait');
        box.classList.add('lz-err');
        active--; pump();
      });
    })();
  }

  function pump() {
    while (active < MAX && queue.length) {
      var box = queue.shift(), img = box.querySelector('img[data-src]');
      if (!img || !box.isConnected || img.dataset.state !== 'queued') continue;
      start(box, img);
    }
  }

  function enqueue(box) {
    var img = box.querySelector('img[data-src]');
    if (!img || (img.dataset.state && img.dataset.state !== 'idle')) return;
    img.dataset.state = 'queued';
    queue.push(box);
    pump();
  }

  function dequeue(box) {
    var img = box.querySelector('img[data-src]');
    if (img && img.dataset.state === 'queued') {
      img.dataset.state = 'idle';
      queue = queue.filter(function (b) { return b !== box; });
    }
  }

  function onIntersect(entries) {
    entries.forEach(function (e) { e.isIntersecting ? enqueue(e.target) : dequeue(e.target); });
  }

  function scan(root) {
    root = root || document;
    if (io) watched = watched.filter(function (b) {
      if (b.isConnected) return true;
      io.unobserve(b); return false;
    });
    var boxes = root.querySelectorAll('.lz.lz-wait');
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i], img = box.querySelector('img[data-src]');
      if (!img) continue;
      box.style.setProperty('--d', (i % 4) * 70 + 'ms');
      if (done[img.dataset.src]) { show(box, img, img.dataset.src, true); continue; }
      img.dataset.state = 'idle';
      if (!('IntersectionObserver' in w)) { enqueue(box); continue; }
      if (!io) io = new IntersectionObserver(onIntersect, { rootMargin: saveData ? '0px' : '350px 0px' });
      watched.push(box);
      io.observe(box);
    }
  }

  w.addEventListener('online', function () {
    var errs = document.querySelectorAll('.lz.lz-err');
    for (var i = 0; i < errs.length; i++) {
      var box = errs[i], img = box.querySelector('img[data-src]');
      if (!img) continue;
      box.classList.remove('lz-err'); box.classList.add('lz-wait');
      img.dataset.state = 'queued'; queue.push(box);
    }
    pump();
  });

  w.TolleLazy = { scan: scan };
})(window);
