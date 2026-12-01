import * as THREE from 'three';

export const TextureFactory = {
  createAsphaltTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#1b1d21';
    ctx.fillRect(0, 0, 512, 512);

    // Asphalt grain
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 20 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Cracks
    ctx.strokeStyle = 'rgba(8, 8, 10, 0.75)';
    ctx.lineWidth = 2;
    for (let c = 0; c < 6; c++) {
      ctx.beginPath();
      let x = Math.random() * 512;
      let y = Math.random() * 512;
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (Math.random() - 0.5) * 60;
        y += (Math.random() - 0.5) * 60;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Faded center dashed line
    ctx.fillStyle = 'rgba(180, 145, 55, 0.42)';
    ctx.fillRect(248, 24, 16, 170);
    ctx.fillRect(248, 280, 16, 170);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 12);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createSidewalkTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#2d3036';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 2000; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const v = 35 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = '#191b1f';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createBuildingTexture(hueShift = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const baseR = 36 + hueShift;
    const baseG = 34 + Math.floor(hueShift * 0.5);
    const baseB = 38;
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, 0, 512, 512);

    // Grime & concrete streaks
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(10, 10, 12, ${Math.random() * 0.22})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 24, 30 + Math.random() * 90);
    }

    // Windows grid (4x5)
    const cols = 4;
    const rows = 5;
    const padX = 28;
    const padY = 22;
    const winW = (512 - padX * (cols + 1)) / cols;
    const winH = (512 - padY * (rows + 1)) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = padX + c * (winW + padX);
        const y = padY + r * (winH + padY);
        const roll = Math.random();

        // Window frame
        ctx.fillStyle = '#121317';
        ctx.fillRect(x - 4, y - 4, winW + 8, winH + 8);

        if (roll < 0.14) {
          // Faint emergency/fire glow inside
          const grad = ctx.createLinearGradient(x, y, x, y + winH);
          grad.addColorStop(0, '#5c1914');
          grad.addColorStop(1, '#240b09');
          ctx.fillStyle = grad;
        } else if (roll < 0.25) {
          // Faint amber room
          ctx.fillStyle = '#3b2c1a';
        } else {
          // Dark / broken window
          ctx.fillStyle = '#090a0d';
        }
        ctx.fillRect(x, y, winW, winH);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createRustMetalTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#2c2f36';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = `rgba(${100 + Math.random() * 45}, ${42 + Math.random() * 25}, 22, ${0.15 + Math.random() * 0.25})`;
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 28, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },
};
