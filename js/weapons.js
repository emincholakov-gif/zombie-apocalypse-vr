import * as THREE from 'three';

export const WEAPON_CONFIGS = {
  pistol: {
    id: 'pistol',
    name: 'M9 TACTICAL',
    damage: 42,
    magSize: 15,
    fireRate: 0.22,
    reloadTime: 1.15,
    auto: false,
    recoilKick: 0.045,
    spread: 0.008,
  },
  rifle: {
    id: 'rifle',
    name: 'MK18 ASSAULT',
    damage: 28,
    magSize: 30,
    fireRate: 0.105,
    reloadTime: 1.5,
    auto: true,
    recoilKick: 0.032,
    spread: 0.016,
  },
};

export class WeaponManager {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    this.root = new THREE.Group();
    this.models = {};
    this.muzzleAnchor = new THREE.Object3D();

    this.currentId = 'pistol';
    this.state = {
      pistol: { ammo: WEAPON_CONFIGS.pistol.magSize },
      rifle: { ammo: WEAPON_CONFIGS.rifle.magSize },
    };

    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.recoilAmount = 0;
    this.muzzleFlashTimer = 0;

    this.tracers = [];
    this.sparks = [];

    this._buildModels();
    this.selectWeapon('pistol');
  }

  _buildModels() {
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e2229, metalness: 0.8, roughness: 0.3 });
    const darkPolymer = new THREE.MeshStandardMaterial({ color: 0x111317, metalness: 0.2, roughness: 0.75 });
    const accentRed = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // --- Pistol ---
    const pistol = new THREE.Group();
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.04, 0.21), gunMetal);
    pSlide.position.set(0, 0.035, -0.04);
    pistol.add(pSlide);

    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.048), darkPolymer);
    pGrip.position.set(0, -0.035, 0.035);
    pGrip.rotation.x = 0.22;
    pistol.add(pGrip);

    const pSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.01), accentRed);
    pSight.position.set(0, 0.059, -0.13);
    pistol.add(pSight);

    this.models.pistol = pistol;
    this.root.add(pistol);

    // --- Assault Rifle ---
    const rifle = new THREE.Group();
    const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.34), gunMetal);
    rBody.position.set(0, 0.02, -0.08);
    rifle.add(rBody);

    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8), gunMetal);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.028, -0.35);
    rifle.add(rBarrel);

    const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.042), darkPolymer);
    rGrip.position.set(0, -0.05, 0.03);
    rGrip.rotation.x = 0.24;
    rifle.add(rGrip);

    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.13, 0.055), darkPolymer);
    rMag.position.set(0, -0.075, -0.09);
    rMag.rotation.x = -0.15;
    rifle.add(rMag);

    const rStock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.075, 0.16), darkPolymer);
    rStock.position.set(0, 0.015, 0.15);
    rifle.add(rStock);

    const rOptic = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.05), darkPolymer);
    rOptic.position.set(0, 0.065, -0.04);
    rifle.add(rOptic);

    const rDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), accentRed);
    rDot.position.set(0, 0.066, -0.04);
    rifle.add(rDot);

    this.models.rifle = rifle;
    this.root.add(rifle);

    // Muzzle flash
    this.muzzleAnchor.position.set(0, 0.035, -0.18);
    this.root.add(this.muzzleAnchor);

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.muzzleMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), flashMat);
    this.muzzleMesh.scale.set(1, 1, 2.2);
    this.muzzleMesh.visible = false;
    this.muzzleAnchor.add(this.muzzleMesh);

    this.muzzleLight = new THREE.PointLight(0xff9e00, 0, 7);
    this.muzzleAnchor.add(this.muzzleLight);
  }

  attachToDesktopCamera(camera) {
    camera.add(this.root);
    this.root.position.set(0.22, -0.2, -0.42);
    this.root.rotation.set(0, 0, 0);
  }

  attachToVRController(controller) {
    controller.add(this.root);
    this.root.position.set(0, -0.02, -0.04);
    this.root.rotation.set(-0.22, 0, 0); // Natural pistol/rifle grip angle on Quest 3 Touch Plus
  }

  getConfig() {
    return WEAPON_CONFIGS[this.currentId];
  }

  getAmmo() {
    return this.state[this.currentId].ammo;
  }

  selectWeapon(id) {
    if (!WEAPON_CONFIGS[id]) return;
    if (this.isReloading) {
      this.isReloading = false;
      this.reloadTimer = 0;
    }
    this.currentId = id;
    this.models.pistol.visible = id === 'pistol';
    this.models.rifle.visible = id === 'rifle';
    this.muzzleAnchor.position.z = id === 'rifle' ? -0.49 : -0.17;
  }

  switchWeapon() {
    this.selectWeapon(this.currentId === 'pistol' ? 'rifle' : 'pistol');
  }

  resetAll() {
    this.state.pistol.ammo = WEAPON_CONFIGS.pistol.magSize;
    this.state.rifle.ammo = WEAPON_CONFIGS.rifle.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.recoilAmount = 0;
    this.selectWeapon('pistol');
  }

  startReload() {
    const cfg = this.getConfig();
    if (this.isReloading || this.getAmmo() >= cfg.magSize) return false;
    this.isReloading = true;
    this.reloadTimer = cfg.reloadTime;
    this.audio.playReload();
    return true;
  }

  /**
   * Attempts to fire. Returns hit info or null if cannot fire.
   */
  tryFire(rayOrigin, rayDir, zombieMeshes, envColliders) {
    const cfg = this.getConfig();
    if (this.isReloading || this.fireCooldown > 0) return null;

    if (this.state[this.currentId].ammo <= 0) {
      this.fireCooldown = 0.25;
      this.audio.playDryFire();
      this.startReload();
      return null;
    }

    this.state[this.currentId].ammo -= 1;
    this.fireCooldown = cfg.fireRate;
    this.recoilAmount = cfg.recoilKick;
    this.muzzleFlashTimer = 0.055;
    this.muzzleMesh.visible = true;
    this.muzzleMesh.rotation.z = Math.random() * Math.PI;
    this.muzzleLight.intensity = 6;

    this.audio.playGunshot(this.currentId);

    // Apply slight weapon spread
    const dir = rayDir.clone();
    dir.x += (Math.random() - 0.5) * cfg.spread;
    dir.y += (Math.random() - 0.5) * cfg.spread;
    dir.z += (Math.random() - 0.5) * cfg.spread;
    dir.normalize();

    const raycaster = new THREE.Raycaster(rayOrigin, dir, 0.1, 80);

    // Find closest environment obstacle distance
    let envDist = 80;
    const tmpPoint = new THREE.Vector3();
    for (const box of envColliders) {
      const hit = raycaster.ray.intersectBox(box, tmpPoint);
      if (hit) {
        const d = rayOrigin.distanceTo(hit);
        if (d < envDist) envDist = d;
      }
    }

    // Check zombies
    const hits = raycaster.intersectObjects(zombieMeshes, false);
    let endPoint = rayOrigin.clone().addScaledVector(dir, envDist);
    let hitResult = null;

    if (hits.length > 0 && hits[0].distance < envDist) {
      const h = hits[0];
      endPoint = h.point.clone();
      const isHeadshot = Boolean(h.object.userData.isHead);
      const damage = isHeadshot ? Math.round(cfg.damage * 2.5) : cfg.damage;
      hitResult = {
        zombie: h.object.userData.zombie,
        point: endPoint,
        isHeadshot,
        damage,
      };
    } else if (envDist < 80) {
      this._spawnSparks(endPoint, 0xfbbf24, 5);
    }

    // Visual tracer from muzzle world position to impact point
    const muzzleWorld = new THREE.Vector3();
    this.muzzleAnchor.getWorldPosition(muzzleWorld);
    this._spawnTracer(muzzleWorld, endPoint);

    // Auto-reload when mag hits 0
    if (this.state[this.currentId].ammo === 0) {
      setTimeout(() => {
        if (!this.isReloading && this.getAmmo() === 0) {
          this.startReload();
        }
      }, 180);
    }

    return hitResult || { missed: true };
  }

  _spawnTracer(start, end) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.75,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.055 });
  }

  _spawnSparks(pos, color, count) {
    const geo = new THREE.BoxGeometry(0.04, 0.04, 0.04);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          Math.random() * 3.5,
          (Math.random() - 0.5) * 4
        ),
        life: 0.28,
      });
    }
  }

  update(dt, isVR) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.state[this.currentId].ammo = this.getConfig().magSize;
      }
    }

    // Recoil & reload animation
    this.recoilAmount = THREE.MathUtils.lerp(this.recoilAmount, 0, Math.min(1, dt * 16));
    const basePos = isVR ? new THREE.Vector3(0, -0.02, -0.04) : new THREE.Vector3(0.22, -0.2, -0.42);
    const baseRotX = isVR ? -0.22 : 0;

    let reloadDrop = 0;
    let reloadTilt = 0;
    if (this.isReloading) {
      const cfg = this.getConfig();
      const t = 1 - this.reloadTimer / cfg.reloadTime;
      const curve = Math.sin(t * Math.PI);
      reloadDrop = -0.14 * curve;
      reloadTilt = -0.55 * curve;
    }

    this.root.position.set(
      basePos.x,
      basePos.y + reloadDrop + this.recoilAmount * 0.25,
      basePos.z + this.recoilAmount
    );
    this.root.rotation.x = baseRotX + this.recoilAmount * 2.4 + reloadTilt;

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }

    // Update sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.material.opacity = Math.max(0, s.life / 0.28);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.sparks.splice(i, 1);
      }
    }
  }
}
