export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type DistrictId = 'ocean_drive' | 'downtown' | 'marina';

export type VehicleKind = 'supercar' | 'muscle' | 'sedan' | 'patrol' | 'interceptor' | 'enforcer';

export type PoliceArchetype = 'patrol' | 'interceptor' | 'enforcer';

export type MissionType = 'checkpoint_blitz' | 'contraband_drop' | 'stunt_run';

export interface Vec2 {
  x: number;
  z: number;
}

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface BuildingSpec extends AABB {
  district: DistrictId;
  style: 'art_deco' | 'skyscraper' | 'hotel' | 'pier_hut' | 'lifeguard';
  color: number;
  accentColor: number;
  hasNeonSign?: boolean;
  neonColor?: number;
}

export interface StuntRamp {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  /** Direction the ramp ascends toward (radians, 0 = +Z, PI/2 = +X) */
  heading: number;
}

export interface PaySprayZone {
  x: number;
  z: number;
  radius: number;
  heading: number;
}

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  mass: number; // kg
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brake: number;
  turnRate: number;
  grip: number;
  driftGrip: number;
  maxHealth: number;
  halfWidth: number;
  halfLength: number;
  color: number;
  accentColor: number;
}

export interface VehicleState {
  id: string;
  kind: VehicleKind;
  name: string;
  mass: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  yawRate: number;
  steerAngle: number;
  wheelSpin: number;
  speed: number;
  health: number;
  maxHealth: number;
  nitro: number;
  drifting: boolean;
  airborne: boolean;
  airTime: number;
  color: number;
  accentColor: number;
  isPolice: boolean;
  policeArchetype?: PoliceArchetype;
  /** Seconds remaining in visible windup telegraph before ramming */
  telegraphTimer: number;
  /** Cooldown between ram attacks */
  attackCooldown: number;
  hitFlashTimer: number;
  /** Traffic waypoint lane metadata */
  laneAxis?: 'x' | 'z';
  laneDir?: 1 | -1;
  laneCoord?: number;
  /** Real 4-corner spring-damper suspension & chassis dynamics */
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  heave: number;
  heaveVel: number;
  wheelOffsets: [number, number, number, number]; // FL, FR, RL, RR vertical suspension travel
}

export type DynamicPropKind = 'hydrant' | 'cone' | 'umbrella' | 'lamp' | 'crate';

export interface DynamicPropState {
  id: string;
  kind: DynamicPropKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  avx: number;
  avy: number;
  avz: number;
  radius: number;
  halfHeight: number;
  mass: number;
  restitution: number;
  knocked: boolean;
  sprayTimer: number;
  color: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  health: number;
  maxHealth: number;
  stamina: number;
  inVehicleId: string | null;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  strideDistance: number;
  squashX: number;
  squashY: number;
  hitFlashTimer: number;
}

export interface DriveInput {
  throttle: number; // -1..1
  steer: number; // -1..1 (left positive or right positive: +1 = left turn)
  handbrake: boolean;
  nitro: boolean;
}

export interface FootInput {
  forward: number; // -1..1
  right: number; // -1..1
  sprint: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
}

export interface MissionCheckpoint {
  x: number;
  z: number;
  collected: boolean;
}

export interface MissionState {
  active: boolean;
  type: MissionType;
  title: string;
  subtitle: string;
  checkpoints: MissionCheckpoint[];
  currentIndex: number;
  timeRemaining: number;
  reward: number;
}

export interface WantedState {
  heat: number; // 0..500
  stars: number; // 0..5
  peakStars: number;
  cooldownTimer: number; // seconds until stars begin fading when unseen
  paySprayCooldown: number;
}

export interface RunStats {
  cash: number;
  bestCash: number;
  missionsCompleted: number;
  stuntsLanded: number;
  peakStars: number;
  reason: 'wasted' | 'busted' | 'kingpin';
  elapsedSeconds: number;
}

export interface RadarEntity {
  x: number;
  z: number;
  kind: 'traffic' | 'police' | 'parked' | 'checkpoint' | 'mission_start' | 'pay_spray';
  heading?: number;
  archetype?: PoliceArchetype;
}

export interface HudSnapshot {
  phase: GamePhase;
  cash: number;
  bestCash: number;
  health: number;
  maxHealth: number;
  vehicleHealth: number;
  vehicleMaxHealth: number;
  nitro: number;
  stamina: number;
  inVehicle: boolean;
  vehicleName: string;
  speedMph: number;
  gear: string;
  drifting: boolean;
  district: string;
  wantedStars: number;
  wantedEvading: boolean;
  mission: MissionState | null;
  missionsCompleted: number;
  interactPrompt: string | null;
  bannerText: string | null;
  bannerSubtext: string | null;
  muted: boolean;
  cameraMode: 'chase' | 'cinematic';
  runStats: RunStats | null;
}
