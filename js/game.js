import * as THREE from 'three';
import { AudioManager } from './audio.js';
import { EnvironmentBuilder } from './environment.js';
import { WeaponManager } from './weapons.js';
import { ZombieManager } from './zombies.js';
import { VRHud } from './hud3d.js';
import { VRManager } from './vr.js';

class ZombieApocalypseGame {
  constructor() {
    this.container = document.getElementById('game-container');

    this.settings = this._loadSettings();
    this.audio = new AudioManager();
    this._applyAudioSettings();

    // Scene & Renderer
    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = this.settings.gfx === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Player Rig & Camera
    this.playerRig = new THREE.Group();
    this.scene.add(this.playerRig);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 130);
    this.camera.position.set(0, 1.65, 0);
    this.playerRig.add(this.camera);

    // Subsystems
    this.env = new EnvironmentBuilder(this.scene);
    this.env.build(this.settings.gfx);

    this.weapons = new WeaponManager(this.scene, this.audio);
    this.weapons.attachToDesktopCamera(this.camera);

    this.zombies = new ZombieManager(this.scene, this.audio);

    this.vrHud = new VRHud();
    this.vrHud.attachToRig(this.playerRig);

    this.vr = new VRManager(this.renderer, this.scene, this.camera, this.playerRig, this.vrHud);
    this.vr.turnMode = this.settings.vrTurn;
    this.vr.onRightControllerConnected = (ctrl) => {
      if (this.vr.isInVR) {
        this.weapons.attachToVRController(ctrl);
      }
    };

    // Game State
    this.gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
    this.mode = 'survival'; // 'survival' | 'practice'
    this.health = 100;
    this.maxHealth = 100;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.zombiesToSpawn = 0;
    this.spawnTimer = 0;
    this.wavePauseTimer = 0;

    // Desktop Input State
    this.keys = {};
    this.isMouseDown = false;
    this.isPointerLocked = false;
    this.yaw = 0;
    this.pitch = 0;

    this.clock = new THREE.Clock();
    this._bindUI();
    this._bindDesktopControls();
    this._checkVR();

    window.addEventListener('resize', () => this._onResize());
    this.renderer.setAnimationLoop(() => this._loop());
  }

  _loadSettings() {
    const defaults = {
      masterVol: 80,
      musicVol: 55,
      sfxVol: 90,
      sensitivity: 1.0,
      vrTurn: 'snap',
      gfx: 'high',
    };
    try {
      const saved = localStorage.getItem('zombieApocalypseSettings');
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch (_) {
      return defaults;
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem('zombieApocalypseSettings', JSON.stringify(this.settings));
    } catch (_) {}
  }

  _applyAudioSettings() {
    this.audio.setVolume('master', this.settings.masterVol / 100);
    this.audio.setVolume('music', this.settings.musicVol / 100);
    this.audio.setVolume('sfx', this.settings.sfxVol / 100);
  }

  async _checkVR() {
    const btnVR = document.getElementById('btn-vr');
    const banner = document.getElementById('vr-status-banner');
    const result = await this.vr.checkSupport();

    if (result.supported) {
      btnVR.disabled = false;
      btnVR.innerHTML = '<span class="btn-glow"></span>🥽 ENTER VR (QUEST 3)';
      banner.textContent = result.reason;
      banner.className = 'vr-status supported';
    } else {
      btnVR.disabled = true;
      btnVR.innerHTML = '🥽 VR NOT AVAILABLE (DESKTOP READY)';
      banner.textContent = result.reason;
      banner.className = 'vr-status unsupported';
    }
  }

  _bindUI() {
    const startAudio = () => this.audio.startMenuMusic();
    document.addEventListener('pointerdown', startAudio, { once: true });

    // Mode selection
    const modeBtns = document.querySelectorAll('.mode-btn');
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        modeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.mode = btn.dataset.mode;
      });
    });

    // Main Menu buttons
    document.getElementById('btn-play').addEventListener('click', () => {
      this.startGame(false);
    });

    document.getElementById('btn-vr').addEventListener('click', async () => {
      this.audio.init();
      const ok = await this.vr.enterVR(
        () => {
          this.camera.position.set(0, 0, 0);
          if (this.vr.rightController) {
            this.weapons.attachToVRController(this.vr.rightController);
          }
          this.startGame(true);
        },
        () => {
          // Returned from VR
          this.camera.position.set(0, 1.65, 0);
          this.weapons.attachToDesktopCamera(this.camera);
          this.returnToMenu();
        }
      );
      if (!ok) {
        alert('Could not start WebXR session. Make sure you are on Meta Quest 3 Browser over HTTPS.');
      }
    });

    document.getElementById('btn-instructions').addEventListener('click', () => {
      document.getElementById('instructions-modal').classList.remove('hidden');
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      document.getElementById('settings-modal').classList.remove('hidden');
    });

    // Modal close buttons
    document.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => {
        document.getElementById(el.dataset.close).classList.add('hidden');
      });
    });

    // Settings inputs
    const bindRange = (id, valId, key, suffix, onChange) => {
      const input = document.getElementById(id);
      const label = document.getElementById(valId);
      input.value = this.settings[key];
      label.textContent = `${this.settings[key]}${suffix}`;
      input.addEventListener('input', () => {
        this.settings[key] = parseFloat(input.value);
        label.textContent = `${this.settings[key]}${suffix}`;
        this._saveSettings();
        if (onChange) onChange();
      });
    };

    bindRange('setting-master-vol', 'val-master-vol', 'masterVol', '%', () => this._applyAudioSettings());
    bindRange('setting-music-vol', 'val-music-vol', 'musicVol', '%', () => this._applyAudioSettings());
    bindRange('setting-sfx-vol', 'val-sfx-vol', 'sfxVol', '%', () => this._applyAudioSettings());
    bindRange('setting-sensitivity', 'val-sensitivity', 'sensitivity', 'x');

    const vrTurnSel = document.getElementById('setting-vr-turn');
    vrTurnSel.value = this.settings.vrTurn;
    vrTurnSel.addEventListener('change', () => {
      this.settings.vrTurn = vrTurnSel.value;
      this.vr.turnMode = vrTurnSel.value;
      this._saveSettings();
    });

    const gfxSel = document.getElementById('setting-gfx');
    gfxSel.value = this.settings.gfx;
    gfxSel.addEventListener('change', () => {
      this.settings.gfx = gfxSel.value;
      this.renderer.shadowMap.enabled = gfxSel.value === 'high';
      this._saveSettings();
    });

    // Pause Menu buttons
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      document.getElementById('settings-modal').classList.remove('hidden');
    });
    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      document.getElementById('pause-menu').classList.add('hidden');
      this.startGame(this.vr.isInVR);
    });
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.returnToMenu());

    // Game Over buttons
    document.getElementById('btn-go-restart').addEventListener('click', () => {
      document.getElementById('gameover-screen').classList.add('hidden');
      this.startGame(this.vr.isInVR);
    });
    document.getElementById('btn-go-menu').addEventListener('click', () => this.returnToMenu());
  }

  _bindDesktopControls() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (this.gameState !== 'playing' || this.vr.isInVR) return;

      if (e.code === 'KeyR') this.weapons.startReload();
      if (e.code === 'Digit1') this.weapons.selectWeapon('pistol');
      if (e.code === 'Digit2') this.weapons.selectWeapon('rifle');
      if (e.code === 'Escape') this.pauseGame();
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener('wheel', (e) => {
      if (this.gameState === 'playing' && !this.vr.isInVR) {
        this.weapons.switchWeapon();
      }
    });

    this.renderer.domElement.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || this.gameState !== 'playing' || this.vr.isInVR) return;
      if (!this.isPointerLocked) {
        this.renderer.domElement.requestPointerLock();
        return;
      }
      this.isMouseDown = true;
      this._fireDesktop();
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isMouseDown = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
      const prompt = document.getElementById('click-to-lock');
      if (this.gameState === 'playing' && !this.vr.isInVR) {
        prompt.classList.toggle('hidden', this.isPointerLocked);
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked || this.gameState !== 'playing' || this.vr.isInVR) return;
      const sens = 0.0022 * this.settings.sensitivity;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2.2, Math.PI / 2.2);
      this.playerRig.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    });
  }

  startGame(inVR) {
    this.audio.startAmbience();
    this.zombies.clearAll();
    this.weapons.resetAll();

    this.playerRig.position.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.playerRig.rotation.y = 0;
    this.camera.rotation.x = 0;

    if (!inVR) {
      this.camera.position.set(0, 1.65, 0);
      this.weapons.attachToDesktopCamera(this.camera);
    }

    this.health = this.maxHealth;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.gameState = 'playing';

    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('gameover-screen').classList.add('hidden');
    document.getElementById('pause-menu').classList.add('hidden');
    document.getElementById('low-health-pulse').classList.add('hidden');

    if (!inVR) {
      document.getElementById('hud').classList.remove('hidden');
      document.getElementById('hud-mode-tag').textContent = this.mode.toUpperCase();
      this.renderer.domElement.requestPointerLock();
    } else {
      document.getElementById('hud').classList.add('hidden');
    }

    this._startWave(1);
    this._updateHUD();
  }

  pauseGame() {
    if (this.gameState !== 'playing') return;
    this.gameState = 'paused';
    this.isMouseDown = false;
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('pause-menu').classList.remove('hidden');
  }

  resumeGame() {
    if (this.gameState !== 'paused') return;
    document.getElementById('pause-menu').classList.add('hidden');
    this.gameState = 'playing';
    if (!this.vr.isInVR) {
      this.renderer.domElement.requestPointerLock();
    }
  }

  returnToMenu() {
    this.gameState = 'menu';
    this.isMouseDown = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.zombies.clearAll();
    this.audio.startMenuMusic();

    document.getElementById('hud').classList.add('hidden');
    document.getElementById('pause-menu').classList.add('hidden');
    document.getElementById('gameover-screen').classList.add('hidden');
    document.getElementById('low-health-pulse').classList.add('hidden');
    document.getElementById('main-menu').classList.remove('hidden');
  }

  _startWave(waveNum) {
    this.wave = waveNum;
    this.zombiesToSpawn = 4 + waveNum * 3;
    this.spawnTimer = 0.6;
    this.audio.playWaveStart();

    const sub = this.mode === 'practice' ? 'PRACTICE TARGETS INBOUND' : 'SURVIVE THE HORDE';
    if (this.vr.isInVR) {
      this.vrHud.showBanner(`WAVE ${waveNum}`, sub, 3.0);
    } else {
      const banner = document.getElementById('wave-banner');
      document.getElementById('wave-banner-text').textContent = `WAVE ${waveNum}`;
      document.getElementById('wave-banner-sub').textContent = sub;
      banner.classList.remove('hidden');
      setTimeout(() => banner.classList.add('hidden'), 2800);
    }
  }

  _spawnNextZombie() {
    const pts = this.env.spawnPoints;
    const basePt = pts[Math.floor(Math.random() * pts.length)];
    const pos = basePt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));

    let type = 'walker';
    const r = Math.random();
    if (this.wave >= 3 && r < 0.18) type = 'brute';
    else if (this.wave >= 2 && r < 0.45) type = 'runner';

    const mult = 1 + (this.wave - 1) * 0.12;
    this.zombies.spawnZombie(pos, type, mult);
    this.zombiesToSpawn--;
  }

  _fireDesktop() {
    const origin = new THREE.Vector3();
    const dir = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    this.camera.getWorldDirection(dir);
    this._handleShot(origin, dir);
  }

  _fireVR() {
    const ray = this.vr.getRightAimRay();
    if (!ray) return;
    const fired = this._handleShot(ray.origin, ray.dir);
    if (fired) {
      this.vr.pulseHaptic('right', this.weapons.currentId === 'rifle' ? 0.55 : 0.75, 55);
    }
  }

  _handleShot(origin, dir) {
    const res = this.weapons.tryFire(origin, dir, this.zombies.hitMeshes, this.env.colliders);
    if (!res) return false;

    if (res.zombie) {
      const dmgRes = this.zombies.damageZombie(res.zombie, res.damage, res.point, res.isHeadshot);
      this._showHitmarker();
      if (dmgRes.killed) {
        this.kills++;
        this.score += dmgRes.score;
      }
    }
    return true;
  }

  _showHitmarker() {
    const hm = document.getElementById('hitmarker');
    hm.classList.remove('hidden');
    clearTimeout(this._hmTimeout);
    this._hmTimeout = setTimeout(() => hm.classList.add('hidden'), 90);
  }

  _onPlayerDamaged(amount) {
    if (this.mode === 'practice' || this.gameState !== 'playing') return;

    this.health = Math.max(0, this.health - amount);
    if (this.vr.isInVR) {
      this.vr.pulseHaptic('left', 0.9, 140);
      this.vr.pulseHaptic('right', 0.9, 140);
    } else {
      const vig = document.getElementById('damage-vignette');
      vig.classList.remove('hidden');
      vig.style.animation = 'none';
      void vig.offsetWidth;
      vig.style.animation = '';
      setTimeout(() => vig.classList.add('hidden'), 350);

      document.getElementById('low-health-pulse').classList.toggle('hidden', this.health > 30);
    }

    if (this.health <= 0) {
      this._triggerGameOver();
    }
  }

  _triggerGameOver() {
    this.gameState = 'gameover';
    this.isMouseDown = false;
    this.audio.stopAmbience();
    this.audio.playGameOver();

    if (this.vr.isInVR) {
      this.vrHud.showBanner('GAME OVER', `Score: ${this.score} | Wave ${this.wave} | Pull Trigger to Retry`, 999);
    } else {
      if (document.pointerLockElement) document.exitPointerLock();
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('go-score').textContent = this.score;
      document.getElementById('go-waves').textContent = Math.max(0, this.wave - 1);
      document.getElementById('go-kills').textContent = this.kills;
      document.getElementById('gameover-screen').classList.remove('hidden');
    }
  }

  _movePlayer(moveDir, dt, sprint = false) {
    if (moveDir.lengthSq() < 0.0001) return;
    moveDir.y = 0;
    moveDir.normalize();
    const speed = sprint ? 6.4 : 4.2;
    const step = speed * dt;

    const bounds = this.env.arenaBounds;
    const box = new THREE.Box3();

    const tryX = THREE.MathUtils.clamp(this.playerRig.position.x + moveDir.x * step, -bounds, bounds);
    box.min.set(tryX - 0.35, 0.2, this.playerRig.position.z - 0.35);
    box.max.set(tryX + 0.35, 1.8, this.playerRig.position.z + 0.35);
    if (!this.env.colliders.some((c) => box.intersectsBox(c))) {
      this.playerRig.position.x = tryX;
    }

    const tryZ = THREE.MathUtils.clamp(this.playerRig.position.z + moveDir.z * step, -bounds, bounds);
    box.min.set(this.playerRig.position.x - 0.35, 0.2, tryZ - 0.35);
    box.max.set(this.playerRig.position.x + 0.35, 1.8, tryZ + 0.35);
    if (!this.env.colliders.some((c) => box.intersectsBox(c))) {
      this.playerRig.position.z = tryZ;
    }
  }

  _updateDesktopMovement(dt) {
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

    const move = new THREE.Vector3();
    if (this.keys['KeyW'] || this.keys['ArrowUp']) move.add(forward);
    if (this.keys['KeyS'] || this.keys['ArrowDown']) move.sub(forward);
    if (this.keys['KeyD'] || this.keys['ArrowRight']) move.add(right);
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) move.sub(right);

    const sprinting = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    this._movePlayer(move, dt, sprinting);

    if (this.isMouseDown && this.isPointerLocked && this.weapons.getConfig().auto) {
      this._fireDesktop();
    }
  }

  _updateHUD() {
    const cfg = this.weapons.getConfig();
    const ammo = this.weapons.getAmmo();
    const remaining = this.zombiesToSpawn + this.zombies.getActiveCount();

    if (this.vr.isInVR) {
      this.vrHud.updateStats({
        health: this.health,
        maxHealth: this.maxHealth,
        ammo,
        magSize: cfg.magSize,
        weaponName: cfg.name,
        isReloading: this.weapons.isReloading,
        wave: this.wave,
        remaining,
        score: this.score,
        mode: this.mode,
      });
      return;
    }

    document.getElementById('hud-wave').textContent = this.wave;
    document.getElementById('hud-remaining').textContent = remaining;
    document.getElementById('hud-score').textContent = this.score;

    const hpPct = Math.max(0, (this.health / this.maxHealth) * 100);
    document.getElementById('hud-health-fill').style.width = `${hpPct}%`;
    document.getElementById('hud-health-text').textContent =
      this.mode === 'practice' ? 'PRACTICE (INVULNERABLE)' : `${Math.ceil(this.health)} / ${this.maxHealth}`;

    document.getElementById('hud-weapon-name').textContent = cfg.name;
    document.getElementById('hud-ammo').textContent = ammo;
    document.getElementById('hud-mag').textContent = cfg.magSize;

    const reloadEl = document.getElementById('hud-reload-status');
    if (this.weapons.isReloading) {
      reloadEl.textContent = 'RELOADING...';
      reloadEl.classList.add('reloading');
    } else {
      reloadEl.textContent = '[R] RELOAD';
      reloadEl.classList.remove('reloading');
    }
  }

  _onResize() {
    if (this.vr.isInVR) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _loop() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.env.update(dt, elapsed);

    if (this.gameState === 'menu') {
      // Atmospheric slow orbit over the ruined street
      const angle = elapsed * 0.09;
      this.playerRig.position.set(Math.sin(angle) * 10, 1.2, Math.cos(angle) * 10);
      this.playerRig.rotation.y = angle;
      this.camera.rotation.x = -0.15;
    } else if (this.gameState === 'playing') {
      if (this.vr.isInVR) {
        this.vr.update(dt, {
          isPlaying: true,
          isAutoWeapon: this.weapons.getConfig().auto,
          onMove: (dir, d) => this._movePlayer(dir, d, false),
          onFire: () => this._fireVR(),
          onReload: () => this.weapons.startReload(),
          onSwitchWeapon: () => this.weapons.switchWeapon(),
        });
      } else {
        this._updateDesktopMovement(dt);
      }

      // Wave spawning
      if (this.zombiesToSpawn > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this._spawnNextZombie();
          this.spawnTimer = Math.max(0.55, 1.8 - this.wave * 0.12);
        }
      } else if (this.zombies.getActiveCount() === 0) {
        if (this.wavePauseTimer <= 0) {
          this.wavePauseTimer = 2.6;
        } else {
          this.wavePauseTimer -= dt;
          if (this.wavePauseTimer <= 0) {
            if (this.mode === 'survival') {
              this.health = Math.min(this.maxHealth, this.health + 15);
            }
            this._startWave(this.wave + 1);
          }
        }
      }

      const playerPos = new THREE.Vector3();
      this.playerRig.getWorldPosition(playerPos);

      this.zombies.update(dt, playerPos, this.env.colliders, (dmg) => this._onPlayerDamaged(dmg));
      this.weapons.update(dt, this.vr.isInVR);
      this.vrHud.update(dt);
      this._updateHUD();
    } else if (this.gameState === 'gameover' && this.vr.isInVR) {
      this.vr.update(dt, {
        isPlaying: false,
        onRestartFromGameOver: () => this.startGame(true),
      });
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ZombieApocalypseGame();
});
