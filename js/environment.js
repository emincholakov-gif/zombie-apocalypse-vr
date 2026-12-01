import * as THREE from 'three';
import { TextureFactory } from './textures.js';

export class EnvironmentBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.flickerLights = [];
    this.fireParticles = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.spawnPoints = [
      new THREE.Vector3(-24, 0, -24),
      new THREE.Vector3(0, 0, -28),
      new THREE.Vector3(24, 0, -24),
      new THREE.Vector3(-28, 0, 0),
      new THREE.Vector3(28, 0, 0),
      new THREE.Vector3(-24, 0, 24),
      new THREE.Vector3(0, 0, 28),
      new THREE.Vector3(24, 0, 24),
    ];

    this.arenaBounds = 29;
  }

  build(quality = 'high') {
    this._setupSkyAndLighting(quality);
    this._buildGround();
    this._buildBuildings();
    this._buildStreetLights();
    this._buildBrokenCars();
    this._buildBarricadesAndDebris();
  }

  _setupSkyAndLighting(quality) {
    this.scene.background = new THREE.Color(0x08090d);
    this.scene.fog = new THREE.FogExp2(0x090a0f, 0.034);

    // Subtle cold moonlight + hemisphere ambient
    const hemi = new THREE.HemisphereLight(0x3a4659, 0x161214, 0.75);
    this.group.add(hemi);

    const moonLight = new THREE.DirectionalLight(0x7d92b5, 0.85);
    moonLight.position.set(18, 32, -16);
    if (quality === 'high') {
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(1024, 1024);
      moonLight.shadow.camera.near = 5;
      moonLight.shadow.camera.far = 80;
      const d = 32;
      moonLight.shadow.camera.left = -d;
      moonLight.shadow.camera.right = d;
      moonLight.shadow.camera.top = d;
      moonLight.shadow.camera.bottom = -d;
    }
    this.group.add(moonLight);

    // Moon sphere in the dark sky
    const moonGeo = new THREE.SphereGeometry(2.8, 16, 16);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, fog: false });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(35, 48, -45);
    this.group.add(moon);
  }

  _buildGround() {
    const asphaltTex = TextureFactory.createAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.85,
      metalness: 0.08,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    this.group.add(road);

    // Sidewalk strips bordering the main intersection
    const sidewalkTex = TextureFactory.createSidewalkTexture();
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.9,
      metalness: 0.05,
    });

    const sidewalkConfigs = [
      { w: 12, d: 76, x: -28, z: 0 },
      { w: 12, d: 76, x: 28, z: 0 },
      { w: 44, d: 10, x: 0, z: -29 },
      { w: 44, d: 10, x: 0, z: 29 },
    ];

    sidewalkConfigs.forEach((cfg) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, 0.22, cfg.d), sidewalkMat);
      sw.position.set(cfg.x, 0.11, cfg.z);
      sw.receiveShadow = true;
      this.group.add(sw);
    });
  }

  _addCollider(mesh) {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    // Slightly shrink vertical requirement so bullets can pass over low cover
    this.colliders.push(box);
  }

  _buildBuildings() {
    const texA = TextureFactory.createBuildingTexture(0);
    const texB = TextureFactory.createBuildingTexture(10);

    const buildings = [
      // West side
      { x: -34, z: -18, w: 10, h: 18, d: 16, tex: texA },
      { x: -35, z: 2, w: 12, h: 24, d: 14, tex: texB },
      { x: -34, z: 20, w: 10, h: 14, d: 16, tex: texA },
      // East side
      { x: 34, z: -20, w: 10, h: 20, d: 15, tex: texB },
      { x: 35, z: 0, w: 12, h: 16, d: 16, tex: texA },
      { x: 34, z: 19, w: 10, h: 22, d: 16, tex: texB },
      // North side
      { x: -16, z: -35, w: 16, h: 21, d: 10, tex: texB },
      { x: 16, z: -35, w: 16, h: 15, d: 10, tex: texA },
      // South side
      { x: -16, z: 35, w: 16, h: 17, d: 10, tex: texA },
      { x: 16, z: 35, w: 16, h: 23, d: 10, tex: texB },
    ];

    buildings.forEach((b) => {
      const mat = new THREE.MeshStandardMaterial({
        map: b.tex,
        roughness: 0.92,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      mesh.position.set(b.x, b.h / 2, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this._addCollider(mesh);
    });
  }

  _buildStreetLights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x22252a, metalness: 0.7, roughness: 0.4 });
    const positions = [
      { x: -13, z: -13, color: 0xffa94d, flicker: true },
      { x: 13, z: -13, color: 0xff6b6b, flicker: false },
      { x: -13, z: 13, color: 0xffa94d, flicker: false },
      { x: 13, z: 13, color: 0xff5252, flicker: true },
    ];

    positions.forEach((p, idx) => {
      const lightGroup = new THREE.Group();
      lightGroup.position.set(p.x, 0, p.z);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 8), poleMat);
      pole.position.y = 3.1;
      lightGroup.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.1), poleMat);
      arm.position.set(p.x < 0 ? 0.65 : -0.65, 6.1, 0);
      lightGroup.add(arm);

      const bulbMat = new THREE.MeshBasicMaterial({ color: p.color });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bulbMat);
      const bx = p.x < 0 ? 1.25 : -1.25;
      bulb.position.set(bx, 5.95, 0);
      lightGroup.add(bulb);

      const point = new THREE.PointLight(p.color, 18, 22, 1.7);
      point.position.set(bx, 5.7, 0);
      lightGroup.add(point);

      if (p.flicker) {
        this.flickerLights.push({
          light: point,
          bulbMat,
          baseIntensity: 18,
          phase: idx * 2.3,
        });
      }

      this.group.add(lightGroup);

      // Small pole collider
      const colBox = new THREE.Box3(
        new THREE.Vector3(p.x - 0.35, 0, p.z - 0.35),
        new THREE.Vector3(p.x + 0.35, 6.2, p.z + 0.35)
      );
      this.colliders.push(colBox);
    });
  }

  _buildBrokenCars() {
    const rustTex = TextureFactory.createRustMetalTexture();
    const carConfigs = [
      { x: -7.5, z: -8, rotY: 0.42, color: 0x3b1f1f },
      { x: 9.5, z: 6.5, rotY: -1.15, color: 0x26313a },
      { x: -11, z: 16, rotY: 1.9, color: 0x30332b },
      { x: 14, z: -17, rotY: -0.35, color: 0x3d2e24 },
    ];

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.6 });

    carConfigs.forEach((cfg, idx) => {
      const car = new THREE.Group();
      car.position.set(cfg.x, 0, cfg.z);
      car.rotation.y = cfg.rotY;
      car.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.04; // Slightly tilted wreck

      const bodyMat = new THREE.MeshStandardMaterial({
        map: rustTex,
        color: cfg.color,
        roughness: 0.72,
        metalness: 0.35,
      });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.3), bodyMat);
      chassis.position.y = 0.68;
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      car.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.1), bodyMat);
      cabin.position.set(0, 1.32, -0.2);
      cabin.castShadow = true;
      car.add(cabin);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.48, 0.08), glassMat);
      windshield.position.set(0, 1.3, 0.86);
      windshield.rotation.x = -0.35;
      car.add(windshield);

      // 4 wheels
      const wheelOffsets = [
        [-1.02, 0.36, 1.35],
        [1.02, 0.36, 1.35],
        [-1.02, 0.36, -1.35],
        [1.02, 0.36, -1.35],
      ];
      wheelOffsets.forEach(([wx, wy, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, wy, wz);
        car.add(wheel);
      });

      // Faint red tail light on one car for atmosphere
      if (idx === 0) {
        const tailLight = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.14, 0.08),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        tailLight.position.set(-0.7, 0.78, -2.16);
        car.add(tailLight);
      }

      this.group.add(car);
      this._addCollider(car);
    });
  }

  _buildBarricadesAndDebris() {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: 0.95 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65, metalness: 0.3 });

    // Concrete road barriers
    const barriers = [
      { x: -3.5, z: -15, rotY: 0.15 },
      { x: 3.5, z: 16, rotY: -0.2 },
      { x: 16, z: -3, rotY: 1.45 },
      { x: -16, z: 4, rotY: 1.65 },
    ];

    barriers.forEach((b) => {
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.05, 0.65), concreteMat);
      barrier.position.set(b.x, 0.525, b.z);
      barrier.rotation.y = b.rotY;
      barrier.castShadow = true;
      barrier.receiveShadow = true;
      this.group.add(barrier);
      this._addCollider(barrier);
    });

    // Burning barrel near center-left for eerie firelight
    const barrelPos = new THREE.Vector3(-5.5, 0, 5.5);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 12), barrelMat);
    barrel.position.set(barrelPos.x, 0.525, barrelPos.z);
    barrel.castShadow = true;
    this.group.add(barrel);
    this._addCollider(barrel);

    const fireGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    fireGlow.position.set(barrelPos.x, 1.12, barrelPos.z);
    this.group.add(fireGlow);

    const fireLight = new THREE.PointLight(0xf97316, 14, 15, 1.8);
    fireLight.position.set(barrelPos.x, 1.45, barrelPos.z);
    this.group.add(fireLight);

    this.flickerLights.push({
      light: fireLight,
      bulbMat: fireGlow.material,
      baseIntensity: 14,
      phase: 1.1,
      isFire: true,
    });
  }

  update(dt, elapsed) {
    for (const item of this.flickerLights) {
      if (item.isFire) {
        const wave = Math.sin(elapsed * 14 + item.phase) * 0.2 + Math.sin(elapsed * 23) * 0.12;
        item.light.intensity = item.baseIntensity * (0.85 + wave);
      } else {
        // Broken streetlight occasional stutter
        const n = Math.sin(elapsed * 7 + item.phase) * Math.sin(elapsed * 19 + item.phase);
        const on = n > -0.55;
        item.light.intensity = on ? item.baseIntensity : 1.5;
        item.bulbMat.color.setHex(on ? 0xffa94d : 0x331b0e);
      }
    }
  }
}
