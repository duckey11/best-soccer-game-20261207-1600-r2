// The 8 fictional Emberline clubs: kits, colours and traits.
// No real club names, no real players: every name here is invented.
import { PITCH } from './config.js';

export const CLUBS = [
  {
    id: 'ember', name: 'Ember FC', short: 'EMB',
    shirt: '#e8491d', shorts: '#7a1d05', socks: '#ffb347',
    trim: '#ffd166', trait: 'high-press', traitLabel: 'High Press',
    blurb: 'The hosts. Red-orange fire, they hunt the ball in packs.',
  },
  {
    id: 'tide', name: 'Tide Rovers', short: 'TID',
    shirt: '#0e7c7b', shorts: '#f2f7f5', socks: '#0e7c7b',
    trim: '#ffffff', trait: 'patient', traitLabel: 'Patient Build',
    blurb: 'Teal and white. They keep the ball and wait for the gap.',
  },
  {
    id: 'comets', name: 'Ashford Comets', short: 'ASH',
    shirt: '#6c3fb5', shorts: '#2b1a4d', socks: '#f2c14e',
    trim: '#f2c14e', trait: 'long-shots', traitLabel: 'Long Shots',
    blurb: 'Purple and gold. Their midfield shoots from anywhere.',
  },
  {
    id: 'bramble', name: 'Bramble Town', short: 'BRA',
    shirt: '#2e7d32', shorts: '#f5f0dc', socks: '#2e7d32',
    trim: '#f5f0dc', trait: 'counter', traitLabel: 'Fast Counter',
    blurb: 'Green and cream. They sit deep, then sprint the other way.',
  },
  {
    id: 'copper', name: 'Copper Vale', short: 'COP',
    shirt: '#b56a32', shorts: '#3a2415', socks: '#e8b07d',
    trim: '#e8b07d', trait: 'aerial', traitLabel: 'Aerial Threat',
    blurb: 'Copper and brown. Strong in the air, hard to push off the ball.',
  },
  {
    id: 'frostmere', name: 'Frostmere', short: 'FRO',
    shirt: '#7ec8e3', shorts: '#123a5c', socks: '#ffffff',
    trim: '#ffffff', trait: 'patient', traitLabel: 'Patient Build',
    blurb: 'Ice blue and white. Cold, calm, and hard to break down.',
  },
  {
    id: 'quay', name: 'Golden Quay', short: 'QUA',
    shirt: '#d9a404', shorts: '#12284b', socks: '#d9a404',
    trim: '#12284b', trait: 'long-shots', traitLabel: 'Long Shots',
    blurb: 'Gold and navy. Harbour swagger, shots from the dockside.',
  },
  {
    id: 'storm', name: 'Storm Hollow', short: 'STO',
    shirt: '#4a4e69', shorts: '#1c1e2e', socks: '#9a8c98',
    trim: '#c9ada7', trait: 'high-press', traitLabel: 'High Press',
    blurb: 'Slate and violet. They press like a storm rolling in.',
  },
];

// Formations: 11 spots as [x, y] fractions from the team's own goal (0)
// to the opponent's goal (1), and across the pitch (0 top, 1 bottom).
// Index 0 is always the keeper.
export const FORMATIONS = {
  '4-4-2': {
    label: '4-4-2 Balanced', blurb: 'Solid everywhere, no weakness.',
    spots: [
      [0.04, 0.50],
      [0.17, 0.14], [0.17, 0.38], [0.17, 0.62], [0.17, 0.86],
      [0.42, 0.13], [0.42, 0.37], [0.42, 0.63], [0.42, 0.87],
      [0.67, 0.34], [0.67, 0.66],
    ],
  },
  '3-5-2': {
    label: '3-5-2 Attacking', blurb: 'Five in midfield, constant pressure.',
    spots: [
      [0.04, 0.50],
      [0.17, 0.24], [0.17, 0.50], [0.17, 0.76],
      [0.38, 0.09], [0.38, 0.31], [0.43, 0.50], [0.38, 0.69], [0.38, 0.91],
      [0.68, 0.34], [0.68, 0.66],
    ],
  },
  '5-3-2': {
    label: '5-3-2 Defensive', blurb: 'A wall of five, hard to score on.',
    spots: [
      [0.04, 0.50],
      [0.15, 0.07], [0.15, 0.29], [0.15, 0.50], [0.15, 0.71], [0.15, 0.93],
      [0.42, 0.24], [0.42, 0.50], [0.42, 0.76],
      [0.67, 0.34], [0.67, 0.66],
    ],
  },
  '4-3-3': {
    label: '4-3-3 Wide', blurb: 'Three up front, stretch them wide.',
    spots: [
      [0.04, 0.50],
      [0.17, 0.14], [0.17, 0.38], [0.17, 0.62], [0.17, 0.86],
      [0.45, 0.24], [0.45, 0.50], [0.45, 0.76],
      [0.68, 0.14], [0.72, 0.50], [0.68, 0.86],
    ],
  },
};

export const FORMATION_IDS = Object.keys(FORMATIONS);

export function roleOf(index) {
  if (index === 0) return 'GK';
  if (index <= 5) return 'DF';
  if (index <= 8) return 'MF';
  return 'FW';
}

// Invented squad names, drawn seeded so every club keeps its players.
const FIRST = ['Arlo', 'Bram', 'Cato', 'Dara', 'Emil', 'Finn', 'Gus', 'Hugo', 'Ivo', 'Joss', 'Kip', 'Lena', 'Milo', 'Nils', 'Otto', 'Pip', 'Ravi', 'Sana', 'Theo', 'Uma', 'Vik', 'Wren', 'Yara', 'Zed'];
const LAST = ['Ashby', 'Bramble', 'Corvin', 'Dusk', 'Emberly', 'Falk', 'Grove', 'Hale', 'Ivers', 'Juno', 'Kestrel', 'Locke', 'Marsh', 'Noble', 'Okafor', 'Pike', 'Quill', 'Rowan', 'Slater', 'Thorne', 'Vale', 'Wick', 'Yarrow', 'Zephyr'];

export function squadNames(rng, clubId) {
  const names = [];
  const used = new Set();
  let seed = 0;
  for (const ch of clubId) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const local = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  while (names.length < 11) {
    const n = FIRST[Math.floor(local() * FIRST.length)] + ' ' + LAST[Math.floor(local() * LAST.length)];
    if (used.has(n)) continue;
    used.add(n);
    names.push(n);
  }
  return names;
}

// Build a team's 11 players at their formation spots.
// `attackRight` true: the team attacks the right-hand goal.
export function buildTeam(club, formationId, attackRight, rng) {
  const spots = FORMATIONS[formationId].spots;
  const names = squadNames(rng, club.id);
  const players = spots.map((s, i) => {
    const fx = attackRight ? s[0] : 1 - s[0];
    return {
      team: null, // filled in by the match
      index: i,
      num: i === 0 ? 1 : i + 1,
      name: names[i],
      role: roleOf(i),
      homeX: PITCH.x + fx * PITCH.w,
      homeY: PITCH.y + s[1] * PITCH.h,
      x: PITCH.x + fx * PITCH.w,
      y: PITCH.y + s[1] * PITCH.h,
      vx: 0, vy: 0,
      face: attackRight ? 0 : Math.PI, // facing angle
      stamina: 100,
      sprinting: false,
      pressing: false,
      speedMul: 1,
      hasBall: false,
      runTarget: null, // off-ball run destination
      diveT: 0, // keeper dive timer
    };
  });
  return players;
}
