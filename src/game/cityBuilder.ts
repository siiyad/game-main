import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import {
  CITY_BUILDINGS,
  ISLAND_MAX_X,
  ISLAND_MAX_Z,
  ISLAND_MIN_X,
  ISLAND_MIN_Z,
  MISSION_STARTERS,
  PAY_SPRAY_ZONE,
  ROAD_WIDTH,
  ROAD_X_CENTERS,
  ROAD_Z_CENTERS,
  STUNT_RAMPS,
} from './worldData';

export interface BuiltCityRefs {
  waterMesh: THREE.Mesh;
  yachts: Array<{ group: THREE.Group; baseY: number; phase: number }>;
  starterBeacons: THREE.Mesh[];
  activeBeaconMesh: THREE.Mesh;
  activeBeaconRing: THREE.Mesh;
}

/**
 * Helper: rounded rectangle 2D Shape for Streamline Moderne Art Deco buildings,
 * curved wrap-around balconies, and chamfered skyscrapers (no plain boxy bricks!).
 */
function makeRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hd = d / 2;
  const cr = Math.min(r, hw * 0.45, hd * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hd);
  s.lineTo(hw - cr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  s.lineTo(hw, hd - cr);
  s.quadraticCurveTo(hw, hd, hw - cr, hd);
  s.lineTo(-hw + cr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  s.lineTo(-hw, -hd + cr);
  s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  return s;
}

function makeOctagonShape(w: number, d: number, cut: number): THREE.Shape {
  const hw = w / 2;
  const hd = d / 2;
  const c = Math.min(cut, hw * 0.35, hd * 0.35);
  const s = new THREE.Shape();
  s.moveTo(-hw + c, -hd);
  s.lineTo(hw - c, -hd);
  s.lineTo(hw, -hd + c);
  s.lineTo(hw, hd - c);
  s.lineTo(hw - c, hd);
  s.lineTo(-hw + c, hd);
  s.lineTo(-hw, hd - c);
  s.lineTo(-hw, -hd + c);
  s.closePath();
  return s;
}

/**
 * ExtrudeGeometry writes UVs in world meters; scaling them maps procedural facade
 * textures cleanly onto curved/chamfered building walls at realistic floor heights.
 */
function scaleExtrudeUVs(geo: THREE.ExtrudeGeometry, scaleU: number, scaleV: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
  }
  uv.needsUpdate = true;
}

/**
 * Builds the entire sculpted Solara Vice coastal world:
 * - Curved Streamline Moderne Art Deco hotels with rounded corners & wrap-around balconies
 * - Chamfered stepped Downtown skyscrapers with rooftop crowns & helipads
 * - Sweeping TubeGeometry curved-trunk coconut palms with 8 arched fronds + coconuts
 * - Pointed-bow Marina yachts with flybridge & radar arches
 * - Sculpted curved Pay & Spray arch, coastal boardwalk, and stunt ramps
 */
export function buildSculptedCoastalCity(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  castShadow: boolean,
): BuiltCityRefs {
  const _v3A = new THREE.Vector3();
  const _mat4 = new THREE.Matrix4();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();

  // 1. Shimmering Coastal Ocean Plane extending smoothly to horizon fog
  const waterGeo = new THREE.PlaneGeometry(780, 780);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.waterMap,
    roughness: 0.22,
    metalness: 0.24,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.75;
  scene.add(waterMesh);

  // 2. Main City Island Slab with rounded shoreline seawall
  const islandW = ISLAND_MAX_X - ISLAND_MIN_X - 20;
  const islandD = ISLAND_MAX_Z - ISLAND_MIN_Z;
  const landGeo = new THREE.BoxGeometry(islandW, 1.4, islandD);
  const landMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalkMap,
    roughness: 0.84,
    metalness: 0.05,
  });
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.position.set(ISLAND_MIN_X + islandW / 2, -0.7, 0);
  landMesh.receiveShadow = true;
  scene.add(landMesh);

  // 3. Gently Sloped Vice Beach Golden Sand Strip
  const beachGeo = new THREE.BoxGeometry(30, 1.0, islandD + 4);
  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandMap,
    roughness: 0.92,
    metalness: 0.02,
  });
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.position.set(85, -0.68, 0);
  beachMesh.rotation.z = -0.022;
  beachMesh.receiveShadow = true;
  scene.add(beachMesh);

  // 4. Drivable Asphalt Avenues (offset +0.04 on Y to avoid Z-fighting)
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.06,
    roughness: 0.78,
    metalness: 0.06,
  });

  const roadLen = 130;
  for (const rx of ROAD_X_CENTERS) {
    const matClone = roadMat.clone();
    const mapClone = textures.asphaltMap.clone();
    mapClone.needsUpdate = true;
    mapClone.repeat.set(1, 9);
    matClone.map = mapClone;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), matClone);
    road.rotation.x = -Math.PI / 2;
    road.position.set(rx, 0.04, 0);
    road.receiveShadow = true;
    scene.add(road);
  }

  for (const rz of ROAD_Z_CENTERS) {
    const matClone = roadMat.clone();
    const mapClone = textures.asphaltMap.clone();
    mapClone.needsUpdate = true;
    mapClone.repeat.set(1, 9);
    matClone.map = mapClone;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), matClone);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = Math.PI / 2;
    road.position.set(0, 0.055, rz);
    road.receiveShadow = true;
    scene.add(road);
  }

  const junctionMat = new THREE.MeshStandardMaterial({
    color: 0x262831,
    roughness: 0.82,
    metalness: 0.05,
  });
  for (const rx of ROAD_X_CENTERS) {
    for (const rz of ROAD_Z_CENTERS) {
      const patch = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_WIDTH + 0.2, ROAD_WIDTH + 0.2),
        junctionMat,
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(rx, 0.07, rz);
      patch.receiveShadow = true;
      scene.add(patch);
    }
  }

  // 5. Sculpted Streamline Moderne Hotels, Chamfered Skyscrapers & Beach Pavilions
  for (const b of CITY_BUILDINGS) {
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;

    const group = new THREE.Group();
    group.position.set(cx, 0, cz);

    const isGlass = b.style === 'skyscraper';
    const mainMat = new THREE.MeshStandardMaterial({
      color: isGlass ? 0xffffff : b.color,
      map: isGlass ? textures.skyscraperFacadeMap : textures.artDecoFacadeMap,
      roughness: isGlass ? 0.2 : 0.68,
      metalness: isGlass ? 0.6 : 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: b.accentColor,
      roughness: 0.36,
      metalness: 0.28,
    });

    if (b.style === 'lifeguard') {
      // Sculpted Coastal Beach Lifeguard Pavilion with angled pilings, domed roof & life-ring
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d6346, roughness: 0.85 });
      const pilingGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.6, 8);
      for (const sx of [-1.25, 1.25]) {
        for (const sz of [-1.25, 1.25]) {
          const piling = new THREE.Mesh(pilingGeo, woodMat);
          piling.position.set(sx, 1.25, sz);
          piling.rotation.z = sx > 0 ? 0.06 : -0.06;
          group.add(piling);
        }
      }
      const deckShape = makeRoundedRectShape(w, d, 0.4);
      const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.24, bevelEnabled: false });
      deckGeo.rotateX(Math.PI / 2);
      const deck = new THREE.Mesh(deckGeo, woodMat);
      deck.position.y = 2.55;
      group.add(deck);

      // Octagonal wooden lifeguard kiosk + sculpted hip roof
      const kiosk = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.46, 2.1, 8), accentMat);
      kiosk.position.y = 3.55;
      kiosk.castShadow = castShadow;
      group.add(kiosk);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.64, 1.25, 8), mainMat);
      roof.position.y = 5.15;
      group.add(roof);

      // Bright red/white TorusGeometry life-buoy mounted on the front rail
      const buoy = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.08, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xff5a6e, roughness: 0.4 }),
      );
      buoy.position.set(-w * 0.46, 3.3, 0);
      buoy.rotation.y = Math.PI / 2;
      group.add(buoy);
    } else if (isGlass) {
      // Chamfered Octagonal Glass Skyscraper with tiered setback + rooftop crown & spire
      const towerShape = makeOctagonShape(w, d, 2.2);
      const towerGeo = new THREE.ExtrudeGeometry(towerShape, {
        depth: b.height * 0.78,
        bevelEnabled: false,
      });
      towerGeo.rotateX(-Math.PI / 2);
      scaleExtrudeUVs(towerGeo, 0.11, 0.085);
      const baseTower = new THREE.Mesh(towerGeo, mainMat);
      baseTower.castShadow = castShadow;
      baseTower.receiveShadow = true;
      group.add(baseTower);

      // Tapered upper tier setback
      const upperShape = makeOctagonShape(w * 0.76, d * 0.76, 1.8);
      const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
        depth: b.height * 0.25,
        bevelEnabled: true,
        bevelThickness: 0.3,
        bevelSize: 0.25,
        bevelSegments: 2,
      });
      upperGeo.rotateX(-Math.PI / 2);
      scaleExtrudeUVs(upperGeo, 0.11, 0.085);
      const upperTower = new THREE.Mesh(upperGeo, mainMat);
      upperTower.position.y = b.height * 0.76;
      upperTower.castShadow = castShadow;
      group.add(upperTower);

      // Curved glass dome / crown finial + slender tapered mast
      const crownRing = new THREE.Mesh(
        new THREE.CylinderGeometry(w * 0.28, w * 0.36, 2.8, 12),
        accentMat,
      );
      crownRing.position.y = b.height + 1.5;
      group.add(crownRing);

      if (b.height >= 32) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.42, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 }),
        );
        spire.position.y = b.height + 7.5;
        group.add(spire);
      }

      if (b.hasNeonSign && b.neonColor !== undefined) {
        const neonMat = new THREE.MeshStandardMaterial({
          color: b.neonColor,
          emissive: b.neonColor,
          emissiveIntensity: 2.2,
          roughness: 0.2,
        });
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(Math.min(w, d) * 0.42, 0.22, 8, 24),
          neonMat,
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = b.height + 0.4;
        group.add(halo);
      }
    } else {
      // Streamline Moderne Pastel Art Deco Hotel with rounded corners, wrap-around curved balconies & corner turret
      const hotelShape = makeRoundedRectShape(w, d, 2.6);
      const hotelGeo = new THREE.ExtrudeGeometry(hotelShape, {
        depth: b.height,
        bevelEnabled: true,
        bevelThickness: 0.25,
        bevelSize: 0.2,
        bevelSegments: 3,
      });
      hotelGeo.rotateX(-Math.PI / 2);
      scaleExtrudeUVs(hotelGeo, 0.1, 0.1);
      const hotelMesh = new THREE.Mesh(hotelGeo, mainMat);
      hotelMesh.castShadow = castShadow;
      hotelMesh.receiveShadow = true;
      group.add(hotelMesh);

      // Wrap-around curved Art Deco brow awnings (at podium & roofline)
      const browShape = makeRoundedRectShape(w + 1.1, d + 1.1, 3.0);
      const browGeo = new THREE.ExtrudeGeometry(browShape, { depth: 0.52, bevelEnabled: false });
      browGeo.rotateX(-Math.PI / 2);
      const lowerBrow = new THREE.Mesh(browGeo, accentMat);
      lowerBrow.position.y = 3.2;
      const upperBrow = new THREE.Mesh(browGeo, accentMat);
      upperBrow.position.y = b.height - 0.3;
      group.add(lowerBrow, upperBrow);

      // Cylindrical Streamline Moderne Rooftop Finial Turret
      const turret = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(w, d) * 0.24, Math.min(w, d) * 0.28, 3.2, 16),
        accentMat,
      );
      turret.position.y = b.height + 1.6;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(w, d) * 0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.4 }),
      );
      dome.position.y = b.height + 3.2;
      group.add(turret, dome);

      // Curved Glowing Neon Accent Band
      if (b.hasNeonSign && b.neonColor !== undefined) {
        const neonMat = new THREE.MeshStandardMaterial({
          color: b.neonColor,
          emissive: b.neonColor,
          emissiveIntensity: 2.2,
          roughness: 0.2,
        });
        const neonShape = makeRoundedRectShape(w + 1.25, d + 1.25, 3.1);
        const neonGeo = new THREE.ExtrudeGeometry(neonShape, { depth: 0.24, bevelEnabled: false });
        neonGeo.rotateX(-Math.PI / 2);
        const neonBand = new THREE.Mesh(neonGeo, neonMat);
        neonBand.position.y = b.height - 0.18;
        group.add(neonBand);
      }
    }

    scene.add(group);
  }

  // 6. Sculpted Curved Tubular Steel Pay & Spray Arch (x = -29, z = 29)
  const psGroup = new THREE.Group();
  psGroup.position.set(PAY_SPRAY_ZONE.x, 0, PAY_SPRAY_ZONE.z);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const archMesh = new THREE.Mesh(
    new THREE.TorusGeometry(5.2, 0.55, 12, 28, Math.PI),
    steelMat,
  );
  archMesh.position.y = 0.6;
  archMesh.castShadow = castShadow;
  psGroup.add(archMesh);

  const neonArch = new THREE.Mesh(
    new THREE.TorusGeometry(5.2, 0.2, 10, 28, Math.PI),
    cyanGlow,
  );
  neonArch.position.set(0, 0.6, 0.55);
  psGroup.add(neonArch);

  const pad = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 4.1, 28),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.08;
  psGroup.add(pad);
  scene.add(psGroup);

  // 7. Coastal Stunt Ramps (beveled metallic wedge + glowing chevron deck)
  const rampDeckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rampChevronMap,
    roughness: 0.55,
    metalness: 0.22,
  });
  const rampSideMat = new THREE.MeshStandardMaterial({
    color: 0xff9f1c,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  for (const ramp of STUNT_RAMPS) {
    const rGroup = new THREE.Group();
    rGroup.position.set(ramp.x, 0, ramp.z);
    rGroup.rotation.y = ramp.heading;

    const shape = new THREE.Shape();
    shape.moveTo(-ramp.length / 2, 0);
    shape.lineTo(ramp.length / 2, 0);
    shape.lineTo(ramp.length / 2, ramp.height);
    shape.quadraticCurveTo(0, ramp.height * 0.36, -ramp.length / 2, 0);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: ramp.width,
      bevelEnabled: false,
    });
    extrudeGeo.translate(0, 0, -ramp.width / 2);
    extrudeGeo.rotateY(-Math.PI / 2);

    const wedge = new THREE.Mesh(extrudeGeo, rampSideMat);
    wedge.castShadow = castShadow;
    wedge.receiveShadow = true;
    rGroup.add(wedge);

    const slopeLen = Math.hypot(ramp.length, ramp.height);
    const slopeAngle = Math.atan2(ramp.height, ramp.length);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(ramp.width - 0.3, slopeLen), rampDeckMat);
    deck.position.set(0, ramp.height * 0.5 + 0.06, 0);
    deck.rotation.x = -Math.PI / 2 - slopeAngle;
    rGroup.add(deck);

    scene.add(rGroup);
  }

  // 8. Marina Boardwalk Pier & Sculpted Pointed-Bow Speed Yachts (with wave bobbing refs!)
  const pierWood = new THREE.MeshStandardMaterial({ color: 0x8d6346, roughness: 0.85 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 9), pierWood);
  pier.position.set(98, 0.25, 58);
  pier.receiveShadow = true;
  scene.add(pier);

  // Pier wooden mooring bollards along edges
  const bollardGeo = new THREE.CylinderGeometry(0.2, 0.24, 1.35, 8);
  for (let bx = 84; bx <= 114; bx += 6) {
    for (const bz of [53.8, 62.2]) {
      const post = new THREE.Mesh(bollardGeo, pierWood);
      post.position.set(bx, 0.45, bz);
      scene.add(post);
    }
  }

  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 4.4); // Pointed bow
  hullShape.quadraticCurveTo(1.55, 2.2, 1.45, -3.4);
  hullShape.lineTo(-1.45, -3.4);
  hullShape.quadraticCurveTo(-1.55, 2.2, 0, 4.4);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.05,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  hullGeo.rotateX(Math.PI / 2);

  const boatHullMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff8f0,
    roughness: 0.18,
    metalness: 0.15,
    clearcoat: 1.0,
  });
  const boatGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x13263f,
    roughness: 0.08,
    metalness: 0.85,
  });
  const boatAccentMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.28 });

  const yachts: BuiltCityRefs['yachts'] = [];
  for (const [bx, bz, rot, phase] of [
    [108, 45, 0.25, 0.0],
    [114, 71, -0.35, 1.7],
    [106, -12, 0.12, 3.1],
    [118, 20, -0.18, 4.4],
  ]) {
    const boat = new THREE.Group();
    boat.position.set(bx, -0.15, bz);
    boat.rotation.y = rot;

    const hull = new THREE.Mesh(hullGeo, boatHullMat);
    hull.position.y = 0.55;
    boat.add(hull);

    // Sculpted teardrop flybridge cabin
    const cabin = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 1.9, 4, 12), boatGlassMat);
    cabin.rotation.x = Math.PI / 2;
    cabin.scale.set(1.05, 1, 0.58);
    cabin.position.set(0, 0.95, -0.45);
    boat.add(cabin);

    // Sleek TorusGeometry radar arch
    const radarArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.09, 8, 18, Math.PI),
      boatAccentMat,
    );
    radarArch.position.set(0, 1.05, -1.2);
    radarArch.rotation.x = -0.25;
    boat.add(radarArch);

    scene.add(boat);
    yachts.push({ group: boat, baseY: -0.15, phase });
  }

  // 9. Curved-Trunk Coconut Palms (TubeGeometry along sweeping 3D CatmullRomCurve3 + coconuts + 8 arched fronds!)
  const palmCoords: Array<[number, number]> = [];
  for (let z = -64; z <= 64; z += 16) {
    palmCoords.push([67.5, z]); // Ocean Drive beachside palms
    palmCoords.push([48.5, z]); // Ocean Drive hotel sidewalk palms
    if (Math.abs(z) > 10) {
      palmCoords.push([9.5, z]);
      palmCoords.push([-9.5, z]);
    }
  }
  for (let x = -50; x <= 50; x += 20) {
    palmCoords.push([x, 67.5]);
    palmCoords.push([x, -67.5]);
  }

  // Sweeping curved trunk curve (curves gracefully outward like authentic Miami coastal palms!)
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 2.7, 0.12),
    new THREE.Vector3(0.95, 5.6, 0.28),
    new THREE.Vector3(1.45, 8.4, 0.35),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, 0.22, 8, false);
  // Taper radius smoothly from sturdy base to slender crown
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const py = tPos.getY(i);
    const t = Math.max(0, Math.min(1, py / 8.4));
    const center = trunkCurve.getPoint(t);
    const taper = 1.35 - t * 0.65;
    tPos.setXYZ(
      i,
      center.x + (tPos.getX(i) - center.x) * taper,
      py,
      center.z + (tPos.getZ(i) - center.z) * taper,
    );
  }
  trunkGeo.computeVertexNormals();

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b674d, roughness: 0.88 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCoords.length);

  // Coconut clusters (3 coconuts at top of each curved palm trunk)
  const cocoGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78 });
  const cocoInst = new THREE.InstancedMesh(cocoGeo, cocoMat, palmCoords.length * 3);

  // Graceful arched palm frond blade
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.48, 1.3, 0, 3.55);
  frondShape.quadraticCurveTo(-0.48, 1.3, 0, 0);
  const singleFrondGeo = new THREE.ShapeGeometry(frondShape, 8);
  const fPos = singleFrondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const yDist = fPos.getY(i);
    const droop = -0.15 * yDist * yDist + 0.42 * yDist;
    fPos.setXYZ(i, fPos.getX(i), droop, yDist);
  }
  singleFrondGeo.computeVertexNormals();

  const frondsPerTree = 8;
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x34a062,
    roughness: 0.65,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const frondInst = new THREE.InstancedMesh(
    singleFrondGeo,
    frondMat,
    palmCoords.length * frondsPerTree,
  );

  const tint = new THREE.Color();
  const frondQuat = new THREE.Quaternion();
  const frondEuler = new THREE.Euler();
  const trunkTopLocal = trunkCurve.getPoint(1);
  let frondIdx = 0;
  let cocoIdx = 0;

  palmCoords.forEach(([px, pz], idx) => {
    const s = 0.88 + ((idx * 17) % 28) * 0.01;
    const yaw = (idx * 1.61) % (Math.PI * 2);
    _quat.setFromEuler(new THREE.Euler(0, yaw, 0));
    _scale.set(s, s, s);
    _mat4.compose(_v3A.set(px, 0, pz), _quat, _scale);
    trunkInst.setMatrixAt(idx, _mat4);

    // Exact curved-trunk crown anchor in world space
    const crownOffset = trunkTopLocal.clone().multiplyScalar(s).applyQuaternion(_quat);
    const topX = px + crownOffset.x;
    const topY = crownOffset.y;
    const topZ = pz + crownOffset.z;

    for (let c = 0; c < 3; c++) {
      const ca = yaw + (c / 3) * Math.PI * 2;
      _mat4.compose(
        _v3A.set(topX + Math.cos(ca) * 0.22 * s, topY - 0.16 * s, topZ + Math.sin(ca) * 0.22 * s),
        _quat,
        _scale,
      );
      cocoInst.setMatrixAt(cocoIdx++, _mat4);
    }

    for (let f = 0; f < frondsPerTree; f++) {
      const angle = yaw + (f / frondsPerTree) * Math.PI * 2 + (idx % 2) * 0.2;
      const pitch = 0.08 + (f % 2) * 0.2;
      frondEuler.set(pitch, angle, 0, 'YXZ');
      frondQuat.setFromEuler(frondEuler);
      _mat4.compose(_v3A.set(topX, topY, topZ), frondQuat, _scale);
      frondInst.setMatrixAt(frondIdx, _mat4);

      tint.setHSL(0.37 + (((idx + f) % 5) - 2) * 0.015, 0.56, 0.34 + (f % 2) * 0.05);
      frondInst.setColorAt(frondIdx, tint);
      frondIdx += 1;
    }
  });
  trunkInst.computeBoundingSphere();
  cocoInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  scene.add(trunkInst, cocoInst, frondInst);

  // 10. Mission Starter Beacons + Active Checkpoint Beacon
  const beaconGroup = new THREE.Group();
  scene.add(beaconGroup);

  const starterGeo = new THREE.CylinderGeometry(1.1, 1.1, 18, 16, 1, true);
  const starterMat = new THREE.MeshBasicMaterial({
    color: 0xffbe0b,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const starterBeacons: THREE.Mesh[] = [];
  for (const ms of MISSION_STARTERS) {
    const beam = new THREE.Mesh(starterGeo, starterMat);
    beam.position.set(ms.x, 9, ms.z);
    beaconGroup.add(beam);
    starterBeacons.push(beam);
  }

  const activeGeo = new THREE.CylinderGeometry(2.6, 2.6, 28, 18, 1, true);
  const activeMat = new THREE.MeshBasicMaterial({
    color: 0xff5a6e,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const activeBeaconMesh = new THREE.Mesh(activeGeo, activeMat);
  activeBeaconMesh.visible = false;
  beaconGroup.add(activeBeaconMesh);

  const ringGeo = new THREE.RingGeometry(2.8, 3.8, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const activeBeaconRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide }),
  );
  activeBeaconRing.visible = false;
  beaconGroup.add(activeBeaconRing);

  return {
    waterMesh,
    yachts,
    starterBeacons,
    activeBeaconMesh,
    activeBeaconRing,
  };
}
