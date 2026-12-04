import type {
  AABB,
  DriveInput,
  DynamicPropState,
  FootInput,
  PlayerState,
  StuntRamp,
  VehicleState,
} from './types';
import {
  getRampSurfaceAt,
  groundHeightAt,
  ISLAND_MAX_X,
  ISLAND_MAX_Z,
  ISLAND_MIN_X,
  ISLAND_MIN_Z,
  STUNT_RAMPS,
  VEHICLE_SPECS,
} from './worldData';

const GRAVITY = 24;

export interface CollisionFeedback {
  hitWall: boolean;
  impactSpeed: number;
  landedStunt: boolean;
  stuntAirTime: number;
}

export interface PropImpactEvent {
  propId: string;
  kind: DynamicPropState['kind'];
  x: number;
  y: number;
  z: number;
  impactSpeed: number;
  byPlayer: boolean;
}

/**
 * Resolves a circle (x, z, radius) against a list of static AABBs.
 * Returns adjusted coordinates and the normal of the strongest impact if any.
 */
export function resolveCircleAgainstAABBs(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[],
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  let outX = x;
  let outZ = z;
  let hit = false;
  let nx = 0;
  let nz = 0;

  for (const box of colliders) {
    const closestX = Math.max(box.minX, Math.min(outX, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(outZ, box.maxZ));
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      hit = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const cnx = dx / dist;
        const cnz = dz / dist;
        outX += cnx * push;
        outZ += cnz * push;
        nx = cnx;
        nz = cnz;
      } else {
        const penLeft = Math.abs(outX - box.minX);
        const penRight = Math.abs(box.maxX - outX);
        const penTop = Math.abs(outZ - box.minZ);
        const penBottom = Math.abs(box.maxZ - outZ);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) {
          outX = box.minX - radius;
          nx = -1;
          nz = 0;
        } else if (minPen === penRight) {
          outX = box.maxX + radius;
          nx = 1;
          nz = 0;
        } else if (minPen === penTop) {
          outZ = box.minZ - radius;
          nx = 0;
          nz = -1;
        } else {
          outZ = box.maxZ + radius;
          nx = 0;
          nz = 1;
        }
      }
    }
  }

  return { x: outX, z: outZ, hit, nx, nz };
}

/**
 * Real 3D vehicle physics with yaw inertia, lateral tire slip, 4-corner spring-damper suspension
 * (heave, pitch squat/dive, body roll, per-wheel travel), ramp launch pitch dynamics, and landing shock.
 */
export function stepVehiclePhysics(
  v: VehicleState,
  input: DriveInput,
  dt: number,
  colliders: AABB[],
  ramps: StuntRamp[] = STUNT_RAMPS,
): CollisionFeedback {
  const clampedDt = Math.min(dt, 0.05);
  const spec = VEHICLE_SPECS[v.kind];
  const fwdX = Math.sin(v.heading);
  const fwdZ = Math.cos(v.heading);
  const rightX = Math.cos(v.heading);
  const rightZ = -Math.sin(v.heading);

  const prevFwdSpeed = v.vx * fwdX + v.vz * fwdZ;
  let fwdSpeed = prevFwdSpeed;
  let latSpeed = v.vx * rightX + v.vz * rightZ;

  const usingNitro = input.nitro && v.nitro > 1 && input.throttle > 0 && !v.airborne;
  const maxSpd = usingNitro ? spec.maxSpeed * 1.32 : spec.maxSpeed;
  const accelRate = usingNitro ? spec.accel * 1.65 : spec.accel;

  if (usingNitro) {
    v.nitro = Math.max(0, v.nitro - 32 * clampedDt);
  } else {
    const recharge = v.drifting ? 18 : 9;
    v.nitro = Math.min(100, v.nitro + recharge * clampedDt);
  }

  if (!v.airborne) {
    if (input.throttle > 0.05) {
      if (fwdSpeed < -1) {
        fwdSpeed += spec.brake * clampedDt;
      } else {
        fwdSpeed += accelRate * input.throttle * clampedDt;
      }
    } else if (input.throttle < -0.05) {
      if (fwdSpeed > 1) {
        fwdSpeed -= spec.brake * clampedDt;
      } else {
        fwdSpeed += spec.accel * 0.65 * input.throttle * clampedDt;
      }
    } else {
      fwdSpeed *= Math.exp(-1.5 * clampedDt);
      if (Math.abs(fwdSpeed) < 0.08) fwdSpeed = 0;
    }

    if (input.handbrake) {
      fwdSpeed *= Math.exp(-1.25 * clampedDt);
    }

    fwdSpeed = Math.max(-spec.reverseSpeed, Math.min(maxSpd, fwdSpeed));

    // Speed-sensitive steering with real yaw inertia (angular velocity `yawRate`)
    const speedFactor = Math.min(1, Math.abs(fwdSpeed) / 5.5);
    const dirSign = fwdSpeed >= -0.2 ? 1 : -1;
    const steerStrength = input.handbrake ? spec.turnRate * 1.42 : spec.turnRate;
    const targetSteer = input.steer * 0.56;
    v.steerAngle += (targetSteer - v.steerAngle) * (1 - Math.exp(-12 * clampedDt));

    const targetYawRate = input.steer * steerStrength * speedFactor * dirSign;
    const yawResp = input.handbrake ? 7.5 : 11.5;
    v.yawRate += (targetYawRate - v.yawRate) * (1 - Math.exp(-yawResp * clampedDt));
    v.heading += v.yawRate * clampedDt;

    // Lateral tire traction (real slip-angle slide when drifting or hit sideways)
    const activeGrip = input.handbrake ? spec.driftGrip : spec.grip;
    latSpeed *= Math.exp(-activeGrip * clampedDt);
    v.drifting =
      (input.handbrake && Math.abs(fwdSpeed) > 9 && Math.abs(input.steer) > 0.15) ||
      Math.abs(latSpeed) > 5.5;
  } else {
    // Airborne angular momentum & subtle air yaw correction
    v.drifting = false;
    v.yawRate *= Math.exp(-0.9 * clampedDt);
    v.heading += (v.yawRate + input.steer * 0.35) * clampedDt;
  }

  // Reconstruct world-space velocity
  const newFwdX = Math.sin(v.heading);
  const newFwdZ = Math.cos(v.heading);
  const newRightX = Math.cos(v.heading);
  const newRightZ = -Math.sin(v.heading);

  v.vx = newFwdX * fwdSpeed + newRightX * latSpeed;
  v.vz = newFwdZ * fwdSpeed + newRightZ * latSpeed;
  v.speed = Math.hypot(v.vx, v.vz);
  v.wheelSpin += fwdSpeed * clampedDt * 2.4;

  // Longitudinal & lateral G-forces drive real second-order spring-damper suspension!
  const longAccel = (fwdSpeed - prevFwdSpeed) / Math.max(0.008, clampedDt);
  const latG = v.yawRate * fwdSpeed * 0.045 + latSpeed * 0.04;

  const prevRamp = getRampSurfaceAt(v.x, v.z, ramps);
  v.x += v.vx * clampedDt;
  v.z += v.vz * clampedDt;

  const rampNow = getRampSurfaceAt(v.x, v.z, ramps);
  const groundY = rampNow ? rampNow.height : groundHeightAt(v.x, v.z);

  let landedStunt = false;
  let stuntAirTime = 0;

  if (!v.airborne && prevRamp && !rampNow && fwdSpeed > 11) {
    // Launch cleanly off stunt ramp lip with upward nose pitch impulse!
    v.airborne = true;
    v.airTime = 0;
    v.vy = Math.min(16.5, Math.max(6.8, fwdSpeed * prevRamp.slope * 1.5));
    v.pitchVel -= 1.35; // Nose pitches up naturally off ramp
  }

  if (v.airborne) {
    v.airTime += clampedDt;
    v.vy -= GRAVITY * clampedDt;
    v.y += v.vy * clampedDt;

    // Nose gently pitches with vertical velocity trajectory in mid-air
    const targetAirPitch = Math.max(-0.34, Math.min(0.28, -v.vy * 0.022));
    const airSpring = (targetAirPitch - v.pitch) * 14 - v.pitchVel * 4.5;
    v.pitchVel += airSpring * clampedDt;
    v.pitch += v.pitchVel * clampedDt;
    v.roll *= Math.exp(-3.5 * clampedDt);

    // Wheels droop down while airborne
    for (let i = 0; i < 4; i++) {
      v.wheelOffsets[i] += (-0.14 - v.wheelOffsets[i]) * (1 - Math.exp(-10 * clampedDt));
    }

    if (v.y <= groundY) {
      const landingVy = Math.abs(v.vy);
      v.y = groundY;
      v.vy = 0;
      v.airborne = false;
      // Compress suspension springs on landing impact!
      v.heaveVel -= Math.min(3.4, landingVy * 0.24);
      v.pitchVel += Math.min(1.6, landingVy * 0.08);
      if (v.airTime >= 0.45) {
        landedStunt = true;
        stuntAirTime = v.airTime;
      }
      v.airTime = 0;
    }
  } else {
    v.y = groundY;
    v.vy = 0;

    // 2nd-order spring-damper for chassis heave, pitch (squat/dive/ramp slope) & roll (cornering G)
    const roadSlopePitch = rampNow ? -Math.atan(rampNow.slope) : 0;
    const targetPitch = roadSlopePitch + Math.max(-0.11, Math.min(0.11, -longAccel * 0.0024));
    const targetRoll = Math.max(-0.16, Math.min(0.16, -latG * 0.06));

    // Suspension springs: stiffness k = 58, damping c = 11.5
    const heaveForce = -58 * v.heave - 11.5 * v.heaveVel;
    v.heaveVel += heaveForce * clampedDt;
    v.heave = Math.max(-0.24, Math.min(0.22, v.heave + v.heaveVel * clampedDt));

    const pitchForce = 46 * (targetPitch - v.pitch) - 10.5 * v.pitchVel;
    v.pitchVel += pitchForce * clampedDt;
    v.pitch = Math.max(-0.32, Math.min(0.32, v.pitch + v.pitchVel * clampedDt));

    const rollForce = 52 * (targetRoll - v.roll) - 10.5 * v.rollVel;
    v.rollVel += rollForce * clampedDt;
    v.roll = Math.max(-0.24, Math.min(0.24, v.roll + v.rollVel * clampedDt));

    // Subtle road micro-ripple vibration at high speed + per-corner suspension compression
    const roadRipple =
      v.speed > 2 ? Math.sin(v.wheelSpin * 2.2) * Math.min(0.025, v.speed * 0.0008) : 0;
    const frontComp = -v.heave - v.pitch * 0.7;
    const rearComp = -v.heave + v.pitch * 0.7;
    const leftComp = v.roll * 0.55;
    const rightComp = -v.roll * 0.55;

    v.wheelOffsets[0] = Math.max(-0.14, Math.min(0.16, frontComp + leftComp + roadRipple));
    v.wheelOffsets[1] = Math.max(-0.14, Math.min(0.16, frontComp + rightComp - roadRipple));
    v.wheelOffsets[2] = Math.max(-0.14, Math.min(0.16, rearComp + leftComp - roadRipple));
    v.wheelOffsets[3] = Math.max(-0.14, Math.min(0.16, rearComp + rightComp + roadRipple));
  }

  // Keep inside coastal island bounds
  let hitWall = false;
  let impactSpeed = 0;

  const minX = ISLAND_MIN_X + 3;
  const maxX = ISLAND_MAX_X - 2;
  const minZ = ISLAND_MIN_Z + 3;
  const maxZ = ISLAND_MAX_Z - 3;

  if (v.x < minX) {
    v.x = minX;
    impactSpeed = Math.max(impactSpeed, Math.abs(v.vx));
    v.vx = Math.abs(v.vx) * 0.32;
    hitWall = true;
  } else if (v.x > maxX) {
    v.x = maxX;
    impactSpeed = Math.max(impactSpeed, Math.abs(v.vx));
    v.vx = -Math.abs(v.vx) * 0.32;
    hitWall = true;
  }
  if (v.z < minZ) {
    v.z = minZ;
    impactSpeed = Math.max(impactSpeed, Math.abs(v.vz));
    v.vz = Math.abs(v.vz) * 0.32;
    hitWall = true;
  } else if (v.z > maxZ) {
    v.z = maxZ;
    impactSpeed = Math.max(impactSpeed, Math.abs(v.vz));
    v.vz = -Math.abs(v.vz) * 0.32;
    hitWall = true;
  }

  // Building AABB collision
  const radius = (spec.halfWidth + spec.halfLength) * 0.52;
  const col = resolveCircleAgainstAABBs(v.x, v.z, radius, colliders);
  if (col.hit) {
    v.x = col.x;
    v.z = col.z;
    const vn = v.vx * col.nx + v.vz * col.nz;
    if (vn < 0) {
      impactSpeed = Math.max(impactSpeed, -vn);
      v.vx -= 1.38 * vn * col.nx;
      v.vz -= 1.38 * vn * col.nz;
      v.vx *= 0.66;
      v.vz *= 0.66;
      // Glancing wall hits spin the chassis and jolt suspension
      const cross = newFwdX * col.nz - newFwdZ * col.nx;
      v.yawRate += cross * Math.min(3.5, -vn * 0.14);
      v.pitchVel += Math.min(1.4, -vn * 0.06);
      hitWall = true;
    }
  }

  if (hitWall && impactSpeed > 10) {
    const dmg = Math.min(26, (impactSpeed - 8) * 0.9);
    v.health = Math.max(0, v.health - dmg);
    v.hitFlashTimer = 0.08;
  }

  return { hitWall, impactSpeed, landedStunt, stuntAirTime };
}

/**
 * Pure on-foot locomotion with coyote time, jump input buffering, variable jump cut, and AABB sliding.
 */
export function stepOnFootPhysics(
  p: PlayerState,
  input: FootInput,
  cameraYaw: number,
  dt: number,
  colliders: AABB[],
): { jumped: boolean; landed: boolean } {
  const clampedDt = Math.min(dt, 0.05);
  let jumped = false;
  let landed = false;

  if (p.grounded) {
    p.coyoteTimer = 0.11;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - clampedDt);
  }

  if (input.jumpJustPressed) {
    p.jumpBufferTimer = 0.12;
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - clampedDt);
  }

  const moveLen = Math.hypot(input.forward, input.right);
  const sprinting = input.sprint && p.stamina > 2 && moveLen > 0.1;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - 24 * clampedDt);
  } else {
    p.stamina = Math.min(100, p.stamina + 18 * clampedDt);
  }

  const maxSpeed = sprinting ? 11.5 : 6.6;

  if (moveLen > 0.05) {
    const normF = input.forward / Math.max(1, moveLen);
    const normR = input.right / Math.max(1, moveLen);
    const worldX = -Math.sin(cameraYaw) * normF + Math.cos(cameraYaw) * normR;
    const worldZ = -Math.cos(cameraYaw) * normF - Math.sin(cameraYaw) * normR;

    const targetVx = worldX * maxSpeed;
    const targetVz = worldZ * maxSpeed;
    const accelK = p.grounded ? 14 : 6;
    p.vx += (targetVx - p.vx) * (1 - Math.exp(-accelK * clampedDt));
    p.vz += (targetVz - p.vz) * (1 - Math.exp(-accelK * clampedDt));

    const targetHeading = Math.atan2(worldX, worldZ);
    let diff = targetHeading - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += diff * (1 - Math.exp(-14 * clampedDt));
  } else {
    const drag = p.grounded ? 12 : 2.5;
    p.vx *= Math.exp(-drag * clampedDt);
    p.vz *= Math.exp(-drag * clampedDt);
  }

  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    p.vy = 9.4;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.squashX = 0.88;
    p.squashY = 1.14;
    jumped = true;
  }

  if (!input.jumpHeld && p.vy > 3.2) {
    p.vy *= 0.6;
  }

  p.vy -= GRAVITY * clampedDt;
  const prevX = p.x;
  const prevZ = p.z;
  p.x += p.vx * clampedDt;
  p.z += p.vz * clampedDt;
  p.y += p.vy * clampedDt;

  p.x = Math.max(ISLAND_MIN_X + 2, Math.min(ISLAND_MAX_X - 2, p.x));
  p.z = Math.max(ISLAND_MIN_Z + 2, Math.min(ISLAND_MAX_Z - 2, p.z));

  const col = resolveCircleAgainstAABBs(p.x, p.z, 0.55, colliders);
  p.x = col.x;
  p.z = col.z;

  const groundY = groundHeightAt(p.x, p.z);
  if (p.y <= groundY) {
    if (!p.grounded && p.vy < -3) {
      p.squashX = 1.15;
      p.squashY = 0.85;
      landed = true;
    }
    p.y = groundY;
    p.vy = 0;
    p.grounded = true;
  } else {
    p.grounded = false;
  }

  if (p.grounded) {
    p.strideDistance += Math.hypot(p.x - prevX, p.z - prevZ);
  }

  p.squashX += (1 - p.squashX) * (1 - Math.exp(-12 * clampedDt));
  p.squashY += (1 - p.squashY) * (1 - Math.exp(-12 * clampedDt));

  return { jumped, landed };
}

/**
 * Mass-weighted rigid-body vehicle-to-vehicle collision with momentum conservation,
 * suspension shock jolt, and realistic off-center spin-out torque (`yawRate` kick).
 */
export function resolveVehiclePairCollision(
  a: VehicleState,
  b: VehicleState,
): { collided: boolean; impactSpeed: number } {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const specA = VEHICLE_SPECS[a.kind];
  const specB = VEHICLE_SPECS[b.kind];
  const minDist = (specA.halfWidth + specA.halfLength + specB.halfWidth + specB.halfLength) * 0.42;
  const distSq = dx * dx + dz * dz;

  if (distSq >= minDist * minDist || distSq < 1e-6) {
    return { collided: false, impactSpeed: 0 };
  }

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = minDist - dist;

  const invMassA = 1 / Math.max(500, a.mass || specA.mass);
  const invMassB = 1 / Math.max(500, b.mass || specB.mass);
  const invMassSum = invMassA + invMassB;

  // Mass-proportional positional separation
  a.x -= nx * overlap * (invMassA / invMassSum) * 1.04;
  a.z -= nz * overlap * (invMassA / invMassSum) * 1.04;
  b.x += nx * overlap * (invMassB / invMassSum) * 1.04;
  b.z += nz * overlap * (invMassB / invMassSum) * 1.04;

  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const relNormal = rvx * nx + rvz * nz;

  if (relNormal > 0) {
    return { collided: true, impactSpeed: 0 };
  }

  const impactSpeed = -relNormal;
  const restitution = 0.36;
  const j = (-(1 + restitution) * relNormal) / invMassSum;

  a.vx -= nx * j * invMassA;
  a.vz -= nz * j * invMassA;
  b.vx += nx * j * invMassB;
  b.vz += nz * j * invMassB;

  // Off-center PIT torque & suspension shock jolt
  const fwdAX = Math.sin(a.heading);
  const fwdAZ = Math.cos(a.heading);
  const fwdBX = Math.sin(b.heading);
  const fwdBZ = Math.cos(b.heading);

  const spinA = (fwdAX * nz - fwdAZ * nx) * Math.min(4.2, impactSpeed * 0.16 * (invMassA / invMassSum) * 2);
  const spinB = (fwdBX * (-nz) - fwdBZ * (-nx)) * Math.min(4.2, impactSpeed * 0.16 * (invMassB / invMassSum) * 2);
  a.yawRate += spinA;
  b.yawRate += spinB;

  const rollKick = Math.min(2.2, impactSpeed * 0.08);
  a.rollVel += (fwdAX * nz - fwdAZ * nx) * rollKick;
  b.rollVel -= (fwdBX * nz - fwdBZ * nx) * rollKick;
  a.heaveVel -= Math.min(1.5, impactSpeed * 0.05);
  b.heaveVel -= Math.min(1.5, impactSpeed * 0.05);

  if (impactSpeed > 6) {
    const baseDmg = Math.min(24, (impactSpeed - 4) * 0.85);
    const dmgA = baseDmg * ((invMassA / invMassSum) * 2) * (a.kind === 'enforcer' ? 0.55 : 1);
    const dmgB = baseDmg * ((invMassB / invMassSum) * 2) * (b.kind === 'enforcer' ? 0.55 : 1);
    a.health = Math.max(0, a.health - dmgA);
    b.health = Math.max(0, b.health - dmgB);
    a.hitFlashTimer = 0.08;
    b.hitFlashTimer = 0.08;
  }

  return { collided: true, impactSpeed };
}

/**
 * Full 6-DOF rigid-body physics step for dynamic street props (hydrants, cones, umbrellas,
 * breakaway streetlamps, pier crates). Handles vehicle/player collisions, upward launch,
 * 3D tumbling angular momentum, gravity, ground bounce, building bounce, and hydrant spray!
 */
export function stepDynamicProps(
  props: DynamicPropState[],
  vehicles: VehicleState[],
  player: PlayerState,
  playerVehicleId: string | null,
  dt: number,
  colliders: AABB[],
): PropImpactEvent[] {
  const clampedDt = Math.min(dt, 0.05);
  const impacts: PropImpactEvent[] = [];

  for (const prop of props) {
    if (prop.sprayTimer > 0) {
      prop.sprayTimer = Math.max(0, prop.sprayTimer - clampedDt);
    }

    // 1. Check collisions against all moving vehicles
    for (const v of vehicles) {
      if (v.speed < 1.2) continue;
      const spec = VEHICLE_SPECS[v.kind];
      const hitDist = prop.radius + (spec.halfWidth + spec.halfLength) * 0.44;
      const dx = prop.x - v.x;
      const dz = prop.z - v.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < hitDist * hitDist && prop.y < v.y + 2.4) {
        const dist = Math.max(0.01, Math.sqrt(distSq));
        const nx = dx / dist;
        const nz = dz / dist;
        const push = hitDist - dist + 0.15;
        prop.x += nx * push;
        prop.z += nz * push;

        // Momentum transfer scaled by mass ratio (light cones fly far, heavy lamps snap & topple)
        const massFactor = Math.max(0.45, Math.min(1.55, 65 / prop.mass));
        const launchSpeed = Math.max(5.5, v.speed * 1.05 * massFactor);
        prop.vx = v.vx * 0.85 * massFactor + nx * launchSpeed * 0.55;
        prop.vz = v.vz * 0.85 * massFactor + nz * launchSpeed * 0.55;
        prop.vy = Math.min(14.5, 3.2 + v.speed * 0.32 * massFactor);

        // 3D tumbling torque based on impact direction
        prop.avx = nz * launchSpeed * 0.65;
        prop.avz = -nx * launchSpeed * 0.65;
        prop.avy = (nx * v.vz - nz * v.vx) * 0.45;

        // Slight realistic vehicle drag + suspension bump when hitting heavier props
        const dragFrac = Math.min(0.14, prop.mass / Math.max(1000, v.mass || spec.mass));
        v.vx *= 1 - dragFrac;
        v.vz *= 1 - dragFrac;
        v.heaveVel -= dragFrac * 4.5;

        const firstKnock = !prop.knocked;
        prop.knocked = true;
        if (prop.kind === 'hydrant' && firstKnock) {
          prop.sprayTimer = 7.0;
        }

        impacts.push({
          propId: prop.id,
          kind: prop.kind,
          x: prop.x,
          y: prop.y + prop.halfHeight,
          z: prop.z,
          impactSpeed: v.speed,
          byPlayer: v.id === playerVehicleId,
        });
      }
    }

    // 2. On-foot player can kick light props (cones, crates, umbrellas)
    if (playerVehicleId === null) {
      const pSpeed = Math.hypot(player.vx, player.vz);
      if (pSpeed > 1.5 && prop.mass <= 50) {
        const dx = prop.x - player.x;
        const dz = prop.z - player.z;
        const minD = prop.radius + 0.55;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && prop.y < player.y + 1.8) {
          const dist = Math.max(0.01, Math.sqrt(distSq));
          const nx = dx / dist;
          const nz = dz / dist;
          prop.x += nx * (minD - dist + 0.08);
          prop.z += nz * (minD - dist + 0.08);
          prop.vx = player.vx * 1.25 + nx * 3.5;
          prop.vz = player.vz * 1.25 + nz * 3.5;
          prop.vy = Math.max(prop.vy, 3.0);
          prop.avx = nz * 5.2;
          prop.avz = -nx * 5.2;
          prop.knocked = true;
        }
      }
    }

    // 3. Integrate 6-DOF rigid-body motion if knocked / moving
    if (!prop.knocked) continue;

    const linSpeedSq = prop.vx * prop.vx + prop.vy * prop.vy + prop.vz * prop.vz;
    const angSpeedSq = prop.avx * prop.avx + prop.avy * prop.avy + prop.avz * prop.avz;
    const groundY = groundHeightAt(prop.x, prop.z);
    const restingY = groundY + prop.radius * 0.72;

    if (linSpeedSq < 0.01 && angSpeedSq < 0.02 && prop.y <= restingY + 0.03) {
      prop.vx = prop.vy = prop.vz = 0;
      prop.avx = prop.avy = prop.avz = 0;
      continue;
    }

    prop.vy -= GRAVITY * clampedDt;
    prop.x += prop.vx * clampedDt;
    prop.y += prop.vy * clampedDt;
    prop.z += prop.vz * clampedDt;

    prop.rx += prop.avx * clampedDt;
    prop.ry += prop.avy * clampedDt;
    prop.rz += prop.avz * clampedDt;

    // Ground bounce & sliding/rolling friction (only clamp when descending or at rest)
    if (prop.y <= restingY && prop.vy <= 0) {
      prop.y = restingY;
      if (prop.vy < -1.8) {
        prop.vy = -prop.vy * prop.restitution;
        prop.vx *= 0.78;
        prop.vz *= 0.78;
        prop.avx *= 0.72;
        prop.avy *= 0.72;
        prop.avz *= 0.72;
      } else {
        prop.vy = 0;
        const groundDrag = Math.exp(-5.2 * clampedDt);
        prop.vx *= groundDrag;
        prop.vz *= groundDrag;
        prop.avx *= Math.exp(-6.5 * clampedDt);
        prop.avy *= Math.exp(-6.5 * clampedDt);
        prop.avz *= Math.exp(-6.5 * clampedDt);
      }
    } else {
      // Gentle air drag
      const airDrag = Math.exp(-0.4 * clampedDt);
      prop.vx *= airDrag;
      prop.vz *= airDrag;
    }

    // Bounce off buildings
    const bCol = resolveCircleAgainstAABBs(prop.x, prop.z, prop.radius, colliders);
    if (bCol.hit) {
      prop.x = bCol.x;
      prop.z = bCol.z;
      const vn = prop.vx * bCol.nx + prop.vz * bCol.nz;
      if (vn < 0) {
        prop.vx -= (1 + prop.restitution) * vn * bCol.nx;
        prop.vz -= (1 + prop.restitution) * vn * bCol.nz;
      }
    }
  }

  return impacts;
}
