# ZOMBIE APOCALYPSE VR – WebXR Survival Shooter

A browser-based 3D first-person zombie survival shooter built with **Three.js**, **WebGL**, and the **WebXR API**, designed for **Meta Quest 3** and playable on **Desktop** (mouse + keyboard).

## Features
- **Meta Quest 3 WebXR Support**: 6DoF head tracking, Touch Plus controller tracking, left-stick smooth locomotion, right-stick snap/smooth turning, trigger shooting, grip/button reloading & weapon switching, laser sight, wrist-mounted 3D HUD, and haptic feedback.
- **Desktop FPS Mode**: Pointer Lock mouse look, WASD + Shift sprint, semi-auto M9 Tactical Pistol & full-auto MK18 Assault Rifle, hitmarkers, and HUD.
- **Game Modes**:
  - **Survival Mode**: Escalating zombie waves (Walkers, Runners, Brutes) with permadeath and score tracking.
  - **Practice Mode**: Invulnerable training mode to practice aiming, headshots (2.5x damage), and weapon handling.
- **Atmospheric Post-Apocalyptic City**: Cracked asphalt, ruined buildings, wrecked cars, flickering streetlights, burning barrel, fog, and procedural Web Audio API sound effects & music.

## Project Structure
```
zombie-apocalypse-vr/
├── index.html          # Main entry point, menus, modals, and HUD
├── css/
│   └── styles.css      # Dark cinematic UI & responsive styling
├── js/
│   ├── audio.js        # Procedural Web Audio API synthesizer (SFX & music)
│   ├── textures.js     # Procedural Canvas textures
│   ├── environment.js  # Post-apocalyptic street, cars, lights, colliders
│   ├── weapons.js      # Pistol & Assault Rifle, muzzle flash, tracers, reload
│   ├── zombies.js      # Zombie AI, animations, variants, blood particles
│   ├── hud3d.js        # VR wrist-mounted 3D HUD & wave/game-over banners
│   ├── vr.js           # WebXR session, Quest 3 controllers, locomotion & haptics
│   └── game.js         # Core game loop, wave manager, desktop controls
└── README.md
```

## How to Run Locally (Desktop Testing)
Because the project uses ES Modules (`<script type="module">`), you must serve it over HTTP/HTTPS rather than opening `index.html` via `file://`.

Using any static server:
- **VS Code**: Install the **Live Server** extension, right-click `index.html`, and select **Open with Live Server**.
- **Node.js**: `npx serve .`
- **Python**: `python -m http.server 8080`

Then open `http://localhost:8080` (or the port shown) in Chrome, Edge, or Firefox.

## How to Test on Meta Quest 3 (HTTPS Required)
WebXR **requires HTTPS** on non-`localhost` origins (such as your PC's local IP address).

### Option A: Quick HTTPS Tunnel (Easiest)
1. Start a local server on your PC (e.g., `npx serve -p 8080 .` or VS Code Live Server on port `5500`).
2. Expose it over HTTPS using **ngrok** or **Cloudflare Tunnel**:
   ```bash
   npx ngrok http 8080
   # or
   cloudflared tunnel --url http://localhost:8080
   ```
3. Open the generated `https://...` URL in the **Meta Quest Browser** inside your Meta Quest 3 headset.
4. Click **ENTER VR (QUEST 3)** on the main menu.

### Option B: Local HTTPS Server with Self-Signed Certificate
1. Using `http-server` with SSL:
   ```bash
   npx http-server -S -C cert.pem -K key.pem -p 8443
   ```
   (Or use [mkcert](https://github.com/FiloSottile/mkcert) or Caddy.)
2. On your Meta Quest 3 (connected to the same Wi-Fi), open `https://<YOUR_PC_IP>:8443` in the Meta Quest Browser and accept the local certificate warning.
3. Click **ENTER VR (QUEST 3)**.

### Option C: ADB Port Forwarding (USB Cable)
1. Connect Meta Quest 3 to your PC via USB with Developer Mode enabled.
2. Run:
   ```bash
   adb reverse tcp:8080 tcp:8080
   ```
3. In the Meta Quest Browser, visit `http://localhost:8080` (WebXR allows `localhost` without HTTPS!).

## Controls
| Action | Meta Quest 3 (VR) | Desktop |
| --- | --- | --- |
| Move | Left Thumbstick | W A S D / Arrows (+ Shift to Sprint) |
| Look / Turn | Head Tracking + Right Thumbstick | Mouse (Click screen to lock cursor) |
| Shoot | Right Trigger | Left Mouse Click |
| Reload | Right Grip or A Button | R |
| Switch Weapon | B Button or Left Grip | 1 / 2 or Mouse Wheel |
| Pause | Oculus/Meta Menu Button | ESC |
