import type {
  DriveInput,
  MissionState,
  MissionType,
  PoliceArchetype,
  RunStats,
  VehicleState,
  WantedState,
} from './types';

export const MAX_WANTED_STARS = 5;
export const HEAT_PER_STAR = 100;
export const MAX_CONCURRENT_POLICE_RAMMERS = 3;

export function createInitialWantedState(): WantedState {
  return {
    heat: 0,
    stars: 0,
    peakStars: 0,
    cooldownTimer: 0,
    paySprayCooldown: 0,
  };
}

export function starsFromHeat(heat: number): number {
  if (heat <= 0) return 0;
  return Math.min(MAX_WANTED_STARS, Math.ceil(heat / HEAT_PER_STAR));
}

export function addWantedHeat(wanted: WantedState, amount: number): boolean {
  const prevStars = wanted.stars;
  wanted.heat = Math.min(MAX_WANTED_STARS * HEAT_PER_STAR, wanted.heat + amount);
  wanted.stars = starsFromHeat(wanted.heat);
  wanted.peakStars = Math.max(wanted.peakStars, wanted.stars);
  wanted.cooldownTimer = 9.5;
  return wanted.stars > prevStars;
}

export function updateWantedHeat(
  wanted: WantedState,
  dt: number,
  policeInSight: boolean,
): { evading: boolean; cleared: boolean } {
  const clampedDt = Math.min(dt, 0.05);
  if (wanted.paySprayCooldown > 0) {
    wanted.paySprayCooldown = Math.max(0, wanted.paySprayCooldown - clampedDt);
  }
  if (wanted.stars === 0) {
    return { evading: false, cleared: false };
  }

  if (policeInSight) {
    wanted.cooldownTimer = 9.5;
    return { evading: false, cleared: false };
  }

  wanted.cooldownTimer = Math.max(0, wanted.cooldownTimer - clampedDt);
  if (wanted.cooldownTimer <= 0) {
    const prevStars = wanted.stars;
    wanted.heat = Math.max(0, wanted.heat - 38 * clampedDt);
    wanted.stars = starsFromHeat(wanted.heat);
    return { evading: true, cleared: prevStars > 0 && wanted.stars === 0 };
  }

  return { evading: true, cleared: false };
}

export function clearHeatAtPaySpray(wanted: WantedState): boolean {
  if (wanted.paySprayCooldown > 0) return false;
  wanted.heat = 0;
  wanted.stars = 0;
  wanted.cooldownTimer = 0;
  wanted.paySprayCooldown = 8;
  return true;
}

/**
 * Computes desired police unit count & archetype mix for the current Wanted star rating.
 * Implements a smooth multi-knob difficulty ramp across stars 1..5.
 */
export function getDesiredPoliceComposition(stars: number): PoliceArchetype[] {
  if (stars <= 0) return [];
  if (stars === 1) return ['patrol'];
  if (stars === 2) return ['patrol', 'interceptor'];
  if (stars === 3) return ['patrol', 'interceptor', 'enforcer'];
  if (stars === 4) return ['patrol', 'interceptor', 'interceptor', 'enforcer'];
  return ['patrol', 'interceptor', 'interceptor', 'enforcer', 'enforcer'];
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Three genuinely distinct police AI driving & decision policies:
 * 1. `patrol` (Chaser): Direct pursuit with rear-quarter PIT angle offset.
 * 2. `interceptor` (Flanker): Predicts player velocity 1.35s ahead and approaches from a lateral flank to box in.
 * 3. `enforcer` (Heavy Roadblock / Rammer): Cuts ahead along player travel vector, pauses to flash a 0.65s windup
 *    telegraph, and commits to a heavy ram only when granted a token from the Attack Token Pool.
 */
export function computePoliceDriveInput(
  cop: VehicleState,
  targetX: number,
  targetZ: number,
  targetVx: number,
  targetVz: number,
  dt: number,
  hasAttackToken: boolean,
): { input: DriveInput; telegraphing: boolean; wantsAttackToken: boolean } {
  const archetype: PoliceArchetype = cop.policeArchetype ?? 'patrol';
  const clampedDt = Math.min(dt, 0.05);

  const dx = targetX - cop.x;
  const dz = targetZ - cop.z;
  const dist = Math.hypot(dx, dz);
  const targetSpeed = Math.hypot(targetVx, targetVz);

  let aimX = targetX;
  let aimZ = targetZ;
  let desiredThrottle = 1;
  let useNitro = false;
  let telegraphing = false;
  let wantsAttackToken = false;

  if (archetype === 'patrol') {
    // Rear-quarter PIT chaser: aims slightly behind/beside moving target, surges when close
    const offsetSide = cop.id.charCodeAt(cop.id.length - 1) % 2 === 0 ? 1 : -1;
    if (dist < 22 && dist > 6 && hasAttackToken) {
      wantsAttackToken = true;
      aimX = targetX + (targetSpeed > 2 ? (-targetVz / targetSpeed) * 2.2 * offsetSide : 0);
      aimZ = targetZ + (targetSpeed > 2 ? (targetVx / targetSpeed) * 2.2 * offsetSide : 0);
      if (cop.telegraphTimer > 0) {
        cop.telegraphTimer = Math.max(0, cop.telegraphTimer - clampedDt);
        telegraphing = true;
        desiredThrottle = 0.72;
      } else {
        desiredThrottle = 1;
      }
    } else if (dist <= 6 && !hasAttackToken) {
      // Hold spacing when token pool is full so waves stay fair
      desiredThrottle = 0.35;
    } else if (dist < 28 && cop.attackCooldown <= 0) {
      cop.telegraphTimer = 0.4;
      cop.attackCooldown = 4.5;
    }
  } else if (archetype === 'interceptor') {
    // High-speed Flanker: leads target velocity and sweeps from lateral side to box player in
    const leadT = Math.min(1.5, dist / 28);
    const sideSign = cop.id.charCodeAt(cop.id.length - 1) % 2 === 0 ? 1 : -1;
    const flankOffset = dist > 14 ? 9.5 * sideSign : 2.5 * sideSign;
    const dirX = targetSpeed > 1 ? targetVx / targetSpeed : Math.sin(cop.heading);
    const dirZ = targetSpeed > 1 ? targetVz / targetSpeed : Math.cos(cop.heading);
    const perpX = -dirZ;
    const perpZ = dirX;

    aimX = targetX + targetVx * leadT + perpX * flankOffset;
    aimZ = targetZ + targetVz * leadT + perpZ * flankOffset;
    useNitro = dist > 20 && dist < 65;
    wantsAttackToken = dist < 16;
    if (!hasAttackToken && dist < 11) {
      desiredThrottle = 0.45;
    }
  } else {
    // Enforcer (Heavy Roadblock / Telegraphed Rammer)
    const dirX = targetSpeed > 1 ? targetVx / targetSpeed : 0;
    const dirZ = targetSpeed > 1 ? targetVz / targetSpeed : 1;
    const aheadX = targetX + dirX * 18;
    const aheadZ = targetZ + dirZ * 18;
    const distToAhead = Math.hypot(aheadX - cop.x, aheadZ - cop.z);

    if (dist < 24) {
      wantsAttackToken = true;
      if (hasAttackToken) {
        if (cop.attackCooldown <= 0 && cop.telegraphTimer <= 0) {
          cop.telegraphTimer = 0.65; // Clear 0.65s visible & audible ram windup telegraph
          cop.attackCooldown = 5.5;
        }
        if (cop.telegraphTimer > 0) {
          cop.telegraphTimer = Math.max(0, cop.telegraphTimer - clampedDt);
          telegraphing = true;
          aimX = targetX;
          aimZ = targetZ;
          desiredThrottle = 0.25; // Crouches/brakes briefly during windup telegraph
        } else {
          // Charge!
          aimX = targetX + targetVx * 0.35;
          aimZ = targetZ + targetVz * 0.35;
          desiredThrottle = 1.0;
          useNitro = true;
        }
      } else {
        // Hold roadblock intercept position ahead without piling on simultaneously
        aimX = aheadX;
        aimZ = aheadZ;
        desiredThrottle = distToAhead > 6 ? 0.8 : 0.15;
      }
    } else {
      aimX = aheadX;
      aimZ = aheadZ;
      desiredThrottle = 0.95;
    }
  }

  if (cop.attackCooldown > 0) {
    cop.attackCooldown = Math.max(0, cop.attackCooldown - clampedDt);
  }

  const desiredHeading = Math.atan2(aimX - cop.x, aimZ - cop.z);
  const angleErr = normalizeAngle(desiredHeading - cop.heading);
  const steer = Math.max(-1, Math.min(1, angleErr * 1.9));
  const handbrake = Math.abs(angleErr) > 1.35 && cop.speed > 12;

  // If heading directly opposite and nearly stopped, briefly reverse to unstick
  if (Math.abs(angleErr) > 2.35 && cop.speed < 2.2) {
    desiredThrottle = -0.8;
  }

  return {
    input: {
      throttle: desiredThrottle,
      steer,
      handbrake,
      nitro: useNitro,
    },
    telegraphing,
    wantsAttackToken,
  };
}

export function createMission(type: MissionType, cycle = 0): MissionState {
  if (type === 'checkpoint_blitz') {
    const routes = [
      [
        { x: 58, z: -20, collected: false },
        { x: 58, z: -58, collected: false },
        { x: 0, z: -58, collected: false },
        { x: 0, z: 0, collected: false },
        { x: 58, z: 24, collected: false },
      ],
      [
        { x: 58, z: 58, collected: false },
        { x: 0, z: 58, collected: false },
        { x: -58, z: 58, collected: false },
        { x: -58, z: 0, collected: false },
        { x: 0, z: 0, collected: false },
      ],
    ];
    return {
      active: true,
      type,
      title: 'Ocean Drive Blitz',
      subtitle: 'Hit all 5 street checkpoints before time runs out',
      checkpoints: routes[cycle % routes.length].map((c) => ({ ...c })),
      currentIndex: 0,
      timeRemaining: 55,
      reward: 3500 + cycle * 500,
    };
  }

  if (type === 'contraband_drop') {
    return {
      active: true,
      type,
      title: 'Contraband Sweep',
      subtitle: 'Grab 3 high-value drops — expect Vice PD heat',
      checkpoints: [
        { x: -29, z: -29, collected: false },
        { x: 29, z: -29, collected: false },
        { x: 46, z: 58, collected: false },
      ],
      currentIndex: 0,
      timeRemaining: 65,
      reward: 5000 + cycle * 750,
    };
  }

  return {
    active: true,
    type: 'stunt_run',
    title: 'Coastal Stunt Run',
    subtitle: 'Hit the Ocean Breeze or Marina Bay ramp at full speed',
    checkpoints: [
      { x: 58, z: -24, collected: false },
      { x: 26, z: 58, collected: false },
    ],
    currentIndex: 0,
    timeRemaining: 50,
    reward: 4000 + cycle * 500,
  };
}

export function stepMissionProgress(
  mission: MissionState,
  playerX: number,
  playerZ: number,
  dt: number,
  landedStunt = false,
): {
  checkpointHit: boolean;
  completed: boolean;
  failed: boolean;
  reward: number;
} {
  if (!mission.active) {
    return { checkpointHit: false, completed: false, failed: false, reward: 0 };
  }

  mission.timeRemaining = Math.max(0, mission.timeRemaining - Math.min(dt, 0.05));
  if (mission.timeRemaining <= 0) {
    mission.active = false;
    return { checkpointHit: false, completed: false, failed: true, reward: 0 };
  }

  if (mission.type === 'stunt_run') {
    if (landedStunt) {
      mission.checkpoints.forEach((c) => {
        c.collected = true;
      });
      mission.active = false;
      return {
        checkpointHit: true,
        completed: true,
        failed: false,
        reward: mission.reward,
      };
    }
    return { checkpointHit: false, completed: false, failed: false, reward: 0 };
  }

  const target = mission.checkpoints[mission.currentIndex];
  if (!target) {
    mission.active = false;
    return { checkpointHit: false, completed: true, failed: false, reward: mission.reward };
  }

  const dist = Math.hypot(playerX - target.x, playerZ - target.z);
  const captureRadius = mission.type === 'checkpoint_blitz' ? 8.5 : 6.0;

  if (dist <= captureRadius) {
    target.collected = true;
    mission.currentIndex += 1;
    if (mission.currentIndex >= mission.checkpoints.length) {
      mission.active = false;
      return {
        checkpointHit: true,
        completed: true,
        failed: false,
        reward: mission.reward,
      };
    }
    return { checkpointHit: true, completed: false, failed: false, reward: 0 };
  }

  return { checkpointHit: false, completed: false, failed: false, reward: 0 };
}

export function buildRunStats(
  cash: number,
  bestCash: number,
  missionsCompleted: number,
  stuntsLanded: number,
  peakStars: number,
  reason: RunStats['reason'],
  elapsedSeconds: number,
): RunStats {
  const finalBest = Math.max(cash, bestCash);
  return {
    cash: Math.round(cash),
    bestCash: Math.round(finalBest),
    missionsCompleted,
    stuntsLanded,
    peakStars,
    reason,
    elapsedSeconds: Math.round(elapsedSeconds),
  };
}
