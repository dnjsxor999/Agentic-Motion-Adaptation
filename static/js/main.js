/* ADLIB project page: the page's small utilities. The PDF viewer, the BibTeX copy and the scroll fade-in are the
   paper-template's (Seemandhar Jain, CC BY-SA 4.0); the top bar's state and the section links are new. */

// ── PDF viewer (template) ── used once the paper is out: openPDF('static/pdfs/paper.pdf', 'ADLIB')
function openPDF(url, title) {
  var overlay = document.getElementById('pdfOverlay');
  document.getElementById('pdfTitle').textContent = title || 'PDF';
  document.getElementById('pdfDownload').href = url;
  document.getElementById('pdfNewTab').href = url;
  document.getElementById('pdfFrame').src = url;
  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(function () { requestAnimationFrame(function () { overlay.classList.add('show'); }); });
}

function closePDF() {
  var overlay = document.getElementById('pdfOverlay');
  overlay.classList.remove('show');
  document.body.style.overflow = '';
  setTimeout(function () {
    overlay.classList.remove('active');
    document.getElementById('pdfFrame').src = '';
  }, 250);
}

document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePDF(); });
document.getElementById('pdfOverlay').addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closePDF();
});

// ── BibTeX copy ── the entry is one <span class="bl"> per line inside #bibtex
(function () {
  var el = document.getElementById('bibtex'), btn = document.getElementById('bibtexCopy');
  if (!el || !btn) return;
  function entry() {
    return Array.prototype.map.call(el.querySelectorAll('.bl'), function (l) { return l.textContent; }).join('\n') + '\n';
  }
  function done(ok) {
    btn.textContent = ok ? 'Copied' : 'Select and copy';
    btn.classList.toggle('is-done', ok);
    setTimeout(function () { btn.textContent = 'Copy'; btn.classList.remove('is-done'); }, 2000);
  }
  function selectAll() {
    var r = document.createRange(); r.selectNodeContents(el);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }
  btn.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(entry()).then(function () { done(true); }, function () { selectAll(); done(false); });
    } else { selectAll(); done(false); }
  });
})();

// ── scroll fade-in (template) ──
(function () {
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.fade-in').forEach(function (el) { io.observe(el); });
})();

// ── the top bar: a hairline once the page scrolls; the link of the section in view ──
(function () {
  var bar = document.getElementById('topbar');
  var links = Array.prototype.slice.call(document.querySelectorAll('.toplinks a'));
  var sections = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  function onScroll() {
    bar.classList.toggle('scrolled', window.scrollY > 8);
    var y = window.scrollY + window.innerHeight * 0.35;
    var current = -1;
    sections.forEach(function (s, i) { if (s && s.offsetTop <= y) current = i; });
    links.forEach(function (a, i) { a.classList.toggle('active', i === current); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
