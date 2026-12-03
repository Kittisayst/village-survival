# ແຜນການພັດທະນາໂປຣເຈັກ (Technical & Development Plan)
**ຊື່ໂປຣເຈັກ (Working Title):** Village Survival 3D (ເກມສ້າງເມືອງ ແລະ ເອົາຊີວິດລອດແບບ Top-Down)  
**ປະເພດ:** 3D Top-Down City Builder / Colony Survival  
**ແພລັດຟອມ:** Web Browser (Desktop & Laptop)

---

## 1. ລະບົບທີ່ຕ້ອງໃຊ້ພາຍໃນເກມ (Core Systems)
ເພື່ອໃຫ້ເກມສາມາດຫຼິ້ນໄດ້ຄົບວົງຈອນ ຕ້ອງພັດທະນາ 9 ລະບົບຫຼັກດັ່ງນີ້:
1. **Grid & Map System:** ລະບົບແຜນທີ່ຕາຕະລາງ 2D/3D ສຳລັບກວດສອບພື້ນທີ່ວ່າງ, ແຫຼ່ງຊັບພະຍາກອນ (ປ່າໄມ້, ຫີນ, ນ້ຳ) ແລະ ການວາງອາຄານ.
2. **Building & Upgrade System:** ລະບົບວາງແຜນກໍ່ສ້າງ (Ghost Preview), ການກໍ່ສ້າງໂດຍຊ່າງ (Construction Progress), ແລະ ການອັບເກດອາຄານ (Lv.1 → Lv.2 → Lv.3).
3. **Resource & Economy System:** ລະບົບຈັດການຊັບພະຍາກອນ (ໄມ້, ຫີນ, ອາຫານ, ຟືນ, ເຫຼັກ), ຄວາມຈຸສາງເກັບຂອງ, ແລະ ອັດຕາການຜະລິດ/ບໍລິໂພກ.
4. **Villager AI & Job Assignment System:** ລະບົບກຳນົດໜ້າທີ່ໃຫ້ຊາວບ້ານ (ຕັດໄມ້, ຂຸດຫີນ, ເຮັດນາ, ຕັດຟືນ, ຊ່າງກໍ່ສ້າງ, ທະຫານ) ພ້ອມ Finite State Machine (FSM).
5. **Pathfinding System:** ລະບົບຄຳນວນເສັ້ນທາງ (A* Algorithm) ເພື່ອໃຫ້ຊາວບ້ານ, ທະຫານ, ສັດປ່າ ແລະ ໂຈນປ່າ ຍ່າງຫຼົບສິ່ງກີດຂວາງໄດ້.
6. **Time, Weather & Season System:** ລະບົບນັບມື້/ຄືນ, ການປ່ຽນແປງ 4 ລະດູການ (ໃບໄມ້ປົ່ງ, ຮ້ອນ, ໃບໄມ້ຫຼົ່ນ, ໜາວ), ອຸນຫະພູມ, ແສງ-ເງົາ ແລະ ເອັບເຟັກຫິມະ/ຝົນ.
7. **Survival Needs System:** ລະບົບຄວາມຕ້ອງການຂອງຊາວບ້ານ (ຄວາມຫິວ, ຄວາມອົບອຸ່ນ, ພະລັງຊີວິດ HP).
8. **Combat & Threat System:** ລະບົບການເກີດຂອງສັດປ່າ/ໂຈນປ່າ (Wave Spawner), ການຕໍ່ສູ້ໄລຍະໃກ້/ໄກ (ທະຫານ, ຫໍຄອຍທະນູ), ແລະ ລະບົບເລືອດຂອງອາຄານ.
9. **Save/Load & UI System:** ລະບົບບັນທຶກເກມ (LocalStorage / JSON) ແລະ ໜ້າຈໍ HUD ຄວບຄຸມເກມ.

---

## 2. Tech Stack (ເຕັກໂນໂລຊີທີ່ໃຊ້)

| ໝວດໝູ່ | ເຄື່ອງມື / Library | ເຫດຜົນໃນການເລືອກໃຊ້ |
| :--- | :--- | :--- |
| **Build Tool** | **Vite** | ລັນໄວ, Hot Module Replacement (HMR) ທັນໃຈ, ຕັ້ງຄ່າງ່າຍ. |
| **Frontend Framework** | **React 18+ & TypeScript** | ໃຊ້ສ້າງ UI/HUD ທີ່ຊັບຊ້ອນໄດ້ງ່າຍ ແລະ TypeScript ຊ່ວຍປ້ອງກັນ Bug ໃນຂໍ້ມູນເກມ. |
| **3D Engine** | **Three.js** + **@react-three/fiber (R3F)** | ຂຽນ Three.js ໃນຮູບແບບ React Component ໄດ້ສະດວກ (ຫຼື ໃຊ້ Vanilla Three.js ແຍກຈາກ React ກໍໄດ້ ແຕ່ R3F ຈະເຊື່ອມກັບ State ງ່າຍກວ່າ). |
| **3D Helpers** | **@react-three/drei** | ມີຕົວຊ່ວຍສຳເລັດຮູບເຊັ່ນ `OrbitControls`, `useGLTF`, `Instances`, `Html`, `Sky`. |
| **State Management** | **Zustand** | ເບົາ, ໄວ, ສາມາດອ່ານ-ຂຽນ State ນອກ React Component (ໃນ Game Loop 60fps) ໄດ້ໂດຍບໍ່ເຮັດໃຫ້ UI ກະຕຸກ. |
| **Styling (UI)** | **Tailwind CSS** + **Lucide React** | ອອກແບບ HUD, ປຸ່ມກົດ, ໜ້າຕ່າງຈັດການຊາວບ້ານໄດ້ໄວ ແລະ ມີໄອຄອນສວຍງາມ. |
| **Pathfinding** | **easystarjs** ຫຼື **pathfinding** | ຄຳນວນເສັ້ນທາງ A* ເທິງ Grid 2D ໄດ້ໄວ ແລະ ຮອງຮັບ Asynchronous. |
| **Audio** | **Howler.js** | ຈັດການສຽງເພງພື້ນຫຼັງ (BGM), ສຽງບັນຍາກາດລະດູການ, ແລະ ສຽງ Effect (SFX). |
| **Performance** | **InstancedMesh (Three.js)** | ໃຊ້ Render ຕົ້ນໄມ້, ກ້ອນຫີນ, ຫຼື ກຳແພງຈຳນວນຫຼາຍໃນ Draw Call ດຽວ ເພື່ອໃຫ້ເກມລື່ນ 60 FPS. |

---

## 3. System Architecture (ສະຖາປັດຕະຍະກຳລະບົບ)

ເພື່ອບໍ່ໃຫ້ເກມກະຕຸກເມື່ອມີຊາວບ້ານ ແລະ ສັດຕູຫຼາຍສິບຄົນ ເຮົາຈະໃຊ້ຫຼັກການ **Decoupled Simulation & Rendering**:

```text
+-------------------------------------------------------------------+
|                        REACT UI LAYER (HUD)                       |
|  [Top Bar: Resources/Season] [Bottom: Build Menu] [Job Manager]   |
+---------------------------------+---------------------------------+
                                  | (Subscribe เฉพาะค่าที่จำเป็น)
                                  v
+-------------------------------------------------------------------+
|                     ZUSTAND GLOBAL STORE                          |
|  - Resources (wood, stone, food, firewood)                        |
|  - GameTime (day, season, speed: 0x/1x/2x)                        |
|  - Entities Map (buildings, villagers, enemies)                   |
|  - UI State (selectedTool, selectedEntityId)                      |
+---------------------------------+---------------------------------+
                                  ^
                                  | (Update ทุก Frame / Tick)
+-------------------------------------------------------------------+
|                 GAME SIMULATION ENGINE (Pure TS)                  |
|  - TimeManager (Day/Season transitions)                           |
|  - GridManager (Walkable matrix & A* Pathfinding)                 |
|  - VillagerAIManager (FSM: Idle -> Move -> Work -> Return)        |
|  - CombatManager (Targeting, Damage, Wave Spawner)                |
+---------------------------------+---------------------------------+
                                  | (Sync Position/Rotation/Anim)
                                  v
+-------------------------------------------------------------------+
|                   THREE.JS / R3F RENDER LAYER                     |
|  - Terrain & Grid Highlight                                       |
|  - InstancedMesh (Trees, Rocks, Snow particles)                   |
|  - Dynamic Meshes (Buildings, Villagers, Soldiers, Enemies)       |
|  - Lighting & Shadows (Sun/Moon DirectionalLight)                 |
+-------------------------------------------------------------------+
```

**ຫຼັກການສຳຄັນ:**
* **ຢ່າເກັບຕຳແໜ່ງ $(x, y, z)$ ທີ່ປ່ຽນທຸກເຟຣມໄວ້ໃນ React `useState`!** ໃຫ້ອັບເດດຕຳແໜ່ງຂອງ 3D Mesh ໂດຍກົງຜ່ານ `useRef` ພາຍໃນ `useFrame` (Game Loop) ແລະ ອັບເດດ Zustand ສະເພາະເມື່ອມີການປ່ຽນແປງສຳຄັນ (ເຊັ່ນ: ຊັບພະຍາກອນເພີ່ມ, ອາຄານສ້າງສຳເລັດ, ຊາວບ້ານເສຍເລືອດ).

---

## 4. ໂຄງສ້າງໂປຣເຈັກ (Project Folder Structure)

```text
village-survival-3d/
├── public/
│   ├── models/                 # ໄຟລ໌ 3D (.glb) ແຍກຕາມໝວດໝູ່
│   │   ├── buildings/          # house_lv1.glb, house_lv2.glb, barracks.glb, tower.glb
│   │   ├── characters/         # villager.glb, soldier.glb, bandit.glb, wolf.glb
│   │   └── nature/             # tree_pine.glb, rock.glb, berry_bush.glb
│   ├── textures/               # ພື້ນຜິວ (Ground, Snow, Grass)
│   └── audio/                  # ໄຟລ໌ສຽງ (.mp3 / .ogg)
├── src/
│   ├── components/
│   │   ├── canvas/             # ອົງປະກອບ 3D ທັງໝົດ (Three.js / R3F)
│   │   │   ├── GameScene.tsx   # Scene ຫຼັກ, Camera, Controls, Lighting
│   │   │   ├── Terrain.tsx     # ພື້ນດິນ ແລະ ລະບົບ Grid Raycast
│   │   │   ├── NatureLayer.tsx # ຕົ້ນໄມ້, ກ້ອນຫີນ (InstancedMesh)
│   │   │   ├── BuildingLayer.tsx
│   │   │   ├── UnitLayer.tsx   # ຊາວບ້ານ, ທະຫານ, ສັດຕູ
│   │   │   └── WeatherFX.tsx   # ຫິມະ, ຝົນ
│   │   └── ui/                 # ອົງປະກອບ UI 2D (HTML/Tailwind)
│   │       ├── TopBar.tsx      # ສະແດງຊັບພະຍາກອນ, ລະດູການ, ຄວາມໄວເກມ
│   │       ├── BuildMenu.tsx   # ເມນູເລືອກສ້າງອາຄານ
│   │       ├── JobPanel.tsx    # ໜ້າຕ່າງກຳນົດອາຊີບຊາວບ້ານ
│   │       ├── Inspector.tsx   # ຂໍ້ມູນອາຄານ/ຕົວລະຄອນເມື່ອຄລິກ (ປຸ່ມ Upgrade)
│   │       └── GameOverModal.tsx
│   ├── engine/                 # Logic ຂອງເກມ (Pure TypeScript ບໍ່ປົນກັບ React)
│   │   ├── GameLoop.ts         # ຕົວຄວບຄຸມ Tick ຂອງເກມ
│   │   ├── GridManager.ts      # ຈັດການ Grid ແລະ A* Pathfinding
│   │   ├── VillagerAI.ts       # State Machine ຂອງຊາວບ້ານ
│   │   ├── CombatSystem.ts     # ລະບົບຕໍ່ສູ້ ແລະ Wave ໂຈນ/ສັດປ່າ
│   │   └── SeasonManager.ts    # ຄຳນວນລະດູການ ແລະ ອຸນຫະພູມ
│   ├── store/
│   │   ├── useGameStore.ts     # Zustand store ຫຼັກ
│   │   └── useUIStore.ts       # Zustand store ສຳລັບ UI state
│   ├── data/                   # ຂໍ້ມູນ Config ຂອງເກມ (ປັບສົມດຸນງ່າຍ)
│   │   ├── buildingsConfig.ts  # ລາຄາ, HP, ລະດັບ Upgrade ຂອງແຕ່ລະອາຄານ
│   │   ├── jobsConfig.ts       # ຄວາມໄວໃນການເຮັດວຽກຂອງແຕ່ລະອາຊີບ
│   │   └── wavesConfig.ts      # ຂໍ້ມູນ Wave ຂອງສັດປ່າ ແລະ ໂຈນປ່າ
│   ├── types/
│   │   └── game.types.ts       # TypeScript Interfaces ທັງໝົດ
│   ├── utils/
│   │   └── audioManager.ts     # ຕົວຄວບຄຸມ Howler.js
│   ├── App.tsx
│   └── main.tsx
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 5. ລາຍການ Assets ທັງໝົດທີ່ຕ້ອງມີ (Asset Checklist)
*ແນະນຳໃຫ້ໃຊ້ສະໄຕລ໌ **Low-Poly** (ນາມສະກຸນ `.glb` ທີ່ບີບອັດດ້ວຍ Draco) ເພື່ອໃຫ້ໂຫຼດໄວ ແລະ ຮອງຮັບຈຳນວນຍູນິດຫຼາຍໆ ໄດ້. ແຫຼ່ງໂຫຼດຟຣີ: Kenney.nl (Fantasy Town Kit, Nature Kit), Quaternius, Poly Pizza.*

### A. ໂມເດວອາຄານ (Buildings - `.glb`)
- [ ] **Town Hall / Storage (ສາງກາງໝູ່ບ້ານ):** Lv.1, Lv.2
- [ ] **House (ເຮືອນພັກຊາວບ້ານ):** Lv.1 (ໄມ້), Lv.2 (ຫີນ), Lv.3 (ເຮືອນໃຫຍ່)
- [ ] **Farm / Crop Field (ໄຮ່ນາ):** ສະຖານະພືດ 3 ໄລຍະ (ຫວ່ານ, ກຳລັງໃຫຍ່, ພ້ອມເກັບກ່ຽວ)
- [ ] **Lumberjack Hut (ກະຕູບຕັດໄມ້/ຕັດຟືນ):** Lv.1, Lv.2
- [ ] **Barracks (ຄ້າຍຝຶກທະຫານ):** Lv.1, Lv.2
- [ ] **Watchtower (ຫໍຄອຍຍິງທະນູ):** Lv.1, Lv.2
- [ ] **Wooden Wall / Gate (ຮົ້ວໄມ້ & ປະຕູ):** ແບບຊື່, ແບບມຸມ, ແບບປະຕູ
- [ ] **Construction Site (ໄຊຕ໌ກໍ່ສ້າງ):** ໂຄງໄມ້ສຳລັບສະແດງຕອນກຳລັງສ້າງ

### B. ໂມເດວຕົວລະຄອນ ແລະ ສັດ (Characters & Enemies - `.glb` + Animations)
*Animations ພື້ນຖານທີ່ຕ້ອງມີ: `Idle`, `Walk/Run`, `Work/Attack`, `Die`*
- [ ] **Villager (ຊາວບ້ານ):** ຕົວລະຄອນພື້ນຖານ (ອາດຈະໃຊ້ສີເສື້ອ/ໝວກແຍກອາຊີບ)
- [ ] **Soldier (ທະຫານດາບ/ໂລ່):** ໃສ່ເກາະ, ຖືດາບ
- [ ] **Archer (ພົນທະນູ):** ຖືຄັນທະນູ
- [ ] **Wild Animal (ສັດປ່າ):** ໝາປ່າ (Wolf), ໝີ (Bear)
- [ ] **Bandit (ໂຈນປ່າ):** ໂຈນຖືຂວານ/ດາບ, ຫົວໜ້າໂຈນ

### C. ທຳມະຊາດ ແລະ ສິ່ງແວດລ້ອມ (Environment - `.glb`)
- [ ] ຕົ້ນໄມ້ (Pine Tree, Oak Tree) 2-3 ແບບ + ຕໍໄມ້ (Stump)
- [ ] ກ້ອນຫີນ / ບໍ່ແຮ່ເຫຼັກ (Rock, Iron Ore) 2-3 ແບບ
- [ ] ພຸ່ມໝາກໄມ້ປ່າ (Berry Bush) ສຳລັບເກັບອາຫານຊ່ວງຕົ້ນເກມ

### D. ສຽງ (Audio - `.mp3` / `.ogg`)
- [ ] **BGM:** ເພງບັນຍາກາດໝູ່ບ້ານ (ສະບາຍໆ), ເພງຕອນລະດູໜາວ, ເພງຕອນໂຈນບຸກ
- [ ] **SFX ກໍ່ສ້າງ/UI:** ສຽງຄລິກປຸ່ມ, ສຽງວາງອາຄານ, ສຽງຄ້ອນຕອກຕະປູ, ສຽງ Upgrade ສຳເລັດ
- [ ] **SFX ວຽກ:** ສຽງຕັດໄມ້, ສຽງຂຸດຫີນ
- [ ] **SFX ຕໍ່ສູ້:** ສຽງດາບຟັນ, ສຽງຍິງທະນູ, ສຽງໝາປ່າຫອນ, ສຽງແກເຕືອນໄພ (Raid Horn)

---

## 6. ແຜນການພັດທະນາແຕ່ລະ Phase (Development Roadmap)

### Phase 1: ພື້ນຖານໂປຣເຈັກ, ກ້ອງ ແລະ ລະບົບ Grid (Foundation)
*ເປົ້າໝາຍ: ມີແຜນທີ່ 3D ທີ່ເລື່ອນກ້ອງໄດ້ ແລະ ສາມາດວາງອາຄານລົງຕາຕະລາງໄດ້.*
- [x] **1.1 Setup Project:** ສ້າງໂປຣເຈັກດ້ວຍ Vite + React + TypeScript, ຕິດຕັ້ງ Three.js, R3F, Drei, Zustand, Tailwind CSS.
- [x] **1.2 Camera & Controls:** ຕັ້ງຄ່າກ້ອງ Top-Down (Perspective 45°), ເລື່ອນກ້ອງດ້ວຍ WASD/ເມົ້າຂວາ, ຊູມເຂົ້າ-ອອກ, ຈຳກັດຂອບເຂດກ້ອງ.
- [x] **1.3 Grid & Terrain:** ສ້າງພື້ນດິນ $50 	imes 50$, ລະບົບ `GridManager` ເກັບຂໍ້ມູນແຕ່ລະຊ່ອງ (ວ່າງ/ບໍ່ວ່າງ) ແລະ ສ້າງປ່າໄມ້/ກ້ອນຫີນແບບສຸ່ມ.
- [x] **1.4 Building Placement:** ລະບົບ Raycast ເມົ້າ, ສະແດງ Ghost Preview (ຂຽວ/ແດງ) ແລະ ຄລິກວາງອາຄານລົງ Grid ໄດ້.

### Phase 2: ລະບົບຊັບພະຍາກອນ, AI ຊາວບ້ານ ແລະ ການກຳນົດອາຊີບ (Core Economy)
*ເປົ້າໝາຍ: ຊາວບ້ານສາມາດຍ່າງໄປເຮັດວຽກຕາມໜ້າທີ່ທີ່ຜູ້ຫຼິ້ນມອບໝາຍ ແລະ ຫາຊັບພະຍາກອນເຂົ້າເມືອງໄດ້.*
- [x] **2.1 Pathfinding Integration:** ຕິດຕັ້ງ `easystarjs` ເຊື່ອມກັບ `GridManager` ເພື່ອໃຫ້ຍູນິດຍ່າງຫຼົບອາຄານໄດ້.
- [x] **2.2 Villager AI (FSM):** ຂຽນ State Machine (`IDLE` → `MOVE_TO_TARGET` → `WORK` → `RETURN_TO_STORAGE`).
- [x] **2.3 Job Assignment UI:** ສ້າງໜ້າຕ່າງ UI ໃຫ້ຜູ້ຫຼິ້ນກົດ `+` / `-` ແບ່ງຊາວບ້ານໄປເປັນ ຄົນຕັດໄມ້, ຂຸດຫີນ, ຊາວນາ, ຊ່າງກໍ່ສ້າງ.
- [x] **2.4 Construction & Upgrade:** ປ່ຽນຈາກວາງແລ້ວສຳເລັດເລີຍ ເປັນໃຫ້ "ຊ່າງກໍ່ສ້າງ" ຍ່າງມາສ້າງຈົນຄົບ 100%, ແລະ ເພີ່ມປຸ່ມ Upgrade ອາຄານໃນໜ້າຕ່າງ Inspector.

### Phase 3: ລະບົບລະດູການ ແລະ ການເອົາຊີວິດລອດ (Seasons & Survival)
*ເປົ້າໝາຍ: ເກມມີຄວາມທ້າທາຍດ້ານເວລາ, ອາຫານ ແລະ ລະດູໜາວ.*
- [x] **3.1 Day/Night & Season Cycle:** ສ້າງລະບົບນັບມື້ (ເຊັ່ນ: 5 ມື້ = 1 ລະດູການ), ປັບແສງຕາເວັນ ແລະ ປຸ່ມເລັ່ງຄວາມໄວເກມ (`Pause`, `1x`, `2x`).
- [x] **3.2 Visual Season Changes:** ປ່ຽນສີພື້ນດິນ/ໃບໄມ້ຕາມລະດູການ ແລະ ເພີ່ມ Particle ຫິມະຕົກໃນລະດູໜາວ.
- [x] **3.3 Villager Needs:** ເພີ່ມຄ່າ `Hunger` (ຄວາມຫິວ) ແລະ `Warmth` (ຄວາມອົບອຸ່ນ). ຊາວບ້ານຕ້ອງກິນອາຫານທຸກມື້ ແລະ ໃຊ້ຟືນໃນລະດູໜາວ.
- [x] **3.4 Population Growth:** ຖ້າມີເຮືອນວ່າງ ແລະ ອາຫານພຽງພໍ ໃຫ້ມີຊາວບ້ານໃໝ່ເກີດຂຶ້ນ ຫຼື ຍ້າຍເຂົ້າມາຢູ່.

### Phase 4: ລະບົບທະຫານ, ການປ້ອງກັນ ແລະ ໄພຄຸກຄາມ (Combat & Threats)
*ເປົ້າໝາຍ: ມີສັດປ່າ ແລະ ໂຈນປ່າມາບຸກ, ຜູ້ຫຼິ້ນສາມາດສ້າງທະຫານ ແລະ ຫໍຄອຍປ້ອງກັນໝູ່ບ້ານໄດ້.*
- [x] **4.1 Barracks & Soldiers:** ລະບົບຝຶກຊາວບ້ານໃຫ້ເປັນທະຫານ (ດາບ/ທະນູ) ທີ່ສາມາດລາດຕະເວນ ຫຼື ສັ່ງໃຫ້ຍ່າງໄປຈຸດປ້ອງກັນໄດ້.
- [x] **4.2 Defense Structures:** ສ້າງກຳແພງໄມ້ (ກັ້ນສັດຕູ) ແລະ ຫໍຄອຍທະນູ (ຍິງສັດຕູອັດຕະໂນມັດໃນໄລຍະ).
- [x] **4.3 Wildlife & Bandit Waves:** ລະບົບ Spawn ໝາປ່າ (ຕອນກາງຄືນ/ລະດູໜາວ) ແລະ ໂຈນປ່າ (ມາເປັນ Wave ພ້ອມແຈ້ງເຕືອນ).
- [x] **4.4 Combat Logic:** ລະບົບ HP Bar ເທິງຫົວ, ການຄຳນວນ Damage, ການຕາຍ, ແລະ ເງື່ອນໄຂ Game Over (ເມື່ອຊາວບ້ານຕາຍໝົດ ຫຼື Town Hall ຖືກທຳລາຍ).

### Phase 5: ໃສ່ໂມເດວ 3D ແທ້, ສຽງ ແລະ ປັບແຕ່ງ UI (Art, Audio & Polish)
*ເປົ້າໝາຍ: ປ່ຽນຈາກກ່ອງ Prototype ໃຫ້ກາຍເປັນເກມທີ່ສວຍງາມໜ້າຫຼິ້ນ.*
- [x] **5.1 3D Asset Integration:** ນຳເຂົ້າໄຟລ໌ `.glb` ທັງໝົດ ແລະ ເຊື່ອມ Animation (`Idle`, `Walk`, `Attack`).
- [x] **5.2 Audio System:** ໃສ່ເພງ BGM ແລະ ສຽງ SFX ດ້ວຍ Howler.js ພ້ອມປຸ່ມປັບສຽງ.
- [x] **5.3 UI/UX Polish:** ເພີ່ມ Tooltip ບອກລາຄາອາຄານ, ແຈ້ງເຕືອນ (Notifications) ເຊັ່ນ "ລະດູໜາວໃກ້ເຂົ້າມາແລ້ວ!", "ໂຈນປ່າກຳລັງບຸກ!".
- [x] **5.4 Save/Load System:** ບັນທຶກສະຖານະເກມລົງ `localStorage` ເພື່ອກັບມາຫຼິ້ນຕໍ່ໄດ້.

### Phase 6: ທົດສອບ, ປັບສົມດຸນ ແລະ ປ່ອຍໃຫ້ຫຼິ້ນ (Testing & Deployment)
- [x] **6.1 Performance Optimization:** ກວດສອບ FPS, ໃຊ້ InstancedMesh ໃຫ້ຄຸ້ມຄ່າ, ຫຼຸດຂະໜາດ Texture/Model.
- [x] **6.2 Initial Core Systems:** ກອງໄຟ, ຄົນພະເນຈອນ, ອຸປະກອນຂັ້ນ 1, RPG Stats, Bonfire 2 UI, ແຫຼ່ງຫີນ/ເຫຼັກ 2×2.
- [ ] **6.3 Build & Deploy:** `npm run build` ແລະ Deploy ຂຶ້ນ Vercel, Netlify, ຫຼື GitHub Pages.

---

## 7. ແຜນການປັບປຸງສົມດຸນ ແລະ ຂະຫຍາຍລະບົບ v2.0 (ອີງຕາມ GDD v2.0)

ແບ່ງອອກເປັນ **7 ຂັ້ນຕອນຍ່ອຍ (Phase 7.1 – 7.7)** ເພື່ອພັດທະນາ ແລະ ກວດສອບ build ໃຫ້ສະຖຽນທີລະຂັ້ນ:

### Phase 7.1: Building Caps, Multi-Prerequisites & Storage Roles
- [x] ເພີ່ມ `maxCount` (ຂີດຈຳກັດຈຳນວນສູງສຸດ) ແລະ `requiresBuildings?: BuildingType[]` (ຫຼາຍເງື່ອນໄຂພ້ອມກັນ + `upgradeRequires` ສຳລັບ Lv.2/Lv.3) ໃນ `buildingsConfig.ts` & `useGameStore.ts`.
- [x] ສະແດງປ້າຍຈຳນວນ (`1/2`) ແລະ ເງື່ອນໄຂທີ່ຍັງຂາດໃນ `BuildPanel.tsx` & `BuildingPanel.tsx`.
- [x] ເພີ່ມຄວາມຈຸອາຫານ `+50/+100` ໃຫ້ `ໂຮງເກັບຂອງປ່າ`, ຈຸດສົ່ງໄມ້ໃຫ້ `ໂຮງຕັດຟືນ`, ແລະ ຄວາມຈຸສາງກາງ `250 / 500 / 900 / 1,500`.
- [x] ເພີ່ມລະບົບ **ຕົ້ນໄມ້ເກີດໃໝ່ຕາມທຳມະຊາດ** ໃນລະດູໃບໄມ້ປົ່ງ/ຮ້ອນ (`SeasonManager.ts`).

### Phase 7.2: ພືດປ່າຕາມລະດູ (`🍄 ເຫັດປ່າ`, `🌿 ສະໝຸນໄພ`) & ໂຮງຢາສະໝຸນໄພ (`apothecary` + `healer`)
- [x] ເພີ່ມຊັບພະຍາກອນ `herb` (`🌿 ສະໝຸນໄພ`) + Nature nodes `mushroom` (ໃບໄມ້ຫຼົ່ນ) & `herb` (ໃບໄມ້ປົ່ງ/ຮ້ອນ) + ໂມເດວ 3D ດ້ວຍ Blender (`mushroom.glb`, `herb_bush.glb`, `apothecary_lv1/2.glb` + thumbnails + portrait `healer.png`).
- [x] ເພີ່ມອາຄານ `apothecary` (`ໂຮງຢາສະໝຸນໄພ`, ສູງສຸດ 1 ຫຼັງ, ຕ້ອງມີ `ໂຮງເກັບຂອງປ່າ`) ແລະ ອາຊີບ `healer` (`ໝໍຢາ`).
- [x] ປັບ `VillagerAI.ts`: ຊາວບ້ານ/ທະຫານທີ່ບາດເຈັບ (`HP < 60%`, ນອກການຕໍ່ສູ້) ຍ່າງມາ `ໂຮງຢາ` ເພື່ອໃຫ້ `ໝໍຢາ` ປິ່ນປົວດ້ວຍ `🌿 ສະໝຸນໄພ 1` (+50/+75 HP).

### Phase 7.3: ຖ່ານຫີນ (`coal`), ເໝືອງຖ່ານຫີນ (`coal_mine`) & ອຸປະກອນຂັ້ນ 1–2 ຄົບທຸກສາຍ
- [x] ເພີ່ມຊັບພະຍາກອນ `coal` (`⬛ ຖ່ານຫີນ`), ແຫຼ່ງຖ່ານຫີນ 2×2 (2 ຈຸດເທິງແຜນທີ່), ແລະ ອາຄານ `coal_mine` (`ເໝືອງຖ່ານຫີນ`, ຕ້ອງມີ `ສາງກາງ` + `ສາງເກັບເຄື່ອງ` + ໃກ້ແຫຼ່ງຖ່ານຫີນ ≤5 ຊ່ອງ) + ໂມເດວ 3D (`coal_deposit.glb`, `coal_mine_lv1/2.glb` + thumbnails).
- [x] ໃຫ້ `ຖ່ານຫີນ` ເປັນເຊື້ອໄຟສຳຮອງກອງໄຟອັດຕະໂນມັດ (`1 ຖ່ານຫີນ = 3 ຟືນ`) ເມື່ອຟືນບໍ່ພໍ.
- [x] ແຍກອາວຸດ & ເພີ່ມອຸປະກອນຂັ້ນ 2 (`14 ຊິ້ນ` ໃນ `equipment.ts`): `ເສື້ອໜັງ/ຂົນສັດໜາ`, `ເກາະເຫຼັກ/ເຫຼັກກ້າ`, `ດາບເຫຼັກ/ເຫຼັກກ້າ`, `ທະນູເຫຼັກ/ເຫຼັກກ້າ`, `ໂລ່ເຫຼັກ/ເຫຼັກກ້າ`, `ເຄື່ອງມືເຫຼັກ/ເຫຼັກກ້າ`, ແລະ **`🛒 ລໍ້ຍູ້ໄມ້ / ລໍ້ຍູ້ເຫຼັກກ້າ`** (ເພີ່ມຄວາມຈຸຂົນສົ່ງ 2× / 3× ພ້ອມໂມເດວ `handcart.glb` & ທ່າ `push_cart`) + `ໂຮງຫຍິບ Lv.2` + ແຖບ Tier 1 / Tier 2 ໃນ UI `ໂຮງສ້າງເຄື່ອງມື`.

### Phase 7.4: ຊາວບ້ານ — `10 Traits`, ປ້າຍ `⭐ ເໝາະສົມ` & `🛡️ ທະຫານໂລ່ (shieldbearer)`
- [x] ເພີ່ມ 4 ນິໄສໃໝ່ (`keen`, `brawny`, `gentle`, `clever`) ໃນ `villagerStats.ts` + ເຊື່ອມຜົນໃນ `VillagerAI.ts`.
- [x] ເພີ່ມລະບົບຄິດໄລ່ຄວາມເໝາະສົມ (`jobAffinityScore`) ແລະ ຈັດລຽງພ້ອມປ້າຍ `⭐ ເໝາະສົມ` ໃນ `WorkerPicker` (`BuildingPanel.tsx`).
- [x] ເພີ່ມອາຊີບ `shieldbearer` (`🛡️ ທະຫານໂລ່`, Base HP 220, ກັນ DMG -30%, `ຄ້າຍທະຫານ Lv.2`) + ປັບ `archer` Base HP ເປັນ 115 + ຮູບ portrait `shieldbearer.png`.

### Phase 7.5: ສັດປ່າ & ໂຈນປ່າ 4 ປະເພດ (`boar`, `alpha_wolf`, `bandit_archer`, `bandit_raider`)
- [x] ເພີ່ມ `🐗 ໝູປ່າ` (ສັດລ່າທີ່ສູ້ກັບຄືນໄດ້) & `🐺 ຈ່າຝູງໝາປ່າ` (ລະດູໜາວປີທີ 2+) + ເລື່ອນໝີຕົວທຳອິດຈາກຄືນ 3 → ຄືນ 5.
- [x] ເພີ່ມ `🏹 ໂຈນທະນູ` (ຍິງຂ້າມກຳແພງໄດ້, ປີ 2+) & `🪓 ໂຈນທຳລາຍກຳແພງ` (ຕີອາຄານ/ກຳແພງແຮງ 2×, ປີ 2–3+) + ປັບບອສ `HP 750` ພ້ອມລາງວັນ `ຖ່ານຫີນ`.

### Phase 7.6: ພາລະກິດ 4 ບົດ (29 Quests) & Save Migration
- [x] ອັບເດດ `quests.ts` & `guide.ts` ເປັນ 29 ພາລະກິດຕາມ GDD v2.0 (ລວມພາລະກິດຂະຫຍາຍທີ່ພັກ, ໂຮງຢາ, ເໝືອງເຫຼັກ, ເໝືອງຖ່ານຫີນ, ອຸປະກອນເຫຼັກກ້າ, ທະຫານໂລ່ & ພົນທະນູ).
- [x] ອັບເດດ `SaveSystem.ts` ໃຫ້ Migrate ເຊຟເກົ່າໄດ້ຢ່າງປອດໄພ (ເຕີມ `coal: 0`, `herb: 0`, `gender`, ອຸປະກອນໃໝ່ `0`, ແປງ `iron_weapon` → `iron_sword`).

### Phase 7.7: ລະບົບເພດ ຊາຍ/ຍິງ (`villager_female.glb` + Portraits) & ປັບປຸງ Animations
- [x] ເພີ່ມ `gender: 'male' | 'female'` ໃນ `VillagerEntity` (ກົງກັບຄຳນຳໜ້າ `ທ້າວ` / `ນາງ` ແລະ Migrate ເຊຟເກົ່າອັດຕະໂນມັດ).
- [x] ສ້າງ `villager_female.glb` (ມວຍຜົມລາວ + ສິ້ນ, ຮອງຮັບ `Hat_*`/`Gear_*`/`Tool_*`) ແລະ Render ຮູບໂປຣໄຟລ໌ແຍກຊາຍ/ຍິງ (`<job>_m.png` / `<job>_f.png`) ຄົບທັງ 14 ອາຊີບ.
- [x] ປັບປຸງ `CharacterModel.tsx` & `UnitLayer.tsx`: ເພີ່ມ `Walk Bounce`, `Shield Brace`, `Heavy Attack`, `Eat`, `Heal`, `Push Cart`, ແລະ `Hit Flash / Recoil`.
- [x] ກວດສອບ `npm run build` ແລະ ທົດສອບ Game Loop ຕັ້ງແຕ່ມື້ທີ 1 → ປີທີ 3.
