import * as THREE from 'three';
import type { DynamicPropKind, VehicleKind } from './types';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  frontWheelPivots: THREE.Group[];
  wheelSuspensionPivots: THREE.Group[]; // [FL, FR, RL, RR]
  wheelBaseY: number;
  wheels: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  telegraphMat?: THREE.MeshStandardMaterial;
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  torsoGroup: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftCalf: THREE.Group;
  rightLeg: THREE.Group;
  rightCalf: THREE.Group;
  torsoMat: THREE.MeshStandardMaterial;
}

/**
 * Creates a contoured side-profile 2D shape for each automotive class.
 * Shape coordinates: X = length along vehicle (+X = front nose, -X = rear tail), Y = height.
 * Extruded along Z and rotated so +Z faces forward in Three.js vehicle space.
 */
function createCarBodyGeometry(kind: VehicleKind, width: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();

  if (kind === 'supercar') {
    // Low-slung aerodynamic Miami GT convertible with sloped nose, wheel arch cues & sculpted rear haunch
    s.moveTo(-2.15, 0.28);
    s.lineTo(-2.05, 0.24);
    s.lineTo(2.05, 0.22);
    s.quadraticCurveTo(2.28, 0.26, 2.26, 0.44); // Rounded low front splitter/nose
    s.bezierCurveTo(2.1, 0.64, 1.45, 0.72, 0.92, 0.78); // Sweeping sloped hood
    s.lineTo(0.45, 0.8); // Base of windshield
    s.lineTo(-0.68, 0.78); // Open convertible beltline
    s.quadraticCurveTo(-1.15, 0.88, -1.65, 0.84); // Sculpted rear engine haunch
    s.quadraticCurveTo(-2.12, 0.8, -2.18, 0.54); // Rear fascia
    s.closePath();
  } else if (kind === 'enforcer') {
    // Sloped armored tactical SUV silhouette
    s.moveTo(-2.3, 0.42);
    s.lineTo(2.28, 0.42);
    s.quadraticCurveTo(2.42, 0.5, 2.38, 0.86);
    s.lineTo(2.15, 1.15); // Heavy armored hood nose
    s.lineTo(1.1, 1.2); // Hood deck
    s.lineTo(0.68, 1.88); // Sloped armored windshield
    s.lineTo(-1.82, 1.86); // Roofline
    s.quadraticCurveTo(-2.22, 1.82, -2.28, 1.32); // Rear hatch
    s.lineTo(-2.32, 0.56);
    s.closePath();
  } else if (kind === 'muscle') {
    // Classic widebody coastal fastback coupe
    s.moveTo(-2.2, 0.3);
    s.lineTo(2.22, 0.28);
    s.quadraticCurveTo(2.36, 0.36, 2.32, 0.64);
    s.lineTo(2.16, 0.84); // Chiseled nose
    s.bezierCurveTo(1.65, 0.92, 1.15, 0.9, 0.72, 0.92); // Long muscle hood
    s.lineTo(0.24, 1.42); // Raked windshield
    s.lineTo(-0.74, 1.42); // Fastback roof
    s.bezierCurveTo(-1.35, 1.34, -1.78, 1.02, -2.16, 0.92); // Sweeping fastback rear slope
    s.quadraticCurveTo(-2.28, 0.74, -2.22, 0.36);
    s.closePath();
  } else {
    // Sleek modern grand tourer / VCPD interceptor / coastal sedan
    s.moveTo(-2.12, 0.3);
    s.lineTo(2.14, 0.28);
    s.quadraticCurveTo(2.28, 0.36, 2.24, 0.62);
    s.bezierCurveTo(1.92, 0.84, 1.35, 0.86, 0.8, 0.9); // Curved aerodynamic hood
    s.lineTo(0.28, 1.42); // Curved A-pillar
    s.quadraticCurveTo(-0.25, 1.5, -0.82, 1.42); // Arched greenhouse roof
    s.lineTo(-1.5, 0.94); // Swept C-pillar
    s.quadraticCurveTo(-2.05, 0.9, -2.14, 0.68); // Contoured trunk
    s.closePath();
  }

  const extrudeDepth = Math.max(1.2, width - 0.26);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.11,
    bevelSegments: 4,
    curveSegments: 10,
  });
  // Center along Z, then rotate -PI/2 around Y so shape +X maps to Three.js +Z (front)
  geo.translate(0, 0, -extrudeDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a real sculpted 3D wheel: rounded TorusGeometry rubber tire, deep dish alloy rim,
 * 5 alloy spokes, brake disc, and glowing crimson brake caliper.
 */
function buildSculptedWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  caliperMat: THREE.Material,
): THREE.Group {
  const wheelGroup = new THREE.Group();
  const tubeR = radius * 0.32;
  const majorR = radius - tubeR;

  // Rounded torus tire sidewall (rotated so axle is along X)
  const torusGeo = new THREE.TorusGeometry(majorR, tubeR, 12, 22);
  torusGeo.rotateY(Math.PI / 2);
  torusGeo.scale(width / (tubeR * 2.1), 1, 1);
  const tireTorus = new THREE.Mesh(torusGeo, tireMat);
  wheelGroup.add(tireTorus);

  // Inner cylindrical tread core so tire looks solid from every angle
  const coreGeo = new THREE.CylinderGeometry(majorR + tubeR * 0.65, majorR + tubeR * 0.65, width * 0.72, 18);
  coreGeo.rotateZ(Math.PI / 2);
  const core = new THREE.Mesh(coreGeo, tireMat);
  wheelGroup.add(core);

  // Concave metallic alloy rim barrel
  const rimR = majorR * 0.88;
  const rimBarrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.84, 16);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const rimBarrel = new THREE.Mesh(rimBarrelGeo, rimMat);
  wheelGroup.add(rimBarrel);

  // 5-Spoke Sculpted Alloy Star (on both outer faces so wheels look sharp from left or right)
  const spokeGeo = new THREE.CapsuleGeometry(radius * 0.055, rimR * 0.85, 3, 6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = a;
    spoke.position.set(0, Math.cos(a) * rimR * 0.36, Math.sin(a) * rimR * 0.36);
    spoke.scale.set(width * 2.1, 1, 1);
    wheelGroup.add(spoke);
  }

  // Center Hub Cap + Red Performance Brake Caliper accent
  const hubGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width * 0.96, 12);
  hubGeo.rotateZ(Math.PI / 2);
  wheelGroup.add(new THREE.Mesh(hubGeo, caliperMat));

  return wheelGroup;
}

/**
 * Builds a real sculpted, contoured 3D vehicle using beveled ExtrudeGeometry silhouettes,
 * curved wrap-around windshields, sculpted bucket seats & torus steering wheel,
 * chrome exhaust pipes, arched wheel flares, and independent suspension wheel pivots.
 */
export function buildVehicleRig(
  kind: VehicleKind,
  color: number,
  accentColor: number,
  contactShadowMap: THREE.CanvasTexture,
  castShadow: boolean,
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isEnforcer = kind === 'enforcer';
  const isSupercar = kind === 'supercar' || kind === 'interceptor';
  const isPolice = kind === 'patrol' || kind === 'interceptor' || kind === 'enforcer';

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color,
    roughness: isEnforcer ? 0.52 : 0.16,
    metalness: isEnforcer ? 0.28 : 0.72,
    clearcoat: isEnforcer ? 0.25 : 1.0,
    clearcoatRoughness: 0.08,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.28,
    metalness: 0.45,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.14,
    metalness: 0.94,
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x161922,
    roughness: 0.65,
    metalness: 0.25,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x18253d,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe4a1,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2e4c,
    emissive: 0xff1e42,
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });

  const bodyW = isEnforcer ? 2.26 : isSupercar ? 2.08 : 1.98;
  const bodyL = isEnforcer ? 4.72 : isSupercar ? 4.46 : 4.35;

  // 1. Primary Sculpted Curved Beveled Car Body (ExtrudeGeometry)
  const bodyGeo = createCarBodyGeometry(kind, bodyW);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMaterial);
  bodyMesh.castShadow = castShadow;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // 2. Sculpted Front Grille, Rounded Bumper Lip & Rear Diffuser
  const diffuser = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.12, bodyW * 0.74, 4, 8),
    darkCarbonMat,
  );
  diffuser.rotation.z = Math.PI / 2;
  diffuser.position.set(0, isEnforcer ? 0.44 : 0.26, -bodyL * 0.47);
  bodyGroup.add(diffuser);

  const frontGrille = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.11, bodyW * 0.56, 4, 8),
    darkCarbonMat,
  );
  frontGrille.rotation.z = Math.PI / 2;
  frontGrille.position.set(0, isEnforcer ? 0.72 : 0.44, bodyL * 0.49);
  bodyGroup.add(frontGrille);

  // 3. Curved Wrap-Around Tinted Windshield & Cabin Detailing
  if (kind === 'supercar') {
    // Curved panoramic convertible windshield arc
    const wsArc = new THREE.CylinderGeometry(
      bodyW * 0.56,
      bodyW * 0.58,
      0.56,
      16,
      1,
      true,
      -Math.PI * 0.34,
      Math.PI * 0.68,
    );
    const wsMesh = new THREE.Mesh(wsArc, glassMat);
    wsMesh.position.set(0, 0.94, 0.1);
    wsMesh.rotation.x = -0.58;
    bodyGroup.add(wsMesh);

    // Recessed Leather Convertible Interior + Contoured Sport Bucket Seats + Torus Steering Wheel
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b1f2b, roughness: 0.72 });
    const tub = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyW * 0.42, bodyW * 0.42, 0.16, 16),
      darkCarbonMat,
    );
    tub.scale.set(1, 1, 1.2);
    tub.position.set(0, 0.78, -0.18);
    bodyGroup.add(tub);

    for (const sx of [-0.38, 0.38]) {
      const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.32, 4, 10), leatherMat);
      seatBack.position.set(sx, 0.98, -0.52);
      seatBack.rotation.x = -0.22;
      seatBack.scale.set(1.15, 1, 0.55);
      bodyGroup.add(seatBack);

      const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), leatherMat);
      headrest.position.set(sx, 1.24, -0.6);
      headrest.scale.set(1.1, 1.15, 0.75);
      bodyGroup.add(headrest);
    }

    // Torus Steering Wheel on driver side (+X left-hand drive in +Z forward space -> x = +0.36)
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), darkCarbonMat);
    steerWheel.position.set(0.36, 0.98, 0.24);
    steerWheel.rotation.x = 0.45;
    bodyGroup.add(steerWheel);

    // Sculpted Curved Aerodynamic Rear GT Wing
    const wingShape = new THREE.Shape();
    wingShape.moveTo(-bodyW * 0.48, 0);
    wingShape.quadraticCurveTo(0, 0.14, bodyW * 0.48, 0);
    wingShape.lineTo(bodyW * 0.46, -0.06);
    wingShape.quadraticCurveTo(0, 0.06, -bodyW * 0.46, -0.06);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    wingGeo.translate(0, 0, -0.15);
    const wingMesh = new THREE.Mesh(wingGeo, darkCarbonMat);
    wingMesh.position.set(0, 1.12, -1.94);
    bodyGroup.add(wingMesh);

    for (const sx of [-0.58, 0.58]) {
      const pylon = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.26, 3, 6), darkCarbonMat);
      pylon.position.set(sx, 0.96, -1.92);
      pylon.rotation.x = 0.25;
      bodyGroup.add(pylon);
    }
  } else {
    // Sleek recessed curved windshield & side window bands for closed coupes / SUVs / police
    const glassY = isEnforcer ? 1.54 : 1.18;
    const glassZ = isEnforcer ? 0.9 : 0.54;
    const ws = new THREE.Mesh(
      new THREE.CylinderGeometry(
        bodyW * 0.52,
        bodyW * 0.56,
        isEnforcer ? 0.68 : 0.62,
        16,
        1,
        true,
        -Math.PI * 0.32,
        Math.PI * 0.64,
      ),
      glassMat,
    );
    ws.position.set(0, glassY, glassZ - 0.52);
    ws.rotation.x = isEnforcer ? -0.35 : -0.68;
    bodyGroup.add(ws);

    // Side tinted cabin windows (curved rounded capsules flush with roofline)
    for (const sx of [-bodyW * 0.47, bodyW * 0.47]) {
      const sideWin = new THREE.Mesh(
        new THREE.CapsuleGeometry(isEnforcer ? 0.22 : 0.16, isEnforcer ? 1.85 : 1.15, 4, 8),
        glassMat,
      );
      sideWin.rotation.x = Math.PI / 2;
      sideWin.position.set(sx, isEnforcer ? 1.52 : 1.16, isEnforcer ? -0.45 : -0.32);
      sideWin.scale.set(0.28, 1, 1);
      bodyGroup.add(sideWin);
    }

    // Police contrasting white door panels / roof stripe
    if (isPolice && !isEnforcer) {
      const doorBand = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.22, 1.3, 4, 8),
        trimMat,
      );
      doorBand.rotation.x = Math.PI / 2;
      doorBand.position.set(0, 0.72, -0.15);
      doorBand.scale.set(bodyW * 2.28, 1, 1);
      bodyGroup.add(doorBand);
    }

    // Muscle hood power-scoop
    if (kind === 'muscle') {
      const scoop = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.78, 4, 8), trimMat);
      scoop.rotation.x = Math.PI / 2;
      scoop.position.set(0, 0.96, 1.15);
      scoop.scale.set(1.6, 0.55, 1);
      bodyGroup.add(scoop);
    }
  }

  // 4. Sculpted Side Wing Mirrors
  for (const sx of [-bodyW * 0.53, bodyW * 0.53]) {
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), paintMaterial);
    mirror.scale.set(1.3, 0.7, 0.9);
    mirror.position.set(sx, isEnforcer ? 1.24 : 0.92, 0.58);
    bodyGroup.add(mirror);
  }

  // 5. Sculpted Oval Headlights, Sleek Glowing LED Taillight Bar & Twin Chrome Exhausts
  const frontFasciaZ = isEnforcer ? 2.44 : kind === 'muscle' ? 2.38 : isSupercar ? 2.31 : 2.29;
  const rearFasciaZ = isEnforcer ? -2.38 : kind === 'muscle' ? -2.31 : isSupercar ? -2.26 : -2.23;

  for (const sx of [-bodyW * 0.34, bodyW * 0.34]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), headlightMat);
    hl.scale.set(1.45, 0.65, 0.55);
    hl.position.set(sx, isEnforcer ? 0.94 : 0.54, frontFasciaZ);
    bodyGroup.add(hl);

    // Chrome dual exhaust tailpipes extending cleanly past rear diffuser
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.38, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(sx * 0.65, isEnforcer ? 0.44 : 0.32, rearFasciaZ - 0.06);
    bodyGroup.add(exhaust);
  }

  const tailCapsule = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.068, bodyW * 0.68, 4, 8),
    taillightMat,
  );
  tailCapsule.rotation.z = Math.PI / 2;
  tailCapsule.position.set(0, isEnforcer ? 0.94 : 0.64, rearFasciaZ - 0.03);
  bodyGroup.add(tailCapsule);

  // 6. Enforcer Tubular Steel Bullbar & Amber Windup Telegraph Strobe
  let telegraphMat: THREE.MeshStandardMaterial | undefined;
  if (isEnforcer) {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.5, 2.48),
      new THREE.Vector3(-0.82, 1.06, 2.52),
      new THREE.Vector3(0.82, 1.06, 2.52),
      new THREE.Vector3(0.92, 0.5, 2.48),
    ]);
    const bullbar = new THREE.Mesh(
      new THREE.TubeGeometry(barCurve, 16, 0.065, 8, false),
      darkCarbonMat,
    );
    bodyGroup.add(bullbar);

    telegraphMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff6b00,
      emissiveIntensity: 0.3,
      roughness: 0.2,
    });
    const teleBar = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.065, 1.25, 4, 8),
      telegraphMat,
    );
    teleBar.rotation.z = Math.PI / 2;
    teleBar.position.set(0, 1.12, 2.5);
    bodyGroup.add(teleBar);
  }

  // 7. Streamlined Police Roof Lightbar
  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;
  if (isPolice) {
    const barY = isEnforcer ? 1.98 : 1.54;
    const barZ = isEnforcer ? 0.1 : -0.18;

    sirenRed = new THREE.MeshStandardMaterial({
      color: 0xff2a4b,
      emissive: 0xff1a3c,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    sirenBlue = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const podGeo = new THREE.CapsuleGeometry(0.075, 0.42, 4, 8);
    podGeo.rotateZ(Math.PI / 2);

    const redPod = new THREE.Mesh(podGeo, sirenRed);
    redPod.position.set(-0.32, barY, barZ);
    bodyGroup.add(redPod);

    const bluePod = new THREE.Mesh(podGeo, sirenBlue);
    bluePod.position.set(0.32, barY, barZ);
    bodyGroup.add(bluePod);
  }

  // 8. Twin Nitro Exhaust Plasma Cones
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.14, 0.92, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38f2ff,
    transparent: true,
    opacity: 0.88,
  });
  for (const sx of [-bodyW * 0.22, bodyW * 0.22]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, isEnforcer ? 0.42 : 0.28, -bodyL * 0.5 - 0.42);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // 9. Four Sculpted 3D Spoked Alloy Wheels with Independent Suspension Travel Pivots
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.86, metalness: 0.06 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.3, metalness: 0.5 });
  const wheelR = isEnforcer ? 0.48 : 0.37;
  const wheelW = isEnforcer ? 0.34 : 0.29;

  const frontWheelPivots: THREE.Group[] = [];
  const wheelSuspensionPivots: THREE.Group[] = [];
  const wheels: THREE.Group[] = [];
  const wheelZFront = bodyL * 0.31;
  const wheelZRear = -bodyL * 0.31;
  const wheelX = bodyW * 0.48;

  const wheelCoords: Array<[number, number, boolean]> = [
    [-wheelX, wheelZFront, true], // FL
    [wheelX, wheelZFront, true], // FR
    [-wheelX, wheelZRear, false], // RL
    [wheelX, wheelZRear, false], // RR
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const suspPivot = new THREE.Group();
    suspPivot.position.set(wx, wheelR, wz);

    const steerPivot = new THREE.Group();
    const spinGroup = buildSculptedWheel(wheelR, wheelW, tireMat, chromeMat, caliperMat);
    steerPivot.add(spinGroup);
    suspPivot.add(steerPivot);
    root.add(suspPivot);

    wheelSuspensionPivots.push(suspPivot);
    wheels.push(spinGroup);
    if (isFront) frontWheelPivots.push(steerPivot);
  }

  // 10. Grounded Soft Radial Contact Shadow Disc
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(bodyW * 1.48, bodyL * 1.24),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  return {
    root,
    bodyGroup,
    paintMaterial,
    frontWheelPivots,
    wheelSuspensionPivots,
    wheelBaseY: wheelR,
    wheels,
    nitroFlames,
    sirenRed,
    sirenBlue,
    telegraphMat,
  };
}

/**
 * Sculpted anatomical 3D human protagonist built entirely from curved Sphere, Capsule,
 * Lathe, and Cylinder geometries (zero blocky cube limbs!) with articulated knees & elbows.
 */
export function buildCharacterRig(
  contactShadowMap: THREE.CanvasTexture,
  castShadow: boolean,
): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.62, metalness: 0.04 });
  const torsoMat = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.48, metalness: 0.08 });
  const teeMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.58, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1d2638, roughness: 0.76, metalness: 0.05 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2a1f1b, roughness: 0.45, metalness: 0.35 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x211814, roughness: 0.75 });
  const shadesMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1322,
    roughness: 0.08,
    metalness: 0.9,
    clearcoat: 1.0,
  });

  const torsoGroup = new THREE.Group();
  body.add(torsoGroup);

  // Sculpted LatheGeometry athletic tapered torso (waist -> chest -> shoulders)
  const torsoProfile = [
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.165, 0.24),
    new THREE.Vector2(0.22, 0.5),
    new THREE.Vector2(0.23, 0.62),
    new THREE.Vector2(0.12, 0.68),
    new THREE.Vector2(0.0, 0.68),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 16);
  torsoGeo.scale(1.12, 1.0, 0.72);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.position.y = 0.88;
  torsoMesh.castShadow = castShadow;
  torsoGroup.add(torsoMesh);

  // Sculpted white tee front panel + leather belt
  const frontTee = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.44, 4, 10), teeMat);
  frontTee.position.set(0, 1.2, 0.1);
  frontTee.scale.set(1.05, 1, 0.6);
  torsoGroup.add(frontTee);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.032, 8, 18), beltMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.08, 0.74, 1);
  belt.position.y = 0.9;
  torsoGroup.add(belt);

  // Pelvis / Hips smooth bridge
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), pantsMat);
  pelvis.scale.set(1.08, 0.78, 0.78);
  pelvis.position.y = 0.84;
  torsoGroup.add(pelvis);

  // Neck + Smooth Sculpted Head + Swept Hair + Curved Aviator Shades
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 12), skinMat);
  neck.position.y = 1.58;
  torsoGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 1.76;
  head.castShadow = castShadow;
  torsoGroup.add(head);

  // Sculpted hair cap + swept top volume
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.162, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.scale.set(0.96, 1.05, 1.04);
  hairCap.position.set(0, 1.79, -0.02);
  hairCap.rotation.x = -0.18;
  torsoGroup.add(hairCap);

  const shades = new THREE.Mesh(
    new THREE.CylinderGeometry(0.152, 0.152, 0.062, 14, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
    shadesMat,
  );
  shades.position.set(0, 1.77, 0.015);
  torsoGroup.add(shades);

  // Articulated 2-Segment Organic Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  const makeArm = (xPos: number) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(xPos, 1.47, 0);

    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), torsoMat);
    shoulderPivot.add(shoulderJoint);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.22, 4, 10), torsoMat);
    upperArm.position.y = -0.16;
    upperArm.castShadow = castShadow;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.32;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.2, 4, 10), skinMat);
    forearm.position.y = -0.14;
    forearm.castShadow = castShadow;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    hand.position.y = -0.28;
    elbowPivot.add(forearm, hand);
    shoulderPivot.add(elbowPivot);

    return { shoulderPivot, elbowPivot };
  };

  const leftA = makeArm(-0.245);
  const rightA = makeArm(0.245);
  torsoGroup.add(leftA.shoulderPivot, rightA.shoulderPivot);

  // Articulated 2-Segment Organic Legs (Hip -> Thigh -> Knee -> Calf -> Rounded Sneaker)
  const makeLeg = (xPos: number) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(xPos, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.28, 4, 10), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = castShadow;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.4;
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 4, 10), pantsMat);
    calf.position.y = -0.19;
    calf.castShadow = castShadow;

    const sneaker = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 4, 10), teeMat);
    sneaker.rotation.x = Math.PI / 2;
    sneaker.scale.set(1.05, 1.0, 0.82);
    sneaker.position.set(0, -0.39, 0.055);
    kneePivot.add(calf, sneaker);
    hipPivot.add(kneePivot);

    return { hipPivot, kneePivot };
  };

  const leftL = makeLeg(-0.125);
  const rightL = makeLeg(0.125);
  body.add(leftL.hipPivot, rightL.hipPivot);

  // Soft Grounded Contact Shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.54, 18),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  return {
    root,
    body,
    torsoGroup,
    leftArm: leftA.shoulderPivot,
    leftForearm: leftA.elbowPivot,
    rightArm: rightA.shoulderPivot,
    rightForearm: rightA.elbowPivot,
    leftLeg: leftL.hipPivot,
    leftCalf: leftL.kneePivot,
    rightLeg: rightL.hipPivot,
    rightCalf: rightL.kneePivot,
    torsoMat,
  };
}

/**
 * Builds sculpted real 3D meshes for interactive dynamic physics props
 * (LatheGeometry hydrants, tapered traffic cones, scalloped beach umbrellas,
 * curved gooseneck streetlamps, and curved oak harbor barrels).
 */
export function buildDynamicPropMesh(
  kind: DynamicPropKind,
  color: number,
  castShadow: boolean,
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'hydrant') {
    const redMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.45 });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ee, roughness: 0.25, metalness: 0.8 });
    const profile = [
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.24, 0.1),
      new THREE.Vector2(0.18, 0.14),
      new THREE.Vector2(0.17, 0.72),
      new THREE.Vector2(0.23, 0.78),
      new THREE.Vector2(0.19, 0.88),
      new THREE.Vector2(0.1, 1.0),
      new THREE.Vector2(0.06, 1.08),
      new THREE.Vector2(0.0, 1.08),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), redMat);
    body.castShadow = castShadow;
    group.add(body);

    const sideNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.52, 10), silverMat);
    sideNozzle.rotation.z = Math.PI / 2;
    sideNozzle.position.y = 0.56;
    group.add(sideNozzle);
    return group;
  }

  if (kind === 'cone') {
    const orangeMat = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.08 });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x334155,
      emissiveIntensity: 0.2,
      roughness: 0.3,
    });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.85 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.07, 8), baseMat);
    base.position.y = 0.035;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.78, 12), orangeMat);
    cone.position.y = 0.44;
    cone.castShadow = castShadow;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.14, 0.16, 12), whiteMat);
    band.position.y = 0.54;
    group.add(base, cone, band);
    return group;
  }

  if (kind === 'umbrella') {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.75 });
    const canopyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xfff8f0,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.35, 8), poleMat);
    pole.position.y = 1.18;
    pole.castShadow = castShadow;
    group.add(pole);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.52, 12, 1, true), canopyMat);
    canopy.position.y = 2.22;
    canopy.castShadow = castShadow;
    group.add(canopy);

    // Inner cream canopy trim ring + finial
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), stripeMat);
    finial.position.y = 2.5;
    group.add(finial);
    return group;
  }

  if (kind === 'lamp') {
    const metalMat = new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.72 });
    const globeMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });

    // Fluted cast-iron base
    const basePts = [
      new THREE.Vector2(0.26, 0),
      new THREE.Vector2(0.24, 0.25),
      new THREE.Vector2(0.14, 0.7),
      new THREE.Vector2(0.09, 1.1),
    ];
    const baseMesh = new THREE.Mesh(new THREE.LatheGeometry(basePts, 10), metalMat);
    group.add(baseMesh);

    // Graceful curved gooseneck arch tube
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.9, 0),
      new THREE.Vector3(0, 4.2, 0),
      new THREE.Vector3(0.35, 5.15, 0),
      new THREE.Vector3(1.05, 5.25, 0),
      new THREE.Vector3(1.25, 4.95, 0),
    ]);
    const neckTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.075, 8, false), metalMat);
    neckTube.castShadow = castShadow;
    group.add(neckTube);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.18, 12), metalMat);
    shade.position.set(1.25, 4.92, 0);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), globeMat);
    globe.position.set(1.25, 4.76, 0);
    group.add(shade, globe);
    return group;
  }

  // Harbor oak barrel (curved LatheGeometry instead of blocky crate!)
  const woodMat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05 });
  const hoopMat = new THREE.MeshStandardMaterial({ color: 0x262b38, roughness: 0.4, metalness: 0.75 });
  const barrelPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.4, 0.0),
    new THREE.Vector2(0.49, 0.35),
    new THREE.Vector2(0.51, 0.6),
    new THREE.Vector2(0.49, 0.85),
    new THREE.Vector2(0.4, 1.18),
    new THREE.Vector2(0.0, 1.18),
  ];
  const barrel = new THREE.Mesh(new THREE.LatheGeometry(barrelPts, 14), woodMat);
  barrel.castShadow = castShadow;
  group.add(barrel);

  for (const hy of [0.24, 0.94]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.028, 6, 16), hoopMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    group.add(hoop);
  }
  return group;
}
