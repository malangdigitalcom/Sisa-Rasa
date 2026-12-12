import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTileTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ddd3c6';
  ctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const size = 512 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = (x + y) % 2 === 0 ? '#e6ded2' : '#ded4c5';
      ctx.fillStyle = shade;
      ctx.fillRect(x * size + 4, y * size + 4, size - 8, size - 8);

      // Subtle stone flecks
      for (let i = 0; i < 18; i++) {
        const fx = x * size + 8 + ((i * 37 + x * 19) % (size - 16));
        const fy = y * size + 8 + ((i * 53 + y * 29) % (size - 16));
        ctx.fillStyle = i % 2 === 0 ? 'rgba(130,115,98,0.14)' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(fx, fy, 3, 3);
      }
    }
  }

  ctx.strokeStyle = '#b9ae9f';
  ctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    const p = i * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy, 4, 4);
}

export function createSubwayTileTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfd8d1';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const w = 512 / cols;
  const h = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : w / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * w + offset;
      const y = r * h;
      const tone = (r + c) % 3 === 0 ? '#eef3ee' : '#e4ece6';
      ctx.fillStyle = tone;
      ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    }
  }

  return finalizeColorTexture(canvas, anisotropy, 3, 2);
}

export function createWoodGrainTexture(anisotropy: number, dark = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = dark ? '#7d5434' : '#b78252';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 65; i++) {
    const y = (i / 65) * 512;
    ctx.strokeStyle = dark
      ? i % 2 === 0
        ? 'rgba(54, 32, 16, 0.25)'
        : 'rgba(155, 110, 72, 0.16)'
      : i % 2 === 0
        ? 'rgba(110, 68, 35, 0.22)'
        : 'rgba(225, 180, 130, 0.16)';
    ctx.lineWidth = 2 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + ((i % 5) - 2) * 3, 340, y - ((i % 4) - 1.5) * 3, 512, y);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}

export function createTerrazzoTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1ede6';
  ctx.fillRect(0, 0, 512, 512);

  const chipColors = ['#c9b9a6', '#8d9b87', '#d8a48f', '#6b705c', '#e0d6c8'];
  for (let i = 0; i < 260; i++) {
    const x = ((i * 73 + 19) % 500) + 6;
    const y = ((i * 137 + 41) % 500) + 6;
    const r = 2 + (i % 5);
    ctx.fillStyle = chipColors[i % chipColors.length];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + r, y + (i % 3));
    ctx.lineTo(x + r * 0.4, y + r * 1.1);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTexture(canvas, anisotropy, 2, 2);
}

export function createChalkboardTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#24302b';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(245, 240, 225, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, 480, 288);

  ctx.fillStyle = '#f5f1e6';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAPUR SISARASA', 256, 76);

  ctx.fillStyle = '#8fd3a8';
  ctx.font = '600 20px sans-serif';
  ctx.fillText('Masak Cepat · Anti Mubazir', 256, 114);

  ctx.fillStyle = 'rgba(245, 241, 230, 0.85)';
  ctx.font = '18px sans-serif';
  ctx.fillText('1. Buka kulkas & pilih bahan', 256, 174);
  ctx.fillText('2. Cek rekomendasi menu', 256, 212);
  ctx.fillText('3. Masak langsung di wajan', 256, 250);

  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}
