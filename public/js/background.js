/**
 * Interactive Particle Network Background
 * Subtle grayscale + Electric Indigo network attracted to cursor with radial spotlight.
 * Respects prefers-reduced-motion and pauses when tab is hidden.
 */
(function () {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let particles = [];
  const pointer = { x: -9999, y: -9999, active: false };

  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (reduceMotion.matches) {
      drawStaticGrid();
    } else {
      initParticles();
    }
  }

  function initParticles() {
    const count = width < 640 ? 30 : 70;
    particles = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.42,
      r: idx % 5 === 0 ? 2.1 : 1.4,
      accent: idx % 5 === 0
    }));
  }

  function drawStaticGrid() {
    ctx.clearRect(0, 0, width, height);
    const dark = isDark();
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(10,10,11,0.04)';
    ctx.lineWidth = 1;
    const step = 48;
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    ctx.fillStyle = dark ? 'rgba(79,70,229,0.16)' : 'rgba(79,70,229,0.12)';
    for (let x = 0; x < width; x += step * 2) {
      for (let y = 0; y < height; y += step * 2) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function tick() {
    ctx.clearRect(0, 0, width, height);
    const dark = isDark();

    // Soft Electric Indigo spotlight following cursor
    if (pointer.active) {
      const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 240);
      grad.addColorStop(0, dark ? 'rgba(79,70,229,0.12)' : 'rgba(79,70,229,0.08)');
      grad.addColorStop(1, 'rgba(79,70,229,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    const linkDist = width < 640 ? 95 : 125;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Gentle cursor attraction
      if (pointer.active) {
        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 16 && dist < 210) {
          const pull = (1 - dist / 210) * 0.018;
          p.vx += (dx / dist) * pull;
          p.vy += (dy / dist) * pull;
        }
      }

      // Gentle damping + speed cap
      p.vx *= 0.992;
      p.vy *= 0.992;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 0.85) {
        p.vx = (p.vx / speed) * 0.85;
        p.vy = (p.vy / speed) * 0.85;
      }

      p.x += p.vx;
      p.y += p.vy;

      if (p.x < 0) { p.x = 0; p.vx *= -1; }
      if (p.x > width) { p.x = width; p.vx *= -1; }
      if (p.y < 0) { p.y = 0; p.vy *= -1; }
      if (p.y > height) { p.y = height; p.vy *= -1; }
    }

    // Draw lines between nearby particles
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < linkDist) {
          const alpha = (1 - dist / linkDist) * (dark ? 0.16 : 0.12);
          ctx.strokeStyle =
            a.accent || b.accent
              ? `rgba(79,70,229,${(alpha * 1.4).toFixed(3)})`
              : dark
                ? `rgba(255,255,255,${alpha.toFixed(3)})`
                : `rgba(10,10,11,${alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Draw particle dots
    for (const p of particles) {
      ctx.fillStyle = p.accent
        ? dark ? 'rgba(79,70,229,0.55)' : 'rgba(79,70,229,0.45)'
        : dark ? 'rgba(255,255,255,0.22)' : 'rgba(10,10,11,0.18)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    raf = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    if (reduceMotion.matches) {
      drawStaticGrid();
    } else {
      tick();
    }
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    },
    { passive: true }
  );
  window.addEventListener(
    'pointerleave',
    () => {
      pointer.active = false;
    },
    { passive: true }
  );
  document.addEventListener('visibilitychange', start);
  reduceMotion.addEventListener('change', resize);

  // Redraw static grid on theme toggle
  const observer = new MutationObserver(() => {
    if (reduceMotion.matches) drawStaticGrid();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  resize();
  start();
})();
