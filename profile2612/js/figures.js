import { LANDMASK } from './landmask.js';

// All essential place names are in the adjacent HTML, including unpinned ones.
const land = atob(LANDMASK.data);

export function drawMap(canvas, locations) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = LANDMASK;
  ctx.fillStyle = '#bdcbd3';
  ctx.beginPath();
  for (let i = 0; i < width * height; i += 2) {
    if (Math.floor(i / width) % 2) continue;
    if (!(land.charCodeAt(i >> 3) & (1 << (i % 8)))) continue;
    const x = (i % width + 1) * 3, y = (Math.floor(i / width) + 1) * 3;
    ctx.moveTo(x + 2, y);
    ctx.arc(x, y, 2, 0, Math.PI * 2);
  }
  ctx.fill();

  // A diamond remains visible behind the work dot at a shared location.
  for (const group of ['customers', 'work']) {
    for (const { lat, lon } of locations[group]) {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      ctx.save();
      ctx.translate((180 + lon) * 3, (90 - lat) * 3);
      if (group === 'work') {
        ctx.fillStyle = '#134ead';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#cb7513';
        ctx.fillRect(-14, -14, 28, 28);
      }
      ctx.restore();
    }
  }
}

export function wireComparison(figure, modes) {
  const slider = figure.querySelector('input');
  const picture = figure.querySelector('.frame');
  const grip = figure.querySelector('.grip');
  const buttons = figure.querySelectorAll('button');
  const description = figure.querySelector('.explanation');

  function select(mode) {
    figure.dataset.mode = mode;
    buttons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.value === mode));
    });
    slider.disabled = mode === 'clean';
    description.textContent = modes[mode].explanation;
  }

  function update() {
    picture.style.setProperty('--split', slider.value + '%');
    figure.querySelector('output').textContent = slider.value + '%';
    slider.setAttribute('aria-valuetext', slider.value + '% from the top');
  }

  function move(event) {
    const bounds = picture.getBoundingClientRect();
    slider.value = (event.clientY - bounds.top) / bounds.height * 100;
    update();
  }

  grip.addEventListener('pointerdown', event => {
    grip.setPointerCapture(event.pointerId);
    move(event);
  });
  grip.addEventListener('pointermove', event => {
    if (grip.hasPointerCapture(event.pointerId)) move(event);
  });
  slider.addEventListener('input', update);
  buttons.forEach(button => {
    button.addEventListener('click', () => select(button.value));
  });
  select('tear');
  update();
}
