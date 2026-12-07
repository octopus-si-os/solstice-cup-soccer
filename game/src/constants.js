export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const PITCH = {
  left: 96,
  right: 1184,
  top: 120,
  bottom: 608,
  width: 1088,
  height: 488,
  centerX: 640,
  centerY: 364,
  centerCircleRadius: 68,
  penaltyWidth: 156,
  penaltyHeight: 280,
  goalAreaWidth: 56,
  goalAreaHeight: 148,
  penaltySpotOffset: 112,
  cornerRadius: 18,
  stripes: 12,
};

export const GOAL = {
  mouthHalfHeight: 74,
  topY: PITCH.centerY - 74,
  bottomY: PITCH.centerY + 74,
  depth: 54,
  crossbarZ: 44,
  postRadius: 4.5,
  netCols: 6,
  netRows: 10,
};

export const MATCH_RULES = {
  realDurationSeconds: 120,
  displayTotalMinutes: 90,
  kickoffFreezeSeconds: 0.45,
  goalCelebrationSeconds: 2.75,
  setPieceHoldSeconds: 0.35,
  fixedDt: 1 / 60,
};

export const PHYSICS = {
  ballRadius: 9.2,
  gravity: 690,
  groundDrag: 1.48,
  airDrag: 0.24,
  turfBounce: 0.54,
  netDamping: 0.24,
  postRestitution: 0.72,
  playerRadius: 15.5,
  baseSpeed: 196,
  sprintMultiplier: 1.38,
  dribbleSpeedFactor: 0.91,
  lowStaminaFloor: 0.72,
  playerAccel: 1350,
  playerFriction: 9.2,
  staminaDrainPerSec: 27,
  pressStaminaDrain: 19,
  staminaRecoverJog: 15,
  staminaRecoverIdle: 24,
  tackleSpeed: 315,
  tackleDuration: 0.22,
  tackleCooldown: 0.85,
  controlDistance: 23,
  controlMaxZ: 28,
  dribbleOffset: 17.5,
  shotChargeSeconds: 0.68,
  pressDuration: 3.4,
  pressCooldown: 4.8,
  maxTrailPoints: 26,
};

export const TEAMS = {
  solaris: {
    id: 'solaris',
    name: 'SOLARIS CF',
    shortName: 'SOL',
    attackDir: 1,
    primary: '#e03524',
    secondary: '#f6c542',
    shorts: '#1c2536',
    socks: '#e03524',
    accent: '#ffd86b',
    gkPrimary: '#1fb965',
    gkSecondary: '#11442c',
    pattern: 'stripes',
    roster: [
      { number: 1, name: 'Valen', role: 'GK', hair: '#2c1e16', skin: '#e8ba96' },
      { number: 4, name: 'Mateo', role: 'LCB', hair: '#1d1917', skin: '#d9a47e' },
      { number: 5, name: 'Diego', role: 'RCB', hair: '#3b2517', skin: '#c48c66' },
      { number: 8, name: 'Lucia', role: 'LM', hair: '#2a1a12', skin: '#edbca0' },
      { number: 10, name: 'Rafael', role: 'RM', hair: '#1a1a1d', skin: '#d19872' },
      { number: 9, name: 'Clara', role: 'ST', hair: '#4a2b14', skin: '#e6b48f' },
    ],
  },
  marina: {
    id: 'marina',
    name: 'MARINA ATHLETIC',
    shortName: 'MAR',
    attackDir: -1,
    primary: '#1954b8',
    secondary: '#f4f1e6',
    shorts: '#f4f1e6',
    socks: '#1954b8',
    accent: '#63c5ff',
    gkPrimary: '#d97706',
    gkSecondary: '#3b1d5e',
    pattern: 'sash',
    roster: [
      { number: 1, name: 'Bruno', role: 'GK', hair: '#26201c', skin: '#e4b28f' },
      { number: 3, name: 'Elena', role: 'LCB', hair: '#2e1d12', skin: '#f0c4a4' },
      { number: 6, name: 'Tomas', role: 'RCB', hair: '#19191c', skin: '#b97e58' },
      { number: 7, name: 'Sofia', role: 'LM', hair: '#3e2618', skin: '#e7b997' },
      { number: 11, name: 'Marco', role: 'RM', hair: '#1f1a18', skin: '#d59d76' },
      { number: 9, name: 'Hugo', role: 'ST', hair: '#2b2016', skin: '#c98e68' },
    ],
  },
};

// Normalized formation anchors for an attackDir = +1 team (0..1 across pitch width/height)
export const FORMATION_ANCHORS = {
  GK: { x: 0.045, y: 0.5 },
  LCB: { x: 0.25, y: 0.32 },
  RCB: { x: 0.25, y: 0.68 },
  LM: { x: 0.50, y: 0.22 },
  RM: { x: 0.50, y: 0.78 },
  ST: { x: 0.70, y: 0.50 },
};

export const KICKOFF_ANCHORS = {
  GK: { x: 0.042, y: 0.50 },
  LCB: { x: 0.24, y: 0.34 },
  RCB: { x: 0.24, y: 0.66 },
  LM: { x: 0.41, y: 0.24 },
  RM: { x: 0.41, y: 0.76 },
  ST: { x: 0.475, y: 0.50 },
};

export const PERIMETER_BOARDS = [
  { text: 'SOLSTICE CUP', bg: '#16283d', fg: '#f6c542', accent: '#e03524' },
  { text: 'COSTA VERDE', bg: '#164d3b', fg: '#f4f1e6', accent: '#53d19a' },
  { text: 'SOLARIS CF', bg: '#b92418', fg: '#ffd86b', accent: '#f4f1e6' },
  { text: 'ESTADIO DEL SOL', bg: '#273043', fg: '#f8e6b8', accent: '#f59e0b' },
  { text: 'MARINA ATHLETIC', bg: '#144292', fg: '#f4f1e6', accent: '#63c5ff' },
  { text: 'SOLSTICE CUP', bg: '#16283d', fg: '#f6c542', accent: '#63c5ff' },
];

export const UI_BUTTONS = {
  kickoff: { x: 510, y: 472, w: 260, h: 58 },
  playAgain: { x: 510, y: 558, w: 260, h: 54 },
  mute: { x: 1184, y: 14, w: 80, h: 32 },
};
