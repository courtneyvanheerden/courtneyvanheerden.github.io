// Small enhancements: header border on scroll, fade-in on scroll, click-to-zoom images.
(function () {
  var header = document.querySelector('.site-header');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Lightbox: any <img data-zoom> opens full size. Tall images (emails) scroll.
  var box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Enlarged image');
  var big = document.createElement('img');
  box.appendChild(big);
  document.body.appendChild(box);

  function close() { box.classList.remove('open', 'tall'); document.body.style.overflow = ''; }
  document.addEventListener('click', function (e) {
    var img = e.target.closest('img[data-zoom]');
    if (img) {
      e.preventDefault();
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      box.classList.toggle('tall', img.naturalHeight > img.naturalWidth * 1.8);
      box.classList.add('open');
      box.scrollTop = 0;
      document.body.style.overflow = 'hidden';
    } else if (box.classList.contains('open') && box.contains(e.target)) {
      close();
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
})();
