# G-Bro PPG – Exact APK-Based Web Application & PWA

> **Tagline:** "Build. Code. Play."  
> **Version:** 1.1.0 (Production-Ready)  
> **Source Reference:** Android APK `G-Bro PPG.apk`

---

## 🌟 Overview

**G-Bro PPG** is a complete, production-ready, fully functional web application reconstructed directly from the original Android application `G-Bro PPG.apk`. It reproduces all original screens, menus, buttons, tools, programming environments, games, robot controllers, classroom management tools, and hardware communication protocols.

The application functions both as a **standalone Progressive Web App (PWA)** installable on mobile phones, tablets, and desktop computers, and as an interactive web app connected to physical G-Bro S3 hardware or the built-in **Virtual G-Bro S3 Board Simulator**.

---

## 🚀 Key Modules & Architecture

### 1. Main Home Dashboard (16 Feature Tiles)
1. **Block Coding (`/gppg#blocks`)**: Drag-and-drop visual programming using Google Blockly with custom G-Bro hardware blocks (Events, Lights, Sound, Sensors, Control, Logic, Math, Text, M2M, Header Pins, I2C).
2. **Code (`/gppg#code`)**: Full G-Script code editor with line numbering, syntax checking, AST compiler, error reporting, and live bytecode execution.
3. **AI Prompt (`/gppg#ai`)**: Natural-language prompt programming powered by Google Gemini and OpenAI to automatically generate valid G-Script code.
4. **My Programs (`/gppg#programs`)**: Persistent program manager supporting local saving, editing, running, deletion, JSON/TXT/GS file import and export, and sharing.
5. **LED Screen (`/gppg#led1`)**: Control Light 1 (IO10), Light 2 (IO11), and Light 3 (IO12) with individual brightness sliders, on/off switches, and blink triggers.
6. **Three LED Screen (`/gppg#led3`)**: RGB color mixer, preset color swatches, rainbow, pulse, blink effects, and traffic light demonstration.
7. **Buzzer & Piano (`/gppg#buzzer`)**: Buzzer on/off, beep, interactive Web Audio piano keyboard with octave shifting (C3..C6), Indian Sargam swaras (Sa..Ni), preset tunes, and sound effects.
8. **Sensor Interface (`/gppg#sensors`)**: Light sensor (IO13) with live percentage and raw readings, real-time HTML5 Canvas graph, touch pads 1–3 readings and recalibration, and header pin configuration (IO4..IO42) with digital input, pull-up, digital output, PWM, and CSV export.
9. **I2C Working (`/gppg#i2c`)**: I2C bus scanner with auto-detection of SSD1306 OLED (0x3C), register read/write, OLED lines 1–4 text display, and clear display.
10. **M2M Board-to-Board (`/gppg#m2m`)**: Machine-to-machine communication with group assignment, message broadcast, message counter, communication log, and quick commands (`color red`, `beep`, `go`, `stop`).
11. **AI Interface (`/gppg#aiface`)**: Hardware-triggered AI Q&A interface where the board program asks questions via `ask()` and receives AI-generated responses.
12. **API Interface / STEM Tutor (`/gppg#chat`)**: Educational STEM chat tutor supporting English and Tamil, explaining electronics, physics, math, and coding.
13. **Gaming Portal (`/gppg#games`)**: Four original arcade games:
    - **Flappy G-Bro**: Touch pad 1 or Space to flap.
    - **Dino Dash**: Touch pad 1 to jump, pad 2 to duck.
    - **Brick Breaker**: Touch pad 1 to move left, pad 3 to move right, pad 2 to launch.
    - **Simon Says**: Memory pattern game with sound and light feedback.
    - Includes on-screen touch pad controller and persistent high scores table.
14. **Webcam Colour (`/gppg#camera`)**: Real-time camera color detection with crosshair target, RGB color analysis, color hunt mode with random targets, and G-Script camera example.
15. **Connect (`/gppg#connect`)**: Complete G-Bro S3 board connection interface supporting Wi-Fi hotspot (`GPPG-XXXX`), local network hostname (`.local`), direct IP address, and school router Wi-Fi.
16. **Settings (`/gppg#settings`)**: Board hotspot settings, Wi-Fi channel, color order (GRB, RGB, RBG, GBR, BRG, BGR), I2C pin config, board identification, restart, OTA firmware update progress, Gemini & OpenAI API key configuration, WakeLock screen keep-awake, and speech synthesis.

### 2. Additional APK Modules
- **Robot Control Module (`/robot`)**: 4-tab robot interface:
  - **Drive**: Forward, backward, turn left, turn right, turn around, stand still, movement speed slider.
  - **Fun**: Gestures (wave, dance, say no, hands up), facial expressions (happy, surprised, sad, angry, sleepy, thinking), looking direction.
  - **Home**: Relay switches (light, fan, TV, pump), status indicators.
  - **Robot**: Connection setup, motor calibration, left/right wheel testing, 90-degree spin, firmware update from `.bin`, emergency STOP.
- **Link X Control Module (`/control`)**: English and Tamil language selection, movement controls, arm and hand gestures (reach out, grip open/close, fist, point, thumbs up, peace, pinch, rock, relax), head movement, voice commands, and speech triggers.
- **GBro Class Module (`/class`)**: 6-tab classroom management system:
  - **Boards**: Multi-board identification, renaming, sound on/off, bulk firmware updates.
  - **Quiz**: Multiple-choice question presenter, answer reveal, score tracking, sample questions.
  - **Poll**: Instant classroom polling with live vote tallies.
  - **Attendance**: Student attendance recording and CSV export.
  - **Reaction Race**: Multi-board reaction timer with false-start detection.
  - **Light**: Real-time classroom ambient light monitoring and recording graph.
- **Server Settings & Voice AI (`/app.html` & `/voice`)**: AI provider configuration, Whisper speech-to-text models, voice testing, device tokens, and communication logs.

---

## 🔧 Technical Stack

- **Frontend**: Responsive Dark UI (`#0d1117`, `#161b24`, `#1e2531`, `#ffb020`), HTML5 Canvas, Google Blockly, Web Audio API, Web Speech API, Screen WakeLock API, MediaDevices Camera API.
- **PWA**: `manifest.webmanifest`, `sw.js` Service Worker with cache-first and background-sync offline capabilities, responsive viewport, maskable icons.
- **Backend**: Node.js HTTP/1.1 and RFC 6455 WebSocket Server (`ws://localhost:3000/ws/:id`).
- **Database**: Persistent storage with Node 24 native SQLite engine (`node:sqlite`).
- **Virtual G-Bro S3 Hardware**: Built-in Virtual Board Simulator running GVM (G-Bro Virtual Machine) executing compiled bytecode in real-time.
- **AI Integrations**: Server-side proxies for Google Gemini and OpenAI ChatGPT.

---

## 📦 Installation & Quick Start

### Prerequisites
- Node.js v20+ or v24+ (v24 recommended for built-in SQLite).

### 1. Clone & Navigate
```bash
cd "d:/zorvian_projects/G-Bro PPG"
```

### 2. Run the Server
```bash
npm start
```
*Or on Windows, simply double-click `start-server.bat`.*

### 3. Open in Browser
Open: [http://localhost:3000](http://localhost:3000)

---

## 📱 PWA Installation Instructions

### Desktop (Chrome / Edge)
1. Navigate to [http://localhost:3000](http://localhost:3000).
2. Click the **"⬇️ Install"** button in the top navigation bar or the install icon in your browser's address bar.
3. The app will open in a clean, standalone, chromeless application window.

### Android (Chrome)
1. Open [http://localhost:3000](http://localhost:3000) (or your local IP address).
2. Tap the **"Install G-Bro PPG"** banner or select **"Install app"** from the Chrome menu (⋮).

### iOS (Safari)
1. Open the URL in Safari.
2. Tap the **Share** button (box with upward arrow).
3. Tap **"Add to Home Screen"**.

---

## 🧪 Running Automated Tests

Run the complete test suite:
```bash
npm test
```

This verifies:
1. G-Script compiler and all 47 built-in functions.
2. All 10 G-Script example programs.
3. Syntax error detection with line and column reporting.
4. Virtual Board hardware commands and GVM bytecode execution.
5. SQLite database operations and high score persistence.
6. Public static assets and PWA manifest integrity.

---

## 🔌 Hardware Connection Protocol

When connecting a physical G-Bro S3 (ESP32-S3) board:
1. Power on the board.
2. Connect to the board's Wi-Fi hotspot (`GPPG-XXXX`).
3. Open the **Connect** screen in the application.
4. Enter the board IP (`192.168.4.1` for hotspot, or local IP if joined to school Wi-Fi).
5. Click **Connect**. All hardware commands and sensor events will immediately route to the physical board!
