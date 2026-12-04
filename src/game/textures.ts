import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  artDecoFacadeMap: THREE.CanvasTexture;
  skyscraperFacadeMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  rampChevronMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Asphalt Road Texture (clean dark tarmac with double-gold centerline + dashed lane dividers)
  const [asphaltCanvas, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#252730';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 22);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 6})`;
    actx.fillRect(x, y, 2, 2);
  }
  // White curb shoulder lines
  actx.fillStyle = '#d9dce4';
  actx.fillRect(16, 0, 8, 512);
  actx.fillRect(488, 0, 8, 512);
  // Double amber-yellow centerline
  actx.fillStyle = '#f5b841';
  actx.fillRect(247, 0, 6, 512);
  actx.fillRect(259, 0, 6, 512);
  // Subtle dashed lane marks
  actx.fillStyle = 'rgba(235, 238, 245, 0.5)';
  for (let y = 16; y < 512; y += 64) {
    actx.fillRect(132, y, 5, 30);
    actx.fillRect(375, y, 5, 30);
  }
  const asphaltMap = finalizeTexture(asphaltCanvas, aniso, true, 1, 1);

  // 2. Asphalt micro-relief bump map
  const [bumpCanvas, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const v = 90 + Math.floor(Math.random() * 85);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltBump = finalizeTexture(bumpCanvas, aniso, false, 4, 4);

  // 3. Coastal Beach Sand Texture
  const [sandCanvas, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#ead1a6';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const shade = 212 + Math.floor(Math.random() * 34);
    sctx.fillStyle = `rgb(${shade},${shade - 22},${shade - 62})`;
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sandMap = finalizeTexture(sandCanvas, aniso, true, 8, 12);

  // 4. Sunlit Promenade Sidewalk Tile
  const [walkCanvas, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#d7cfc2';
  wctx.fillRect(0, 0, 256, 256);
  wctx.strokeStyle = '#bfb4a4';
  wctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    wctx.beginPath();
    wctx.moveTo(i, 0);
    wctx.lineTo(i, 256);
    wctx.stroke();
    wctx.beginPath();
    wctx.moveTo(0, i);
    wctx.lineTo(256, i);
    wctx.stroke();
  }
  const sidewalkMap = finalizeTexture(walkCanvas, aniso, true, 16, 16);

  // 5. Art Deco Pastel Hotel Window Facade (white base so material.color tints cleanly)
  const [decoCanvas, dctx] = makeCanvas(256, 256);
  dctx.fillStyle = '#f5f2ed';
  dctx.fillRect(0, 0, 256, 256);
  // Horizontal Art Deco architectural bands
  dctx.fillStyle = '#e4ddd4';
  for (let y = 0; y < 256; y += 64) {
    dctx.fillRect(0, y, 256, 8);
  }
  // Warm sunset-lit windows
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 14 + col * 60;
      const wy = 16 + row * 64;
      const lit = (row + col) % 3 !== 0;
      dctx.fillStyle = lit ? '#ffcf86' : '#324057';
      dctx.fillRect(wx, wy, 38, 34);
      dctx.strokeStyle = '#ffffff';
      dctx.lineWidth = 2;
      dctx.strokeRect(wx, wy, 38, 34);
    }
  }
  const artDecoFacadeMap = finalizeTexture(decoCanvas, aniso, true, 2, 2);

  // 6. Downtown Glass Skyscraper Curtain Wall
  const [skyCanvas, kctx] = makeCanvas(256, 256);
  kctx.fillStyle = '#25334a';
  kctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const x = 6 + col * 42;
      const y = 6 + row * 31;
      const hash = (row * 13 + col * 7) % 11;
      if (hash < 3) {
        kctx.fillStyle = '#ffd38a'; // Golden sunset reflection
      } else if (hash < 6) {
        kctx.fillStyle = '#5da9c8'; // Sky reflection
      } else {
        kctx.fillStyle = '#334866'; // Deep glass
      }
      kctx.fillRect(x, y, 34, 22);
    }
  }
  const skyscraperFacadeMap = finalizeTexture(skyCanvas, aniso, true, 2, 4);

  // 7. Shimmering Turquoise Ocean Water
  const [waterCanvas, watCtx] = makeCanvas(256, 256);
  watCtx.fillStyle = '#158fa0';
  watCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 14 + Math.random() * 34;
    watCtx.fillStyle =
      i % 4 === 0 ? 'rgba(255, 214, 165, 0.28)' : 'rgba(94, 234, 212, 0.22)';
    watCtx.fillRect(x, y, w, 3);
  }
  const waterMap = finalizeTexture(waterCanvas, aniso, true, 24, 24);

  // 8. Stunt Ramp Chevron Deck
  const [rampCanvas, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#242936';
  rctx.fillRect(0, 0, 256, 256);
  rctx.strokeStyle = '#ff9f1c';
  rctx.lineWidth = 18;
  for (let y = 40; y < 256; y += 72) {
    rctx.beginPath();
    rctx.moveTo(32, y + 32);
    rctx.lineTo(128, y - 16);
    rctx.lineTo(224, y + 32);
    rctx.stroke();
  }
  const rampChevronMap = finalizeTexture(rampCanvas, aniso, true, 1, 1);

  // 9. Soft Radial Contact Shadow Disc
  const [shadCanvas, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(8, 10, 18, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 10, 18, 0.34)');
  grad.addColorStop(1, 'rgba(8, 10, 18, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = finalizeTexture(shadCanvas, 1, true, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphaltMap,
    asphaltBump,
    sandMap,
    sidewalkMap,
    artDecoFacadeMap,
    skyscraperFacadeMap,
    waterMap,
    rampChevronMap,
    contactShadowMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      sandMap.dispose();
      sidewalkMap.dispose();
      artDecoFacadeMap.dispose();
      skyscraperFacadeMap.dispose();
      waterMap.dispose();
      rampChevronMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
