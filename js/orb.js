// Selected work carousel. Four project cards turn on a 3D ring.
// Drag to spin, hover a card (or a row in the index) to bring it forward,
// click to dive in and open that project's detail panel.
// Falls back to the plain index (with thumbnails) when WebGL is missing
// or the visitor prefers reduced motion.
import * as THREE from './vendor/three.module.min.js';

const section = document.querySelector('.work-orb');
if (section) start(section);

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

function start(section) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !hasWebGL()) { section.classList.add('orb-off'); return; }

  const stage = section.querySelector('.orb-stage');
  const canvas = section.querySelector('.orb-canvas');
  const label = section.querySelector('.orb-label');
  const labelNum = section.querySelector('.orb-label-num');
  const labelTitle = section.querySelector('.orb-label-title');
  const links = [...section.querySelectorAll('.project-index a')];
  const detail = section.querySelector('.orb-detail');
  const panels = [...section.querySelectorAll('.od-panel')];
  const closeBtn = section.querySelector('.od-close');

  const projects = links.map((a) => ({
    href: a.getAttribute('href'),
    layout: a.dataset.layout || 'single',
    covers: (a.dataset.cover || '').split(',').map((s) => s.trim()).filter(Boolean),
    num: a.querySelector('.pi-num').textContent.trim(),
    title: a.querySelector('.pi-title').textContent.trim(),
  }));

  // ---------- Renderer, scene, camera ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { section.classList.add('orb-off'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 2, 0.1, 100);
  const PAPER = new THREE.Color('#f4efe5');

  // ---------- The ring of project cards ----------
  const RING_R = 3.4, CARD_W = 2.4, CARD_H = 3.0;
  const ring = new THREE.Group();
  ring.rotation.x = 0.16;
  ring.position.y = 0.3;
  ring.rotation.z = -0.06;
  scene.add(ring);


  const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const cards = projects.map((p, i) => {
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: true, alphaTest: 0.5 });
    mat.color = new THREE.Color(0xffffff);
    const mesh = new THREE.Mesh(cardGeo, mat);
    const holder = new THREE.Object3D();
    const a = (i / projects.length) * Math.PI * 2;
    holder.position.set(Math.sin(a) * RING_R, 0, Math.cos(a) * RING_R);
    holder.add(mesh);
    ring.add(holder);
    mesh.userData = { index: i, angle: a, hover: 0, scale: 1, fade: 1 };
    return { mesh, holder, angle: a };
  });

  // Draw each card's texture once fonts and images are ready
  const fontsReady = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('500 44px Fraunces'), document.fonts.load('italic 400 30px Fraunces')]).catch(() => {})
    : Promise.resolve();
  fontsReady.then(() => Promise.all(projects.map((p, i) =>
    Promise.all(p.covers.map(loadImage)).then((imgs) => {
      const tex = new THREE.CanvasTexture(drawCard(p, imgs.filter(Boolean)));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      cards[i].mesh.material.map = tex;
      cards[i].mesh.material.needsUpdate = true;
    })
  ))).then(() => { section.classList.add('orb-ready'); });

  // How fast the ring turns on its own, in turns per minute. Raise for faster.
  const SPIN_TURNS_PER_MINUTE = 1.5;
  // Direction, seen from above: 1 = clockwise (the front card drifts left), -1 = anticlockwise.
  const SPIN_DIRECTION = 1;

  // ---------- State ----------
  let theta = 0;              // ring rotation
  let velocity = 0;           // spin velocity from dragging
  let seek = null;            // target theta when a card is brought forward
  let hovered = -1;           // card under the pointer or focused in the index
  let opened = -1;            // card whose detail panel is open
  let dive = 0, diveTarget = 0; // 0 = orbit, 1 = dived in
  let camZ = 11, visible = true, running = false, last = 0;
  const camBase = new THREE.Vector3();

  const TAU = Math.PI * 2;
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const frontTheta = (i) => theta + wrap(-cards[i].angle - theta);

  // ---------- Sizing ----------
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole ring in view: width needed is about the ring diameter plus a card
    // on narrow screens let the side cards bleed off the edges so the cards stay big
    const needW = camera.aspect < 1.2 ? RING_R * 1.45 + CARD_W * 0.5 : RING_R * 2 + CARD_W * 0.5;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camZ = Math.max(10, needW / (2 * tanHalf * camera.aspect));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // ---------- Pointer: drag to spin, click to dive ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let dragging = false, downX = 0, downY = 0, lastX = 0, moved = 0, pointerId = null;

  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(cards.map((c) => c.mesh), false);
    // ignore cards that are far behind the orb
    const hit = hits.find((h) => h.object.userData.fade > 0.6);
    return hit ? hit.object.userData.index : -1;
  }

  stage.addEventListener('pointerdown', (e) => {
    if (opened !== -1) return;
    dragging = true; moved = 0; downX = lastX = e.clientX; downY = e.clientY; pointerId = e.pointerId;
    velocity = 0; seek = null;
  });
  window.addEventListener('pointermove', (e) => {
    if (opened !== -1) return;
    if (dragging && e.pointerId === pointerId) {
      const dx = e.clientX - lastX; lastX = e.clientX;
      moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
      if (moved > 6) {
        stage.classList.add('dragging');
        if (!stage.hasPointerCapture(e.pointerId)) { try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
        const d = dx * 0.006;
        theta += d; velocity = d;
      }
      return;
    }
    if (e.target === canvas || stage.contains(e.target)) setHover(pick(e), 'pointer');
  });
  window.addEventListener('pointerup', (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false; stage.classList.remove('dragging');
    if (moved <= 6) {
      const i = pick(e);
      if (i !== -1) openProject(i);
    }
  });
  window.addEventListener('pointercancel', () => { dragging = false; stage.classList.remove('dragging'); });
  stage.addEventListener('pointerleave', () => { if (!dragging && hoverSource === 'pointer') setHover(-1, 'pointer'); });

  let hoverSource = null;
  function setHover(i, source) {
    if (i === hovered && source === hoverSource) return;
    hovered = i; hoverSource = i === -1 ? null : source;
    stage.classList.toggle('pointing', i !== -1 && source === 'pointer');
    links.forEach((a, k) => a.classList.toggle('is-active', k === i));
    if (i !== -1) {
      labelNum.textContent = projects[i].num;
      labelTitle.textContent = projects[i].title;
      label.classList.add('show');
    } else {
      label.classList.remove('show');
    }
  }

  // Index rows: hovering or focusing brings that card to the front, clicking dives in
  links.forEach((a, i) => {
    const bring = () => { if (opened === -1) { setHover(i, 'index'); seek = frontTheta(i); velocity = 0; } };
    a.addEventListener('mouseenter', bring);
    a.addEventListener('focus', bring);
    a.addEventListener('mouseleave', () => { if (hoverSource === 'index') setHover(-1, 'index'); });
    a.addEventListener('blur', () => { if (hoverSource === 'index') setHover(-1, 'index'); });
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      openProject(i);
    });
  });

  // ---------- Dive in / out ----------
  let lastFocus = null, closeTimer = null;
  function openProject(i, fromHistory) {
    if (opened === i) return;
    clearTimeout(closeTimer);
    opened = i;
    setHover(i, 'open');
    label.classList.remove('show');
    seek = frontTheta(i); velocity = 0;
    diveTarget = 1;
    lastFocus = links[i];
    panels.forEach((p, k) => { p.hidden = k !== i; });
    panels[i].querySelectorAll('img[loading="lazy"]').forEach((im) => { im.loading = 'eager'; });
    const txt = panels[i].querySelector('.od-text');
    txt.insertBefore(closeBtn, txt.firstChild);
    // let the camera start moving, then bring the panel in
    setTimeout(() => {
      if (opened !== i) return;
      detail.hidden = false;
      requestAnimationFrame(() => {
        detail.classList.add('open');
        detail.scrollTop = 0;
        closeBtn.focus({ preventScroll: true });
        // make sure the panel is in view (e.g. when opened from the index below the orb)
        const r = panels[i].querySelector('.od-text').getBoundingClientRect();
        if (r.top < 80 || r.top > window.innerHeight * 0.6) {
          panels[i].querySelector('.od-text').scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      });
    }, 520);
    if (!fromHistory) history.pushState({ orb: i }, '', '#project-' + projects[i].num);
    wake();
  }

  function closeProject(fromHistory) {
    if (opened === -1) return;
    opened = -1;
    diveTarget = 0;
    detail.classList.remove('open');
    closeTimer = setTimeout(() => { detail.hidden = true; panels.forEach((p) => { p.hidden = true; }); }, 450);
    setHover(-1, 'open');
    if (lastFocus) lastFocus.focus({ preventScroll: true });
    if (!fromHistory && history.state && history.state.orb !== undefined) history.back();
    wake();
  }

  closeBtn.addEventListener('click', () => closeProject());
  detail.addEventListener('click', (e) => { if (e.target === detail) closeProject(); });
  document.addEventListener('keydown', (e) => {
    if (opened === -1) return;
    if (e.key === 'Escape') { e.preventDefault(); closeProject(); }
    if (e.key === 'Tab') {
      // keep focus inside the open panel
      const f = [closeBtn, ...panels[opened].querySelectorAll('a[href], button')];
      const first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('popstate', (e) => {
    const s = e.state;
    if (s && s.orb !== undefined) openProject(s.orb, true);
    else closeProject(true);
  });

  // "Read the full case study": fade the page out, then go
  const fade = document.createElement('div');
  fade.className = 'page-fade';
  document.body.appendChild(fade);
  section.querySelectorAll('.od-open').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      fade.classList.add('on');
      setTimeout(() => { window.location.href = a.href; }, 420);
    });
  });
  // coming back with the browser's back button: clear the fade
  window.addEventListener('pageshow', () => fade.classList.remove('on'));

  // Open straight into a project from a link like index.html#project-02
  const m = location.hash.match(/^#project-(\d+)$/);
  if (m) {
    const i = projects.findIndex((p) => p.num === m[1]);
    if (i !== -1) {
      history.replaceState({ orb: i }, '', location.hash);
      section.scrollIntoView();
      theta = -cards[i].angle;
      openProject(i, true);
    }
  }

  // ---------- Render loop (only while the section is on screen) ----------
  const tmpQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  const ease = (a, b, k) => a + (b - a) * k;

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const t = now / 1000;

    // spin
    if (seek !== null) {
      theta = ease(theta, seek, 1 - Math.pow(0.0008, dt));
      if (Math.abs(seek - theta) < 0.0005) theta = seek;
    } else if (!dragging) {
      velocity *= Math.pow(0.04, dt);
      theta += velocity;
      if (hovered === -1 && opened === -1 && Math.abs(velocity) < 0.002) theta -= SPIN_DIRECTION * dt * (SPIN_TURNS_PER_MINUTE * Math.PI * 2 / 60);
    }
    ring.rotation.y = theta;

    // dive
    dive = ease(dive, diveTarget, 1 - Math.pow(0.012, dt));
    const d = dive;
    camBase.set(0, ease(0.25, 0.1, d), ease(camZ, camZ * 0.5, d));
    // when dived in, slide the scene right so the card sits beside the panel on wide screens
    const shift = camera.aspect > 1.3 ? d * -1.6 : 0;
    camera.position.set(camBase.x + shift, camBase.y, camBase.z);
    camera.lookAt(shift, 0, 0);

    // cards: always face the camera, fade toward the back, lift on hover
    ring.updateMatrixWorld();
    ring.getWorldQuaternion(tmpQ).invert();
    cards.forEach((c, i) => {
      const u = c.mesh.userData;
      c.holder.position.y = Math.sin(t * 0.9 + i * 1.7) * 0.08;
      c.holder.quaternion.copy(tmpQ).multiply(camera.quaternion);
      c.holder.getWorldPosition(tmpV);
      const depth = (tmpV.z + RING_R) / (RING_R * 2); // 0 = back, 1 = front
      u.fade = depth;
      const isHover = i === hovered;
      u.hover = ease(u.hover, isHover ? 1 : 0, 1 - Math.pow(0.002, dt));
      let opacity = 1;
      let shade = 0.38 + 0.62 * Math.pow(depth, 1.1); // darker toward the back
      let scale = 0.86 + 0.18 * depth + u.hover * 0.1;
      if (opened !== -1 || d > 0.01) {
        if (i === opened || (opened === -1 && i === hovered)) { scale *= ease(1, 1.25, d); }
        else { opacity *= ease(1, 0.0, d); }
      }
      const mat = c.mesh.material;
      mat.opacity = mat.map ? opacity : 0;
      mat.color.setScalar(shade);
      c.mesh.scale.setScalar(scale);
      c.mesh.renderOrder = Math.round(depth * 100);
    });

    renderer.render(scene, camera);

    // keep running while visible; idle frames are cheap
    requestAnimationFrame(frame);
  }

  function wake() {
    if (running || !visible || document.hidden) return;
    running = true; last = performance.now();
    requestAnimationFrame(frame);
  }
  function sleep() { running = false; }

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) wake(); else sleep();
  }, { rootMargin: '100px' }).observe(section);
  document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); else wake(); });
  wake();
}

// ---------- Helpers ----------
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Card art: the project's cover imagery, a dark fade at the bottom, number and title.
function drawCard(p, imgs) {
  const W = 720, H = 900, R = 40;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');

  g.save();
  roundRect(g, 0, 0, W, H, R); g.clip();
  g.fillStyle = '#ebe4d6'; g.fillRect(0, 0, W, H);

  const pad = 44, areaH = H - 230;
  if (p.layout === 'two' && imgs.length >= 2) {
    // two landscape pop-ups, stacked and slightly offset
    const w = W - pad * 2 - 40;
    imgs.slice(0, 2).forEach((img, k) => {
      const h = w * (img.height / img.width);
      const x = pad + (k ? 40 : 0), y = k ? pad + 40 + h * 0.78 : pad + 20;
      shadowed(g, () => drawRounded(g, img, x, y, w, h, 16, 'cover'));
    });
  } else if (p.layout === 'emails' && imgs.length) {
    const n = Math.min(4, imgs.length), gap = 18, colW = (W - pad * 2 - gap * (n - 1)) / n;
    imgs.slice(0, n).forEach((img, k) => {
      const y = pad + (k % 2) * 40;
      shadowed(g, () => drawRounded(g, img, pad + k * (colW + gap), y, colW, H - y + 40, 12, 'width-top'));
    });
  } else if (p.layout === 'quad' && imgs.length >= 4) {
    const gap = 18, cw = (W - pad * 2 - gap) / 2, ch = (areaH + 60 - pad - gap) / 2;
    imgs.slice(0, 4).forEach((img, k) => {
      shadowed(g, () => drawRounded(g, img, pad + (k % 2) * (cw + gap), pad + Math.floor(k / 2) * (ch + gap), cw, ch, 14, 'cover'));
    });
  } else if (imgs[0]) {
    drawRounded(g, imgs[0], 0, 0, W, H, 0, 'cover');
  }

  // bottom fade + text
  const grd = g.createLinearGradient(0, H * 0.48, 0, H);
  grd.addColorStop(0, 'rgba(46,40,35,0)');
  grd.addColorStop(0.55, 'rgba(46,40,35,.78)');
  grd.addColorStop(1, 'rgba(46,40,35,.96)');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);

  g.fillStyle = '#e7c875';
  g.font = 'italic 400 40px Fraunces, Georgia, serif';
  g.textBaseline = 'alphabetic';
  const lines = wrapText(g, p.title, '500 58px Fraunces, Georgia, serif', W - 96);
  const lineH = 64;
  const titleTop = H - 52 - (lines.length - 1) * lineH;
  g.fillText(p.num, 48, titleTop - 62);
  g.fillStyle = '#f4efe5';
  g.font = '500 58px Fraunces, Georgia, serif';
  lines.forEach((l, k) => g.fillText(l, 48, titleTop + k * lineH));
  g.restore();

  // hairline border
  g.strokeStyle = 'rgba(245,241,234,.25)'; g.lineWidth = 2;
  roundRect(g, 1, 1, W - 2, H - 2, R - 1); g.stroke();
  return c;
}

function shadowed(g, fn) {
  g.save();
  g.shadowColor = 'rgba(81,72,63,.22)'; g.shadowBlur = 30; g.shadowOffsetY = 12;
  fn();
  g.restore();
}

function drawRounded(g, img, x, y, w, h, r, mode) {
  g.save();
  roundRect(g, x, y, w, h, r); g.clip();
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (mode === 'cover') {
    const s = Math.max(w / img.width, h / img.height);
    sw = w / s; sh = h / s; sx = (img.width - sw) / 2; sy = (img.height - sh) / 2;
  } else if (mode === 'width-top' || mode === 'contain-top') {
    const s = w / img.width;
    sh = Math.min(img.height, h / s);
  }
  g.drawImage(img, sx, sy, sw, sh, x, y, w, mode === 'cover' ? h : sh * (w / sw));
  g.restore();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function wrapText(g, text, font, maxW) {
  g.save(); g.font = font;
  const words = text.split(' '), lines = [];
  let line = '';
  words.forEach((w) => {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  });
  if (line) lines.push(line);
  g.restore();
  return lines;
}
