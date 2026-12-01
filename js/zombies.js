import * as THREE from 'three';

const ZOMBIE_TYPES = {
  walker: {
    hp: 85,
    speed: 2.35,
    damage: 14,
    scale: 1.0,
    skinColor: 0x5c7358,
    shirtColor: 0x2d323b,
    score: 100,
  },
  runner: {
    hp: 65,
    speed: 3.9,
    damage: 12,
    scale: 0.94,
    skinColor: 0x6b7c5e,
    shirtColor: 0x451a1a,
    score: 140,
  },
  brute: {
    hp: 210,
    speed: 1.75,
    damage: 24,
    scale: 1.28,
    skinColor: 0x434d3e,
    shirtColor: 0x1c1917,
    score: 250,
  },
};

export class ZombieManager {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.zombies = [];
    this.hitMeshes = [];
    this.bloodParticles = [];
    this.growlTimer = 2.0;
  }

  clearAll() {
    for (const z of this.zombies) {
      this.scene.remove(z.group);
    }
    this.zombies = [];
    this.hitMeshes = [];

    for (const p of this.bloodParticles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.bloodParticles = [];
  }

  spawnZombie(position, type = 'walker', waveMultiplier = 1.0) {
    const cfg = ZOMBIE_TYPES[type] || ZOMBIE_TYPES.walker;
    const group = new THREE.Group();
    group.position.copy(position);
    group.scale.setScalar(cfg.scale);

    const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.85 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.9 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: type === 'brute' ? 0xff4500 : 0xef4444 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.7, 0.28), shirtMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    group.add(torso);

    // Head + glowing eyes
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.54, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
    head.position.y = 0.16;
    head.castShadow = true;
    headPivot.add(head);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.03), eyeMat);
    eyeL.position.set(-0.07, 0.19, 0.16);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.07;
    headPivot.add(eyeL, eyeR);
    group.add(headPivot);

    // Arms (outstretched zombie pose)
    const armGeo = new THREE.BoxGeometry(0.15, 0.62, 0.15);
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.34, 1.42, 0);
    const leftArm = new THREE.Mesh(armGeo, skinMat);
    leftArm.position.set(0, -0.24, 0.12);
    leftArm.rotation.x = -Math.PI / 2.3;
    leftArm.castShadow = true;
    leftArmPivot.add(leftArm);
    group.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.34, 1.42, 0);
    const rightArm = new THREE.Mesh(armGeo, skinMat);
    rightArm.position.set(0, -0.24, 0.12);
    rightArm.rotation.x = -Math.PI / 2.3;
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);
    group.add(rightArmPivot);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.19, 0.76, 0.19);
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.14, 0.78, 0);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.y = -0.38;
    leftLeg.castShadow = true;
    leftLegPivot.add(leftLeg);
    group.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.14, 0.78, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.y = -0.38;
    rightLeg.castShadow = true;
    rightLegPivot.add(rightLeg);
    group.add(rightLegPivot);

    const zombie = {
      id: Math.random().toString(36).slice(2),
      type,
      group,
      head,
      torso,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      hp: Math.round(cfg.hp * waveMultiplier),
      maxHp: Math.round(cfg.hp * waveMultiplier),
      speed: cfg.speed * (0.94 + Math.random() * 0.14),
      damage: cfg.damage,
      score: cfg.score,
      state: 'walking', // 'walking' | 'attacking' | 'dying' | 'dead'
      animPhase: Math.random() * Math.PI * 2,
      attackCooldown: 0,
      attackAnimTimer: 0,
      staggerTimer: 0,
      deathTimer: 0,
      hitMeshes: [head, torso, leftArm, rightArm, leftLeg, rightLeg],
    };

    head.userData = { zombie, isHead: true };
    [torso, leftArm, rightArm, leftLeg, rightLeg].forEach((m) => {
      m.userData = { zombie, isHead: false };
    });

    this.scene.add(group);
    this.zombies.push(zombie);
    this._rebuildHitMeshes();
    return zombie;
  }

  _rebuildHitMeshes() {
    this.hitMeshes = [];
    for (const z of this.zombies) {
      if (z.state !== 'dying' && z.state !== 'dead') {
        this.hitMeshes.push(...z.hitMeshes);
      }
    }
  }

  damageZombie(zombie, damage, hitPoint, isHeadshot) {
    if (!zombie || zombie.state === 'dying' || zombie.state === 'dead') return { killed: false };

    zombie.hp -= damage;
    zombie.staggerTimer = 0.14;
    this.audio.playZombieHit(isHeadshot);
    this.spawnBloodBurst(hitPoint, isHeadshot ? 16 : 9);

    if (zombie.hp <= 0) {
      zombie.state = 'dying';
      zombie.deathTimer = 1.4;
      this._rebuildHitMeshes();
      return { killed: true, score: zombie.score + (isHeadshot ? 50 : 0) };
    }
    return { killed: false };
  }

  spawnBloodBurst(pos, count = 10) {
    const geo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x991b1b : 0xdc2626,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.bloodParticles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.8,
          1.2 + Math.random() * 2.8,
          (Math.random() - 0.5) * 3.8
        ),
        life: 0.45 + Math.random() * 0.2,
      });
    }
  }

  getActiveCount() {
    let count = 0;
    for (const z of this.zombies) {
      if (z.state !== 'dying' && z.state !== 'dead') count++;
    }
    return count;
  }

  update(dt, playerPos, envColliders, onAttackPlayer) {
    // Periodic ambient zombie growl
    this.growlTimer -= dt;
    if (this.growlTimer <= 0 && this.getActiveCount() > 0) {
      this.audio.playZombieGrowl();
      this.growlTimer = 2.8 + Math.random() * 3.5;
    }

    const toPlayer = new THREE.Vector3();
    const tmpBox = new THREE.Box3();

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];

      if (z.state === 'dying') {
        z.deathTimer -= dt;
        const fallProgress = Math.min(1, (1.4 - z.deathTimer) / 0.45);
        z.group.rotation.x = -fallProgress * (Math.PI / 2);
        z.group.position.y = -fallProgress * 0.12;
        if (z.deathTimer <= 0) {
          this.scene.remove(z.group);
          this.zombies.splice(i, 1);
        }
        continue;
      }

      if (z.attackCooldown > 0) z.attackCooldown -= dt;
      if (z.staggerTimer > 0) z.staggerTimer -= dt;

      toPlayer.subVectors(playerPos, z.group.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();

      // Face the player
      if (dist > 0.01) {
        const targetAngle = Math.atan2(toPlayer.x, toPlayer.z);
        z.group.rotation.y = targetAngle;
      }

      const attackRange = 1.55 * z.group.scale.x;

      if (dist <= attackRange) {
        // Attack player
        if (z.attackCooldown <= 0) {
          z.attackCooldown = 1.25;
          z.attackAnimTimer = 0.38;
          this.audio.playZombieAttack();
          if (onAttackPlayer) onAttackPlayer(z.damage);
        }
      } else if (z.staggerTimer <= 0) {
        // Move toward player with obstacle avoidance + separation
        toPlayer.normalize();
        const moveVec = toPlayer.clone();

        // Separation from other zombies
        for (const other of this.zombies) {
          if (other === z || other.state === 'dying') continue;
          const dx = z.group.position.x - other.group.position.x;
          const dz = z.group.position.z - other.group.position.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 0.0001 && dSq < 1.1) {
            const push = (1.1 - dSq) * 1.4;
            moveVec.x += dx * push;
            moveVec.z += dz * push;
          }
        }

        moveVec.y = 0;
        if (moveVec.lengthSq() > 0.0001) moveVec.normalize();

        const step = z.speed * dt;
        const nextX = z.group.position.x + moveVec.x * step;
        const nextZ = z.group.position.z + moveVec.z * step;

        // Test X and Z separately for smooth sliding around cars & barriers
        if (!this._collidesEnv(nextX, z.group.position.z, envColliders, tmpBox)) {
          z.group.position.x = nextX;
        }
        if (!this._collidesEnv(z.group.position.x, nextZ, envColliders, tmpBox)) {
          z.group.position.z = nextZ;
        }
      }

      // Procedural limb animation
      z.animPhase += dt * (z.type === 'runner' ? 11 : 6.5);
      const swing = Math.sin(z.animPhase) * 0.55;

      if (z.attackAnimTimer > 0) {
        z.attackAnimTimer -= dt;
        const lunge = Math.sin((z.attackAnimTimer / 0.38) * Math.PI) * 0.9;
        z.leftArmPivot.rotation.x = -lunge;
        z.rightArmPivot.rotation.x = -lunge;
      } else {
        z.leftArmPivot.rotation.x = Math.sin(z.animPhase * 0.5) * 0.14;
        z.rightArmPivot.rotation.x = -Math.sin(z.animPhase * 0.5) * 0.14;
      }

      if (dist > attackRange) {
        z.leftLegPivot.rotation.x = swing;
        z.rightLegPivot.rotation.x = -swing;
        z.torso.rotation.z = Math.sin(z.animPhase) * 0.06;
      } else {
        z.leftLegPivot.rotation.x = 0;
        z.rightLegPivot.rotation.x = 0;
      }
    }

    // Update blood particles
    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const p = this.bloodParticles[i];
      p.life -= dt;
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vel.set(0, 0, 0);
      }
      p.mesh.material.opacity = Math.max(0, p.life / 0.5);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.bloodParticles.splice(i, 1);
      }
    }
  }

  _collidesEnv(x, z, colliders, tmpBox) {
    tmpBox.min.set(x - 0.38, 0.2, z - 0.38);
    tmpBox.max.set(x + 0.38, 1.8, z + 0.38);
    for (const box of colliders) {
      if (tmpBox.intersectsBox(box)) return true;
    }
    return false;
  }
}
