// Emberline Cup: all tuning constants in one place.
// Canvas is 1280x800. The pitch sits inside the stands.
export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// Pitch rectangle (top-down view).
export const PITCH = { x: 90, y: 110, w: 1100, h: 620 };
export const GOAL_MOUTH = 150; // goal height in px, centred on the pitch middle
export const GOAL_DEPTH = 28; // net depth outside the pitch line
export const BALL_R = 9;
export const PLAYER_R = 15;

// Clock: a full 90-minute match lasts about 6 real minutes.
export const GAME_MIN_PER_SEC = 90 / 360;
export const HALF_MIN = 45;
export const FULL_MIN = 90;

// Movement (px per second).
export const WALK_SPEED = 150;
export const SPRINT_SPEED = 235;
export const SPRINT_DRAIN = 26; // stamina per second while sprinting
export const PRESS_DRAIN = 10; // stamina per second while pressing the carrier
export const REST_REGEN = 7; // stamina per second while walking / holding the ball
export const TIRED_BELOW = 30; // stamina under this: slower and sloppier
export const TIRED_SPEED = 0.78;
export const TIRED_PASS_ERR = 26;

// Ball physics.
export const BALL_FRICTION = 1.05; // exponential damping per second
export const BALL_FRICTION_RAIN = 0.62; // rain: the ball slides further
export const PASS_SPEED = 430;
export const PASS_MAX_ERR = 14; // px of aim error on a fresh pass
export const SHOT_SPEED = 560;
export const SHOT_ERR = 55; // px of aim error on a shot: plenty go wide
export const SHOT_MAX_RANGE = 300; // AI only shoots inside this range
export const DRIBBLE_SPEED = 0.92; // carrier runs at 92% of walk speed

// Keeper and defence.
export const KEEPER_SPEED = 300;
export const KEEPER_SAVE_REACH = 32; // px from the ball: a keeper catch on a shot
export const KEEPER_DIVE_SPEED = 460;
export const TACKLE_RADIUS = 20;
export const TACKLE_RATE = 0.35; // steals per second of contact: pressing wins the ball, slowly
export const FOUL_RATE = 0.08; // share of tackles that are late: a free kick
export const INTERCEPT_RADIUS = 16;

// Crowd meter and Surge.
export const CROWD_PER_PASS = 9; // meter points per completed pass
export const CROWD_PER_SHOT = 6;
export const CROWD_MAX = 100;
export const SURGE_SECONDS = 10;
export const SURGE_SPEED = 1.16;
export const SURGE_PASS_ERR = 0.45;

// AI cadence.
export const AI_DECIDE_EVERY = 0.25; // seconds between AI decisions
export const AI_SHOT_COOLDOWN = 10.0; // seconds between AI shots per team
export const AI_PASS_COOLDOWN = 0.9;

// Weather ids.
export const WEATHERS = ['clear', 'rain', 'wind', 'night', 'snow', 'fog'];
export const WEATHER_LABEL = {
  clear: 'Sunny',
  rain: 'Rain',
  wind: 'Windy',
  night: 'Night',
  snow: 'Light snow',
  fog: 'Thin fog',
};

// Match flow timings (seconds, real time).
export const GOAL_CELEBRATE = 3.0;
export const HALFTIME_SECONDS = 9999; // halftime waits for the player (see tactics)
export const FULLTIME_HOLD = 4.0;
