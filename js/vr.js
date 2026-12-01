import * as THREE from 'three';

export class VRManager {
  constructor(renderer, scene, camera, playerRig, vrHud) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.playerRig = playerRig;
    this.vrHud = vrHud;

    this.isVRSupported = false;
    this.isInVR = false;
    this.turnMode = 'snap'; // 'snap' | 'smooth'

    this.leftController = null;
    this.rightController = null;
    this.leftInputSource = null;
    this.rightInputSource = null;

    this.rightAimGroup = new THREE.Group();
    this.laserLine = null;
    this.snapCooldown = 0;

    // Button edge-detection state
    this.prevButtons = {
      rightTrigger: false,
      rightGrip: false,
      rightA: false,
      rightB: false,
      leftGrip: false,
    };

    this._setupControllers();
  }

  async checkSupport() {
    if (!('xr' in navigator)) {
      this.isVRSupported = false;
      return { supported: false, reason: 'WebXR API not available in this browser. Desktop mode is ready!' };
    }
    try {
      const supported = await navigator.xr.isSessionSupported('immersive-vr');
      this.isVRSupported = supported;
      return supported
        ? { supported: true, reason: 'Meta Quest / WebXR Headset Ready (HTTPS)' }
        : { supported: false, reason: 'No VR headset detected. Use Meta Quest 3 Browser or Desktop mode.' };
    } catch (err) {
      this.isVRSupported = false;
      return { supported: false, reason: 'WebXR requires HTTPS (or localhost). Desktop mode is ready!' };
    }
  }

  _setupControllers() {
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');

    // Create subtle laser pointer for right controller aiming
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, -0.08),
      new THREE.Vector3(0, 0, -25),
    ]);
    const laserMat = new THREE.LineBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.45,
    });
    this.laserLine = new THREE.Line(laserGeo, laserMat);
    this.laserLine.rotation.x = -0.22;
    this.laserLine.visible = false;

    const controllerMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.6, metalness: 0.3 });

    for (let i = 0; i < 2; i++) {
      const ctrl = this.renderer.xr.getController(i);
      this.playerRig.add(ctrl);

      // Simple Touch Plus controller visual handle
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.11, 10), controllerMat);
      handle.rotation.x = 0.35;
      handle.position.set(0, -0.02, 0.02);
      handle.visible = false;
      ctrl.userData.handle = handle;
      ctrl.add(handle);

      ctrl.addEventListener('connected', (event) => {
        const source = event.data;
        ctrl.userData.inputSource = source;
        handle.visible = true;

        if (source.handedness === 'left') {
          this.leftController = ctrl;
          this.leftInputSource = source;
          this.vrHud.attachToLeftController(ctrl);
        } else if (source.handedness === 'right') {
          this.rightController = ctrl;
          this.rightInputSource = source;
          ctrl.add(this.rightAimGroup);
          ctrl.add(this.laserLine);
          this.laserLine.visible = true;
          handle.visible = false; // Hide generic handle on right hand since gun is held there
          if (this.onRightControllerConnected) {
            this.onRightControllerConnected(ctrl);
          }
        }
      });

      ctrl.addEventListener('disconnected', () => {
        handle.visible = false;
        if (ctrl === this.leftController) {
          this.leftController = null;
          this.leftInputSource = null;
        }
        if (ctrl === this.rightController) {
          this.rightController = null;
          this.rightInputSource = null;
          this.laserLine.visible = false;
        }
      });
    }
  }

  async enterVR(onSessionStart, onSessionEnd) {
    if (!this.isVRSupported) return false;
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.isInVR = true;
      this.vrHud.setVRVisible(true);
      await this.renderer.xr.setSession(session);
      if (onSessionStart) onSessionStart(session);

      session.addEventListener('end', () => {
        this.isInVR = false;
        this.vrHud.setVRVisible(false);
        this.laserLine.visible = false;
        if (onSessionEnd) onSessionEnd();
      });
      return true;
    } catch (err) {
      console.error('Failed to start WebXR session:', err);
      return false;
    }
  }

  pulseHaptic(hand = 'right', intensity = 0.6, durationMs = 60) {
    const source = hand === 'left' ? this.leftInputSource : this.rightInputSource;
    const gp = source && source.gamepad;
    if (!gp || !gp.hapticActuators || gp.hapticActuators.length === 0) return;
    try {
      gp.hapticActuators[0].pulse(Math.min(1, Math.max(0, intensity)), durationMs);
    } catch (_) {}
  }

  getRightAimRay() {
    if (!this.rightController) return null;
    const origin = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    this.rightController.getWorldPosition(origin);
    this.rightController.getWorldQuaternion(quat);

    // Match gun barrel pitch (-0.22 rad)
    const localDir = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.22);
    const dir = localDir.applyQuaternion(quat).normalize();
    return { origin, dir };
  }

  update(dt, { isPlaying, isAutoWeapon, onMove, onFire, onReload, onSwitchWeapon, onRestartFromGameOver }) {
    if (!this.isInVR) return;
    if (this.snapCooldown > 0) this.snapCooldown -= dt;

    // Left Controller: Movement + Weapon Switch
    if (this.leftInputSource && this.leftInputSource.gamepad) {
      const gp = this.leftInputSource.gamepad;
      const axX = gp.axes[2] ?? gp.axes[0] ?? 0;
      const axY = gp.axes[3] ?? gp.axes[1] ?? 0;

      if (isPlaying && (Math.abs(axX) > 0.16 || Math.abs(axY) > 0.16)) {
        // Move relative to HMD yaw
        const xrCam = this.renderer.xr.getCamera();
        const forward = new THREE.Vector3();
        xrCam.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() > 0.0001) forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

        const moveDir = new THREE.Vector3();
        moveDir.addScaledVector(forward, -axY);
        moveDir.addScaledVector(right, axX);
        if (onMove) onMove(moveDir, dt);
      }

      const leftGrip = gp.buttons[1]?.pressed || false;
      if (leftGrip && !this.prevButtons.leftGrip && isPlaying && onSwitchWeapon) {
        onSwitchWeapon();
      }
      this.prevButtons.leftGrip = leftGrip;
    }

    // Right Controller: Turn + Shoot + Reload + Switch
    if (this.rightInputSource && this.rightInputSource.gamepad) {
      const gp = this.rightInputSource.gamepad;
      const turnX = gp.axes[2] ?? gp.axes[0] ?? 0;

      if (Math.abs(turnX) > 0.25) {
        if (this.turnMode === 'smooth') {
          this.playerRig.rotation.y -= turnX * 2.1 * dt;
        } else if (Math.abs(turnX) > 0.65 && this.snapCooldown <= 0) {
          this.playerRig.rotation.y -= Math.sign(turnX) * (Math.PI / 4); // 45 deg snap
          this.snapCooldown = 0.28;
        }
      }

      const trigger = gp.buttons[0]?.pressed || false;
      const grip = gp.buttons[1]?.pressed || false;
      const btnA = gp.buttons[4]?.pressed || false;
      const btnB = gp.buttons[5]?.pressed || false;

      if (isPlaying) {
        if (trigger && (isAutoWeapon || !this.prevButtons.rightTrigger)) {
          if (onFire) onFire();
        }
        if ((grip && !this.prevButtons.rightGrip) || (btnA && !this.prevButtons.rightA)) {
          if (onReload) onReload();
        }
        if (btnB && !this.prevButtons.rightB) {
          if (onSwitchWeapon) onSwitchWeapon();
        }
      } else if (trigger && !this.prevButtons.rightTrigger && onRestartFromGameOver) {
        onRestartFromGameOver();
      }

      this.prevButtons.rightTrigger = trigger;
      this.prevButtons.rightGrip = grip;
      this.prevButtons.rightA = btnA;
      this.prevButtons.rightB = btnB;
    }
  }
}
