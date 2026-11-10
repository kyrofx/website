// Content, navigation, and every project link work without JavaScript.
const elementAnimations = new WeakMap();

function animate(element, frames, options = {}) {
  elementAnimations.get(element)?.cancel();
  if (!element.animate) return;
  const animation = element.animate(frames, {
    duration: 550, easing: 'cubic-bezier(.16, 1, .3, 1)', ...options,
  });
  elementAnimations.set(element, animation);
}

// A shared highlight follows pointer and keyboard focus without moving the links.
const navigation = document.querySelector('.navigation');
if (navigation) {
  const links = [...navigation.querySelectorAll('a')];
  const indicator = document.createElement('span');
  indicator.className = 'nav-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  navigation.prepend(indicator);
  navigation.classList.add('has-indicator');
  let highlighted = null;
  const highlight = (link) => {
    highlighted = link;
    links.forEach((item) => item.classList.toggle('is-highlighted', item === link));
    indicator.style.opacity = link ? '1' : '0';
    if (link) {
      indicator.style.width = `${link.offsetWidth}px`;
      indicator.style.transform = `translateX(${link.offsetLeft}px)`;
    }
  };
  const restore = () => highlight(links.find((link) => link === document.activeElement)
    || links.find((link) => link.hasAttribute('aria-current')));
  navigation.addEventListener('pointerover', (event) => {
    const link = event.target.closest('a');
    if (link) highlight(link);
  });
  navigation.addEventListener('pointerleave', restore);
  navigation.addEventListener('focusin', (event) => highlight(event.target.closest('a')));
  navigation.addEventListener('focusout', () => queueMicrotask(restore));
  window.addEventListener('resize', () => highlight(highlighted));
  restore();
}

// Damped springs move only while the name is being touched, hovered, or settling.
const nameplate = document.querySelector('.nameplate');
if (nameplate) {
  const name = nameplate.querySelector('.name');
  const letters = [...name.querySelectorAll('.letter')];
  const states = letters.map(() => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 0 }));
  let frame = 0;
  let previousTime = 0;
  let bounds;
  let centers;
  let plate;

  // The lens: a circle under the pointer where the name is redrawn as characters
  // in the site's spectrum. It reads the same spring state as the letters.
  const spectrum = ['#078d70', '#26ceaa', '#98e8c1', '#7bade2', '#5049cc', '#3d1a78'];
  const glyphs = '.:-=+*#%@';
  const pad = 40;
  const lens = { x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 0, placed: false };
  const canvas = document.createElement('canvas');
  canvas.className = 'name-lens';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  const mask = document.createElement('canvas');
  const maskContext = mask.getContext('2d', { willReadFrequently: true });
  let geometry = null;
  if (context && maskContext) nameplate.append(canvas);
  const layout = () => {
    const style = getComputedStyle(name);
    const size = parseFloat(style.fontSize);
    const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    maskContext.font = font;
    const metrics = maskContext.measureText('k');
    const ascent = metrics.fontBoundingBoxAscent || size * .9;
    const descent = metrics.fontBoundingBoxDescent || size * .21;
    const cellWidth = Math.max(8, Math.round(size / 30));
    const cellHeight = Math.round(cellWidth * 1.45);
    const width = nameplate.clientWidth;
    const height = nameplate.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round((height + pad * 2) * ratio);
    mask.width = Math.ceil(width / cellWidth);
    mask.height = Math.ceil(height / cellHeight);
    geometry = {
      font, width, height, ratio, cellWidth, cellHeight,
      radius: Math.max(64, Math.min(170, size * .36)),
      boxes: letters.map((letter) => ({
        char: letter.dataset.letter,
        left: name.offsetLeft + letter.offsetLeft, top: name.offsetTop + letter.offsetTop,
        width: letter.offsetWidth, height: letter.offsetHeight,
        baseline: (letter.offsetHeight - ascent - descent) / 2 + ascent,
      })),
    };
  };
  const drawLens = (time) => {
    if (!geometry) return;
    const { width, height, ratio, cellWidth, cellHeight } = geometry;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height + pad * 2);
    if (lens.r < 1) return;
    // Coverage per cell, with each letter drawn where its spring currently holds it.
    maskContext.setTransform(1, 0, 0, 1, 0, 0);
    maskContext.clearRect(0, 0, mask.width, mask.height);
    maskContext.setTransform(1 / cellWidth, 0, 0, 1 / cellHeight, 0, 0);
    maskContext.font = geometry.font;
    maskContext.textBaseline = 'alphabetic';
    maskContext.fillStyle = '#000';
    geometry.boxes.forEach((box, i) => {
      const state = states[i];
      maskContext.save();
      maskContext.translate(box.left + box.width * .5 + state.x, box.top + box.height * .75 + state.y);
      maskContext.rotate(state.r * Math.PI / 180);
      maskContext.fillText(box.char, -box.width * .5, -box.height * .75 + box.baseline);
      maskContext.restore();
    });
    maskContext.fillRect(0, height - 5, width, 5);
    const firstColumn = Math.max(0, Math.floor((lens.x - lens.r) / cellWidth));
    const lastColumn = Math.min(mask.width - 1, Math.ceil((lens.x + lens.r) / cellWidth));
    const firstRow = Math.max(0, Math.floor((lens.y - lens.r) / cellHeight));
    const lastRow = Math.min(mask.height - 1, Math.ceil((lens.y + lens.r) / cellHeight));
    context.save();
    context.translate(0, pad);
    context.beginPath();
    context.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = '#111';
    context.fillRect(lens.x - lens.r, lens.y - lens.r, lens.r * 2, lens.r * 2);
    if (lastColumn >= firstColumn && lastRow >= firstRow) {
      const pixels = maskContext.getImageData(firstColumn, firstRow, lastColumn - firstColumn + 1, lastRow - firstRow + 1);
      const beat = Math.floor(time / 120);
      context.font = `700 ${cellHeight - 1}px "Courier New", monospace`;
      context.textBaseline = 'top';
      for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
          const ink = pixels.data[((row - firstRow) * pixels.width + column - firstColumn) * 4 + 3] / 255;
          const seed = (column * 374761393 + row * 668265263) >>> 0;
          if (ink < .04) {
            if (seed % 3) continue;
            context.globalAlpha = .22;
            context.fillStyle = '#fff';
            context.fillText('.', column * cellWidth, row * cellHeight);
            continue;
          }
          let index = Math.min(glyphs.length - 1, Math.floor(Math.min(1, ink * 1.3) * glyphs.length));
          // A few cells change character each beat, so the lens never sits still.
          if ((seed + beat) % 9 === 0) index = (index + 1 + seed % 3) % glyphs.length;
          context.globalAlpha = .7 + ink * .3;
          context.fillStyle = spectrum[Math.min(5, Math.floor(column * cellWidth / width * 6))];
          context.fillText(glyphs[index], column * cellWidth, row * cellHeight);
        }
      }
    }
    context.restore();
    context.globalAlpha = 1;
    context.lineWidth = 1.5;
    context.strokeStyle = '#111';
    context.beginPath();
    context.arc(lens.x, lens.y + pad, Math.max(0, lens.r - .75), 0, Math.PI * 2);
    context.stroke();
  };
  const measure = () => {
    bounds = name.getBoundingClientRect();
    plate = nameplate.getBoundingClientRect();
    centers = letters.map((letter) => bounds.left + letter.offsetLeft + letter.offsetWidth / 2);
  };
  const render = (letter, state) => {
    letter.style.setProperty('--letter-x', `${state.x.toFixed(3)}px`);
    letter.style.setProperty('--letter-y', `${state.y.toFixed(3)}px`);
    letter.style.setProperty('--letter-r', `${state.r.toFixed(3)}deg`);
    letter.style.setProperty('--echo-x', `${(-state.x * .7).toFixed(3)}px`);
    letter.style.setProperty('--echo-y', `${(-state.y * .65).toFixed(3)}px`);
    letter.style.setProperty('--echo-opacity', Math.min(.4, Math.abs(state.y) / 65).toFixed(3));
  };
  const tick = (time) => {
    const dt = Math.min((time - previousTime) / 1000 || .016, .032);
    previousTime = time;
    let moving = false;
    states.forEach((state, i) => {
      for (const axis of ['x', 'y', 'r']) {
        const target = state[`t${axis}`];
        const velocity = `v${axis}`;
        state[velocity] += ((target - state[axis]) * 190 - state[velocity] * 20) * dt;
        state[axis] += state[velocity] * dt;
        if (Math.abs(target - state[axis]) > .02 || Math.abs(state[velocity]) > .02) moving = true;
        else { state[axis] = target; state[velocity] = 0; }
      }
      render(letters[i], state);
    });
    const follow = Math.min(1, dt * 16);
    lens.x += (lens.tx - lens.x) * follow;
    lens.y += (lens.ty - lens.y) * follow;
    lens.r += (lens.tr - lens.r) * Math.min(1, dt * 11);
    if (lens.tr === 0 && lens.r < 1) { lens.r = 0; lens.placed = false; }
    if (context && maskContext) drawLens(time);
    frame = moving || lens.r > 0 || lens.tr > 0 ? requestAnimationFrame(tick) : 0;
  };
  const start = () => {
    if (!frame) { previousTime = performance.now(); frame = requestAnimationFrame(tick); }
  };
  const respond = (event) => {
    if (!event.isPrimary) return;
    if (!bounds) measure();
    if (!geometry && context && maskContext) layout();
    lens.tx = event.clientX - plate.left;
    lens.ty = event.clientY - plate.top;
    if (!lens.placed) { lens.x = lens.tx; lens.y = lens.ty; lens.placed = true; }
    lens.tr = geometry ? geometry.radius : 0;
    const vertical = Math.max(0, 1 - Math.abs(event.clientY - (bounds.top + bounds.height / 2)) / bounds.height);
    states.forEach((state, i) => {
      const distance = event.clientX - centers[i];
      const influence = Math.max(0, 1 - Math.abs(distance) / (bounds.width * .42)) * vertical;
      state.tx = distance * influence * .045;
      state.ty = -30 * influence;
      state.tr = distance * influence * .025;
      letters[i].classList.toggle('is-near', Math.abs(distance) < letters[i].offsetWidth * .5 && vertical > .4);
    });
    start();
  };
  const release = () => {
    states.forEach((state) => { state.tx = 0; state.ty = 0; state.tr = 0; });
    letters.forEach((letter) => letter.classList.remove('is-near'));
    lens.tr = 0;
    start();
  };
  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    states.forEach((state, i) => {
      Object.keys(state).forEach((key) => { state[key] = 0; });
      render(letters[i], state);
      letters[i].classList.remove('is-near');
    });
    bounds = null;
    geometry = null;
    lens.r = 0; lens.tr = 0; lens.placed = false;
    context?.clearRect(0, 0, canvas.width, canvas.height);
    name.classList.add('is-kinetic');
  };
  nameplate.addEventListener('pointerenter', (event) => { measure(); respond(event); });
  nameplate.addEventListener('pointermove', respond);
  nameplate.addEventListener('pointerdown', (event) => { measure(); respond(event); });
  nameplate.addEventListener('pointerup', (event) => { if (event.pointerType !== 'mouse') release(); });
  nameplate.addEventListener('pointerleave', release);
  nameplate.addEventListener('pointercancel', release);
  window.addEventListener('resize', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('scroll', () => { bounds = null; }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  reset();
}

// Enter from the side the pointer actually crosses, rather than always wiping up.
document.querySelectorAll('.project a').forEach((link) => {
  link.addEventListener('pointerenter', (event) => {
    const bounds = link.getBoundingClientRect();
    link.style.setProperty('--entry-edge', event.clientY < bounds.top + bounds.height / 2 ? 'top' : 'bottom');
  });
});

// Names and figures resolve out of the same characters as the intro.
const scrambleTimers = new WeakMap();
function scramble(element, pool, duration = 420) {
  const final = element.dataset.final || (element.dataset.final = element.textContent);
  cancelAnimationFrame(scrambleTimers.get(element));
  const started = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - started) / duration);
    const settled = Math.floor(progress * final.length);
    let text = final.slice(0, settled);
    for (let i = settled; i < final.length; i++) {
      text += /[\s.,-]/.test(final[i]) ? final[i] : pool[Math.floor(Math.random() * pool.length)];
    }
    element.textContent = text;
    if (progress < 1) scrambleTimers.set(element, requestAnimationFrame(step));
  };
  step(started);
}
document.querySelectorAll('.project-entry').forEach((entry) => {
  const label = entry.querySelector('[data-scramble]');
  if (!label) return;
  const run = () => scramble(label, '.:-=+*#%@');
  entry.addEventListener('pointerenter', run);
  entry.addEventListener('focus', run);
});

function observeEntrances() {
  if (!('IntersectionObserver' in window)) return;
  const targets = document.querySelectorAll('.home-content h2, .project, .contact-links li, .now-list > div, .about-facts > div, .homelab h2, .lab-stats > div, .contact-details > div, .site-footer');
  const assembled = new WeakSet();
  if (document.documentElement.classList.contains('ascii-used')) {
    targets.forEach((target) => {
      const rect = target.getBoundingClientRect();
      if (rect.top < innerHeight && rect.bottom > 0) assembled.add(target);
    });
  }
  const observer = new IntersectionObserver((entries) => {
    let order = 0;
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      target.querySelectorAll('[data-figure]').forEach((figure) => scramble(figure, '0123456789', 900));
      if (assembled.has(target)) return;
      animate(target, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'translateY(0)' }], { delay: Math.min(order++ * 45, 180) });
    });
  }, { threshold: .12 });
  targets.forEach((target) => observer.observe(target));
}
if (document.documentElement.classList.contains('ascii-pending')) {
  window.addEventListener('ascii:ready', observeEntrances, { once: true });
} else observeEntrances();

const filters = document.querySelector('.project-filters');
if (filters) {
  const buttons = [...filters.querySelectorAll('[data-filter]')];
  const projects = [...document.querySelectorAll('.project-index .project')];
  const status = document.querySelector('[data-filter-status]');
  filters.hidden = false;
  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    const previousPositions = new Map(projects.filter((project) => !project.hidden).map((project) => [project, project.getBoundingClientRect().top]));
    projects.forEach((project) => elementAnimations.get(project)?.cancel());
    buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    let count = 0;
    projects.forEach((project) => {
      const matches = button.dataset.filter === 'all' || project.dataset.kind === button.dataset.filter;
      project.hidden = !matches;
      if (matches) count++;
    });
    projects.filter((project) => !project.hidden).forEach((project, i) => {
      const existed = previousPositions.has(project);
      const offset = existed ? previousPositions.get(project) - project.getBoundingClientRect().top : 16;
      animate(project, [
        { opacity: existed ? 1 : 0, transform: `translateY(${offset}px)` },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 420, delay: existed ? 0 : i * 30 });
    });
    status.textContent = `${count} ${count === 1 ? status.dataset.singular : status.dataset.noun}`;
  });
}

const copyButton = document.querySelector('[data-copy]');
if (copyButton && navigator.clipboard && window.isSecureContext) {
  copyButton.hidden = false;
  let resetLabel;
  const label = copyButton.textContent;
  copyButton.addEventListener('click', async () => {
    const status = document.querySelector('[data-copy-status]');
    try {
      await navigator.clipboard.writeText(copyButton.dataset.copy);
      status.textContent = copyButton.dataset.success;
      copyButton.textContent = copyButton.dataset.copied;
      clearTimeout(resetLabel);
      resetLabel = setTimeout(() => { copyButton.textContent = label; }, 2000);
    } catch {
      status.textContent = copyButton.dataset.failure;
    }
  });
}

// Wait for the intro to hand the page over before opening anything on top of it.
function whenSettled(run) {
  const root = document.documentElement;
  if (root.classList.contains('ascii-pending') || root.classList.contains('ascii-active')) {
    window.addEventListener('ascii:ready', run, { once: true });
  } else run();
}

// Project write-ups: the address fragment is the state, so links, back and reload all work.
const posts = [...document.querySelectorAll('dialog.post')];
if (posts.length && posts[0].showModal) {
  document.documentElement.classList.add('has-dialogs');
  const sync = () => {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* Malformed fragment. */ }
    const target = posts.find((post) => post.id === id);
    posts.forEach((post) => { if (post !== target && post.open) post.close(); });
    if (target && !target.open) { target.showModal(); target.scrollTop = 0; }
  };
  posts.forEach((post) => {
    post.addEventListener('close', () => {
      if (location.hash.slice(1) === post.id) history.replaceState(null, '', location.pathname + location.search);
    });
    post.addEventListener('click', (event) => {
      if (event.target === post || event.target.closest('[data-post-close]')) {
        event.preventDefault();
        post.close();
      }
    });
  });
  window.addEventListener('hashchange', sync);
  whenSettled(sync);
}
