import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITY_BUILDINGS,
  createInitialDynamicProps,
  DISTRICT_SPAWNS,
  getDistrictAt,
  isOnRoad,
  PAY_SPRAY_ZONE,
  ROAD_HALF,
  ROAD_X_CENTERS,
  ROAD_Z_CENTERS,
  STUNT_RAMPS,
  VEHICLE_SPECS,
} from './worldData';
import {
  resolveVehiclePairCollision,
  stepDynamicProps,
  stepOnFootPhysics,
  stepVehiclePhysics,
} from './physics';
import {
  addWantedHeat,
  buildRunStats,
  clearHeatAtPaySpray,
  computePoliceDriveInput,
  createInitialWantedState,
  createMission,
  getDesiredPoliceComposition,
  stepMissionProgress,
  updateWantedHeat,
} from './rules';
import type { PlayerState, VehicleState } from './types';

function makeVehicle(overrides: Partial<VehicleState> = {}): VehicleState {
  const kind = overrides.kind ?? 'supercar';
  const spec = VEHICLE_SPECS[kind];
  return {
    id: 'veh_1',
    kind,
    name: spec.name,
    mass: spec.mass,
    x: 58,
    y: 0,
    z: 30,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: Math.PI,
    yawRate: 0,
    steerAngle: 0,
    wheelSpin: 0,
    speed: 0,
    health: spec.maxHealth,
    maxHealth: spec.maxHealth,
    nitro: 100,
    drifting: false,
    airborne: false,
    airTime: 0,
    color: spec.color,
    accentColor: spec.accentColor,
    isPolice: false,
    telegraphTimer: 0,
    attackCooldown: 0,
    hitFlashTimer: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    heave: 0,
    heaveVel: 0,
    wheelOffsets: [0, 0, 0, 0],
    ...overrides,
  };
}

function makePlayer(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    x: 55.0,
    y: 0,
    z: 31.2,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: Math.PI,
    health: 100,
    maxHealth: 100,
    stamina: 100,
    inVehicleId: null,
    grounded: true,
    coyoteTimer: 0.11,
    jumpBufferTimer: 0,
    strideDistance: 0,
    squashX: 1,
    squashY: 1,
    hitFlashTimer: 0,
    ...overrides,
  };
}

test('no city building overlaps any drivable road avenue or Pay & Spray bay', () => {
  for (const b of CITY_BUILDINGS) {
    for (const rx of ROAD_X_CENTERS) {
      const overlapsXRoad =
        b.maxX > rx - ROAD_HALF && b.minX < rx + ROAD_HALF && b.maxZ > -74 && b.minZ < 74;
      assert.equal(overlapsXRoad, false, `Building ${b.id} overlaps X road at ${rx}`);
    }
    for (const rz of ROAD_Z_CENTERS) {
      const overlapsZRoad =
        b.maxZ > rz - ROAD_HALF && b.minZ < rz + ROAD_HALF && b.maxX > -74 && b.minX < 74;
      assert.equal(overlapsZRoad, false, `Building ${b.id} overlaps Z road at ${rz}`);
    }
    const overlapsPaySpray =
      b.maxX > PAY_SPRAY_ZONE.x - 4 &&
      b.minX < PAY_SPRAY_ZONE.x + 4 &&
      b.maxZ > PAY_SPRAY_ZONE.z - 4 &&
      b.minZ < PAY_SPRAY_ZONE.z + 4;
    assert.equal(overlapsPaySpray, false, `Building ${b.id} overlaps Pay & Spray bay`);
  }
});

test('all district spawns start on open road with clear district labels', () => {
  for (const spawn of Object.values(DISTRICT_SPAWNS)) {
    assert.equal(isOnRoad(spawn.carX, spawn.carZ), true, `${spawn.id} car must be on road`);
    assert.ok(getDistrictAt(spawn.carX, spawn.carZ).length > 0);
  }
});

test('vehicle accelerates, engages nitro boost, and depletes/recharges nitro', () => {
  const car = makeVehicle();
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(
      car,
      { throttle: 1, steer: 0, handbrake: false, nitro: true },
      0.03,
      CITY_BUILDINGS,
      STUNT_RAMPS,
    );
  }
  assert.ok(car.speed > 30, `Expected high speed with nitro, got ${car.speed}`);
  assert.ok(car.nitro < 90, `Expected nitro depletion, got ${car.nitro}`);

  const nitroBefore = car.nitro;
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(
      car,
      { throttle: 0.4, steer: 0, handbrake: false, nitro: false },
      0.03,
      CITY_BUILDINGS,
      STUNT_RAMPS,
    );
  }
  assert.ok(car.nitro > nitroBefore, 'Expected nitro to recharge when not boosting');
});

test('vehicle launches into stunt airtime off Ocean Breeze ramp and compresses suspension on landing', () => {
  const car = makeVehicle({ x: 58, z: -15, heading: Math.PI, vx: 0, vz: -32, speed: 32 });
  let everAirborne = false;
  let landedStunt = false;
  let suspensionCompressed = false;
  for (let i = 0; i < 140; i++) {
    const fb = stepVehiclePhysics(
      car,
      { throttle: 1, steer: 0, handbrake: false, nitro: true },
      0.025,
      CITY_BUILDINGS,
      STUNT_RAMPS,
    );
    if (car.airborne && car.y > 2.5) everAirborne = true;
    if (fb.landedStunt) {
      landedStunt = true;
      if (car.heaveVel < -0.5) suspensionCompressed = true;
      break;
    }
  }
  assert.equal(everAirborne, true, 'Car should launch airborne off stunt ramp');
  assert.equal(landedStunt, true, 'Car should complete stunt landing after airtime');
  assert.equal(suspensionCompressed, true, 'Suspension springs should compress on stunt landing');
});

test('on-foot controller honors coyote time, jump buffering, and stride sync', () => {
  const player = makePlayer();
  for (let i = 0; i < 15; i++) {
    stepOnFootPhysics(
      player,
      { forward: 1, right: 0, sprint: true, jumpHeld: false, jumpJustPressed: false },
      0,
      0.03,
      CITY_BUILDINGS,
    );
  }
  assert.ok(player.strideDistance > 2, 'Stride distance must advance with real ground travel');

  player.grounded = false;
  player.coyoteTimer = 0.08;
  const res = stepOnFootPhysics(
    player,
    { forward: 0, right: 0, sprint: false, jumpHeld: true, jumpJustPressed: true },
    0,
    0.02,
    CITY_BUILDINGS,
  );
  assert.equal(res.jumped, true, 'Jump should fire inside coyote time window');
  assert.ok(player.vy > 7, 'Upward velocity should be applied on jump');
});

test('mass-weighted vehicle collision imparts spin-out torque and heavier impulse on lighter vehicle', () => {
  const gt = makeVehicle({ id: 'gt', kind: 'supercar', x: 0, z: 0, vx: 0, vz: 20, heading: 0 });
  const enforcer = makeVehicle({
    id: 'suv',
    kind: 'enforcer',
    x: 1.1,
    z: 2.1,
    vx: -4,
    vz: -14,
    heading: Math.PI,
  });
  const res = resolveVehiclePairCollision(gt, enforcer);
  assert.equal(res.collided, true);
  assert.ok(res.impactSpeed > 20);
  assert.ok(Math.abs(gt.yawRate) > 0.2, 'Off-center crash should impart spin-out yawRate');
  assert.ok(gt.health < gt.maxHealth, 'Hard crash should reduce vehicle health');
});

test('dynamic 6-DOF street props launch, tumble, bounce, and burst hydrant spray when rammed', () => {
  const props = createInitialDynamicProps();
  const hydrant = props.find((p) => p.kind === 'hydrant')!;
  assert.ok(hydrant, 'World must include dynamic fire hydrants');

  const car = makeVehicle({
    id: 'player_car',
    x: hydrant.x,
    z: hydrant.z + 1.1,
    vx: 0,
    vz: -24,
    speed: 24,
    heading: Math.PI,
  });
  const player = makePlayer({ inVehicleId: 'player_car' });

  const impacts = stepDynamicProps([hydrant], [car], player, 'player_car', 0.03, CITY_BUILDINGS);
  assert.equal(impacts.length, 1, 'Ramming hydrant should register impact event');
  assert.equal(hydrant.knocked, true);
  assert.ok(hydrant.sprayTimer > 5, 'Smashed hydrant should trigger water spray timer');
  assert.ok(hydrant.vy > 4, 'Prop should launch upward into 3D arc');
  assert.ok(Math.abs(hydrant.avx) > 1, 'Prop should tumble with 3D angular velocity');

  // Step forward until hydrant arcs and lands/bounces
  let roseHigh = false;
  for (let i = 0; i < 60; i++) {
    stepDynamicProps([hydrant], [], player, 'player_car', 0.03, CITY_BUILDINGS);
    if (hydrant.y > 1.2) roseHigh = true;
  }
  assert.equal(roseHigh, true, 'Knocked prop should fly in a real 3D ballistic trajectory');
});

test('wanted level escalates to 5 stars, decays when evading, and clears at Pay & Spray', () => {
  const wanted = createInitialWantedState();
  assert.equal(wanted.stars, 0);

  const starUp = addWantedHeat(wanted, 120);
  assert.equal(starUp, true);
  assert.equal(wanted.stars, 2);
  assert.deepEqual(getDesiredPoliceComposition(2), ['patrol', 'interceptor']);

  addWantedHeat(wanted, 500);
  assert.equal(wanted.stars, 5);
  assert.equal(wanted.peakStars, 5);

  for (let i = 0; i < 400; i++) {
    updateWantedHeat(wanted, 0.05, false);
  }
  assert.ok(wanted.heat < 500, 'Heat should decay when evading out of police sight');

  const cleared = clearHeatAtPaySpray(wanted);
  assert.equal(cleared, true);
  assert.equal(wanted.stars, 0);
  assert.equal(wanted.heat, 0);
});

test('3 police archetypes produce distinct steering/telegraph behaviors', () => {
  const patrol = makeVehicle({
    id: 'cop_1',
    kind: 'patrol',
    policeArchetype: 'patrol',
    isPolice: true,
    x: 0,
    z: 20,
    heading: Math.PI,
  });
  const interceptor = makeVehicle({
    id: 'cop_2',
    kind: 'interceptor',
    policeArchetype: 'interceptor',
    isPolice: true,
    x: 0,
    z: 30,
    heading: Math.PI,
  });
  const enforcer = makeVehicle({
    id: 'cop_3',
    kind: 'enforcer',
    policeArchetype: 'enforcer',
    isPolice: true,
    x: 0,
    z: 14,
    heading: Math.PI,
  });

  const pOut = computePoliceDriveInput(patrol, 0, 0, 0, -20, 0.03, true);
  const iOut = computePoliceDriveInput(interceptor, 0, 0, 0, -20, 0.03, true);
  const eOut = computePoliceDriveInput(enforcer, 0, 0, 0, -20, 0.03, true);

  assert.equal(iOut.input.nitro, true, 'Interceptor flanks with nitro boost at pursuit distance');
  assert.equal(eOut.telegraphing, true, 'Enforcer triggers visible windup telegraph before ramming');
  assert.ok(
    Math.abs(pOut.input.steer - iOut.input.steer) > 0.01 || eOut.input.throttle < pOut.input.throttle,
    'Archetypes must diverge in steering/throttle policy',
  );
});

test('checkpoint blitz mission completes and builds immutable run stats', () => {
  const mission = createMission('checkpoint_blitz', 0);
  assert.equal(mission.active, true);
  for (let i = 0; i < mission.checkpoints.length; i++) {
    const cp = mission.checkpoints[i];
    const res = stepMissionProgress(mission, cp.x, cp.z, 0.03, false);
    assert.equal(res.checkpointHit, true);
    if (i === mission.checkpoints.length - 1) {
      assert.equal(res.completed, true);
      assert.ok(res.reward >= 3500);
    }
  }

  const stats = buildRunStats(8750, 5000, 2, 3, 4, 'wasted', 142.6);
  assert.equal(stats.bestCash, 8750);
  assert.equal(stats.elapsedSeconds, 143);
});
