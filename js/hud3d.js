import * as THREE from 'three';

export class VRHud {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 280;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: true,
    });
    this.wristPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.13), mat);
    this.wristPanel.position.set(0, 0.08, -0.02);
    this.wristPanel.rotation.set(-0.55, 0.25, 0);
    this.wristPanel.visible = false;

    // Floating 3D status banner (for Wave / Game Over in VR)
    this.bannerCanvas = document.createElement('canvas');
    this.bannerCanvas.width = 640;
    this.bannerCanvas.height = 220;
    this.bannerCtx = this.bannerCanvas.getContext('2d');
    this.bannerTex = new THREE.CanvasTexture(this.bannerCanvas);
    this.bannerTex.colorSpace = THREE.SRGBColorSpace;

    this.bannerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.52),
      new THREE.MeshBasicMaterial({ map: this.bannerTex, transparent: true, depthTest: false })
    );
    this.bannerMesh.position.set(0, 1.85, -2.4);
    this.bannerMesh.visible = false;
    this.bannerTimer = 0;

    this.lastKey = '';
  }

  attachToLeftController(controller) {
    controller.add(this.wristPanel);
  }

  attachToRig(rig) {
    rig.add(this.bannerMesh);
  }

  setVRVisible(visible) {
    this.wristPanel.visible = visible;
    if (!visible) this.bannerMesh.visible = false;
  }

  updateStats({ health, maxHealth, ammo, magSize, weaponName, isReloading, wave, remaining, score, mode }) {
    const key = `${health}|${ammo}|${weaponName}|${isReloading}|${wave}|${remaining}|${score}|${mode}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark tactical panel
    ctx.fillStyle = 'rgba(10, 11, 16, 0.9)';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 16);
    ctx.fill();
    ctx.stroke();

    // Top row: Wave / Left / Score
    ctx.fillStyle = '#9ca3af';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`WAVE ${wave}`, 24, 38);
    ctx.fillText(`HOSTILES: ${remaining}`, 165, 38);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(`SCORE: ${score}`, 345, 38);

    // Health bar
    const hpPct = Math.max(0, Math.min(1, health / maxHealth));
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(24, 58, w - 48, 28);
    ctx.fillStyle = hpPct > 0.35 ? '#dc2626' : '#f97316';
    ctx.fillRect(24, 58, (w - 48) * hpPct, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(mode === 'practice' ? `VITALS: PRACTICE (GOD)` : `HP: ${Math.ceil(health)} / ${maxHealth}`, 34, 79);

    // Weapon & Ammo
    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(weaponName, 24, 134);

    ctx.fillStyle = isReloading ? '#fbbf24' : '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(isReloading ? 'RELOADING...' : `${ammo} / ${magSize}`, 24, 200);

    // VR Controls hint
    ctx.fillStyle = '#9ca3af';
    ctx.font = '17px sans-serif';
    ctx.fillText('R-Trigger: Shoot  |  R-Grip/A: Reload  |  B/L-Grip: Swap', 24, 248);

    this.texture.needsUpdate = true;
  }

  showBanner(title, subtitle, duration = 3.0) {
    const ctx = this.bannerCtx;
    const w = this.bannerCanvas.width;
    const h = this.bannerCanvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(15, 10, 12, 0.88)';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(title, w / 2, 95);

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(subtitle, w / 2, 155);
    ctx.textAlign = 'left';

    this.bannerTex.needsUpdate = true;
    this.bannerMesh.visible = true;
    this.bannerTimer = duration;
  }

  update(dt) {
    if (this.bannerMesh.visible && this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerMesh.visible = false;
      }
    }
  }
}
