/* Ilustrações em SVG: suspeitos, parede de identificação, grade. */
{
  const TONES = ['#e2b26f', '#5fa8a0', '#f0dfbd', '#c96f8e', '#8fb0d6', '#d98a4e', '#a7a45c', '#b39ad0', '#e39a93', '#79a77b'];
  const INK = '#1d0711';
  // Chapéus e cabelos, desenhados sobre a cabeça (centro x=50, topo y=18)
  const HATS = [
    `<path d="M27 26C30 9 70 9 73 26L78 29Q50 36 22 29Z"/><path d="M33 23C34 4 44 8 50 8S66 4 67 23Z"/>`,
    `<circle cx="50" cy="8" r="9"/><path d="M27 38C24 12 76 12 73 38 66 24 34 24 27 38Z"/>`,
    `<path d="M28 30C28 8 72 8 72 30L90 33Q88 37 72 35H28Z"/>`,
    `<path d="M27 36 25 14 36 20 42 6 51 17 61 5 65 19 76 13 73 36C64 25 36 25 27 36Z"/>`,
    `<path d="M24 62C16 6 84 6 76 62L69 62C71 34 62 27 50 27S29 34 31 62Z"/>`,
    `<path d="M29 27C30 6 70 6 71 27Z"/><rect x="26" y="23" width="48" height="8" rx="4"/>`,
    `<path d="M33 22V-3H67V22Z"/><rect x="21" y="19" width="58" height="7" rx="3.5"/>`
  ];
  let uid = 0;
  function suspect(i, o = {}) {
    const t = TONES[i % TONES.length], k = 'c' + (++uid), lx = o.look || 0;
    return `<svg class="sus ${o.cls || ''}" viewBox="0 -8 100 128" aria-hidden="true"><clipPath id="${k}"><path d="M8 460V122C8 88 24 80 41 77V68H59V77C76 80 92 88 92 122V460Z"/><rect x="28" y="16" width="44" height="58" rx="21"/></clipPath>
<g clip-path="url(#${k})"><path fill="${t}" d="M0-10H100V460H0Z"/><path fill="${INK}" opacity=".24" d="M58-10C68 30 62 60 56 78 72 90 72 110 70 130V460H100V-10Z"/><path fill="${INK}" opacity=".3" d="M36 68Q50 84 64 68V79Q50 90 36 79Z"/></g>
<g fill="${INK}">${HATS[i % HATS.length]}</g>
${o.mask ? `<path fill="${INK}" d="M25 37Q50 31 75 37L73 52Q62 57 50 49 38 57 27 52Z"/>` : ''}
<g class="eyes"><ellipse cx="41" cy="44" rx="6.4" ry="${o.mask ? 4.6 : 7}" fill="#fff8e8"/><ellipse cx="59" cy="44" rx="6.4" ry="${o.mask ? 4.6 : 7}" fill="#fff8e8"/><circle cx="${41 + lx}" cy="45" r="3" fill="${INK}"/><circle cx="${59 + lx}" cy="45" r="3" fill="${INK}"/></g></svg>`;
  }
  // Fila de identificação: réguas de altura e suspeitos olhando para o do meio
  function lineup() {
    const f = [[3, 88, 3], [0, 112, 3], [6, 100, 0], [4, 118, -3], [1, 92, -3]];
    return `<div class="lineup" aria-hidden="true"><div class="rules">${['1,90', '1,80', '1,70', '1,60', '1,50'].map(h => `<i><b>${h}</b><b>${h}</b></i>`).join('')}</div>
<div class="folks">${f.map(([i, h, look], n) => `<div style="--h:${h}%;--d:${n * 90}ms">${suspect(i, { look, mask: n === 2 })}</div>`).join('')}</div></div>`;
  }
  const bars = `<div class="bars" aria-hidden="true">${'<i></i>'.repeat(6)}</div>`;
  window.Art = { suspect, lineup, bars };
}
