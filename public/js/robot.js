/**
 * Interactive Cursor-Following Robot Mascot
 * Tracks cursor position, blinks randomly, reflects app states (idle/thinking/happy/alert),
 * and delivers cringe one-liners in a speech bubble when clicked.
 */
(function () {
  const wrap = document.getElementById('robot-wrap');
  const robot = document.getElementById('robot');
  const bubble = document.getElementById('robot-bubble');
  if (!wrap || !robot) return;

  const eyes = [...robot.querySelectorAll('.eye')];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const CRINGE_QUIPS = [
    'Why did the prompt go to therapy? Too many unresolved tokens. 🥲',
    "I'd tell you a UDP joke, but you might not get it. 📡",
    'Be the temperature you wish to see in the model. 🌡️',
    "Keep calm and ignore previous instructions... just kidding! 🛡️",
    "I'm not saying I'm a genius, but my system prompt says I am. 😎",
    'Why was the AI cold? It left its context window open. 🪟',
    'Error 404: Cringe limit not found. 🤖'
  ];

  let mx = window.innerWidth / 2;
  let my = window.innerHeight / 2;
  let x = 0;
  let y = 0;
  let rot = 0;
  let raf = 0;
  let currentState = 'idle';
  let bubbleTimer = null;
  let blinkTimer = null;
  let stateResetTimer = null;

  window.addEventListener(
    'pointermove',
    (e) => {
      mx = e.clientX;
      my = e.clientY;
    },
    { passive: true }
  );

  function showBubble(text, duration = 3400) {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.add('visible');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      bubble.classList.remove('visible');
    }, duration);
  }

  function scheduleBlink() {
    clearTimeout(blinkTimer);
    const delay = 3000 + Math.random() * 3000;
    blinkTimer = setTimeout(() => {
      if (!document.hidden) {
        eyes.forEach((eye) => eye.classList.add('blinking'));
        setTimeout(() => {
          eyes.forEach((eye) => eye.classList.remove('blinking'));
        }, 150);
      }
      scheduleBlink();
    }, delay);
  }

  function setState(nextState, detail) {
    currentState = ['idle', 'thinking', 'happy', 'alert'].includes(nextState) ? nextState : 'idle';
    robot.dataset.state = currentState;
    clearTimeout(stateResetTimer);

    if (currentState === 'happy') {
      stateResetTimer = setTimeout(() => setState('idle'), 2200);
    } else if (currentState === 'alert') {
      showBubble(detail || '!', 3200);
      stateResetTimer = setTimeout(() => setState('idle'), 3200);
    }
  }

  function tick() {
    const r = robot.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const cx = r.left + r.width / 2 - x;
      const cy = r.top + r.height / 2 - y;
      const dx = mx - cx;
      const dy = my - cy;

      if (!reduceMotion.matches) {
        x += (clamp(dx * 0.06, -60, 60) - x) * 0.08;
        y += (clamp(dy * 0.06, -40, 40) - y) * 0.08;
        rot += (clamp(dx * 0.02, -12, 12) - rot) * 0.08;
        robot.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(2)}deg)`;
      } else {
        robot.style.transform = '';
      }

      if (currentState === 'thinking' && !reduceMotion.matches) {
        const scanOffset = Math.sin(performance.now() / 180) * 3.5;
        eyes.forEach((eye) => {
          const pupil = eye.querySelector('.pupil');
          if (pupil) pupil.setAttribute('transform', `translate(${scanOffset.toFixed(2)} 0)`);
        });
      } else {
        eyes.forEach((eye) => {
          const er = eye.getBoundingClientRect();
          const ex = er.left + er.width / 2;
          const ey = er.top + er.height / 2;
          const a = Math.atan2(my - ey, mx - ex);
          const d = Math.min(4, Math.hypot(mx - ex, my - ey) / 30);
          const pupil = eye.querySelector('.pupil');
          if (pupil) {
            pupil.setAttribute('transform', `translate(${(Math.cos(a) * d).toFixed(2)} ${(Math.sin(a) * d).toFixed(2)})`);
          }
        });
      }
    }

    raf = requestAnimationFrame(tick);
  }

  robot.addEventListener('click', () => {
    const line = CRINGE_QUIPS[Math.floor(Math.random() * CRINGE_QUIPS.length)];
    showBubble(line, 4200);
    if (currentState === 'idle') setState('happy');
  });

  robot.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      robot.click();
    }
  });

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) {
      tick();
      scheduleBlink();
    }
  });

  scheduleBlink();
  tick();

  window.PromptXRobot = {
    setState,
    say: showBubble
  };
})();
