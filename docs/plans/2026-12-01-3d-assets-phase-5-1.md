# ສ້າງ assets 3D ທັງໝົດ (Phase 5.1)

- **Date:** 2026-12-01
- **Status:** planned
- **Project:** village-survival

## ເປົ້າໝາຍ (Goal)

ປ່ຽນຮູບຊົງ prototype ທັງໝົດເປັນໂມເດວ low-poly ທີ່ປັ້ນໃນ Blender ແລ້ວໂຫຼດເປັນ `.glb`, ພ້ອມ animation ຂອງຕົວລະຄອນ, ໂດຍບໍ່ປ່ຽນກົດຂອງເກມ.

## Context ປັດຈຸບັນ

- ກອງໄຟເຮັດແລ້ວ (ຍັງບໍ່ໄດ້ commit): `art/blender/campfire.blend` → `public/models/buildings/campfire.glb` → `CampfireModel.tsx`.
- `BuildingLayer.tsx` ແຕ້ມອາຄານດ້ວຍກ່ອງ ແລະ ກວຍ, ມີຖານຫີນ, ໂຄງກໍ່ສ້າງ, ສີຫຼັງຄາຕາມລະດູ ແລະ ລະດັບ.
- `NatureLayer.tsx` ແຕ້ມຕົ້ນໄມ້, ຫີນ, ແຮ່, ພຸ່ມໝາກໄມ້ ເປັນ mesh ແຍກແຕ່ລະອັນ. ຈາກຄ່າໃນ `generateNatureNodes()` ຄາດວ່າມີຕົ້ນໄມ້ຫຼາຍຮ້ອຍຕົ້ນ (ຍັງບໍ່ໄດ້ນັບ), ຕົ້ນລະ 3 mesh.
- `UnitLayer.tsx` ແຕ້ມຊາວບ້ານ ແລະ ສັດຕູດ້ວຍຮູບຊົງງ່າຍ. ການເຄື່ອນໄຫວມີແຕ່ກະໂດດ ແລະ ແກວ່ງເຄື່ອງມື. ສີເສື້ອມາຈາກ `JOBS_CONFIG`.
- `Terrain.tsx` ສະແດງ ghost preview ເປັນກ່ອງ.
- ຂະໜາດ: 1 ໜ່ວຍ = 1 ຊ່ອງ grid. ຂະໜາດຖານ ແລະ ຄວາມສູງຢູ່ໃນ `buildingsConfig.ts`.

## ແນວທາງ (Approach)

**ຂະບວນການຕໍ່ໂມເດວ** (ຄືກັບກອງໄຟ):
1. ປັ້ນດ້ວຍ Python ຜ່ານ Blender MCP, ໄຟລ໌ລະ asset ໃນ `art/blender/<ຊື່>.blend`. ລະດັບອັບເກດຢູ່ໄຟລ໌ດຽວກັນ.
2. ເບິ່ງຜົນໃນ Blender.
3. Export `.glb` ໄປ `public/models/{buildings,nature,characters}/`, ລວມ mesh ທີ່ບໍ່ເຄື່ອນໄຫວ.
4. ໃສ່ເຂົ້າເກມ, `npm run build`, ກວດໃນ browser, ໃຫ້ຜູ້ໃຊ້ເບິ່ງຮູບ.
5. Commit ເມື່ອຜ່ານແຕ່ລະຂັ້ນ ແລະ ຜູ້ໃຊ້ອະນຸມັດ.

**ກົດຮ່ວມ:**
- ຕາຕະລາງສີ ແລະ ຟັງຊັນສ້າງ material ຢູ່ `art/blender/common.py` ເພື່ອໃຫ້ທຸກໂມເດວສີເຂົ້າກັນ.
- ຊື່ material ທີ່ໂຄດຈະປ່ຽນສີ: `Roof`, `Foliage`, `FoliageTop`, `Crop`, `Tunic`.
- ຈຸດ origin ຢູ່ກາງຖານ, ຕິດພື້ນ. ໂມເດວບໍ່ເກີນຂະໜາດຖານໃນ config.
- ເພດານສາມຫຼ່ຽມ: ທຳມະຊາດ ≤ 150, ກຳແພງ ≤ 300, ອາຄານ ≤ 1,500, ຕົວລະຄອນ ≤ 800.
- ບໍ່ໃຊ້ texture ແລະ ບໍ່ບີບອັດ Draco (ໄຟລ໌ນ້ອຍຢູ່ແລ້ວ, ບໍ່ຕ້ອງເພີ່ມໄຟລ໌ decoder). ຕ່າງຈາກທີ່ `DEVELOPMENT_PLAN.md` ແນະນຳ.

## ຂັ້ນຕອນ (Steps)

0. **ພື້ນຖານຮ່ວມ:** commit ກອງໄຟ, ຂຽນ `common.py`, ສ້າງ component `GltfModel` (ໂຫຼດ, clone, ເງົາ, ປ່ຽນສີຕາມຊື່ material) ຈາກ `CampfireModel`.
1. **ເຮືອນພັກ Lv.1–3** ເປັນຕົວທົດສອບສະໄຕລ໌, ລວມຫິມະເທິງຫຼັງຄາລະດູໜາວ. ຢຸດໃຫ້ຜູ້ໃຊ້ອະນຸມັດກ່ອນເຮັດຕໍ່.
2. **ທຳມະຊາດ:** ຕົ້ນແປກ 2 ແບບ, ຫີນ 2 ແບບ, ແຮ່ເຫຼັກ, ພຸ່ມໝາກໄມ້ (ມີ/ບໍ່ມີໝາກ). ແຕ້ມດ້ວຍ `InstancedMesh`, ສີໃບຕາມລະດູ, ການຄລິກເລືອກຕ້ອງໃຊ້ໄດ້ຄືເກົ່າ.
3. **ອາຄານທີ່ເຫຼືອ:**
   - 3a. ໄຊຕ໌ກໍ່ສ້າງ (ຍືດຕາມຂະໜາດຖານ ແລະ ຄວາມຄືບໜ້າ)
   - 3b. ສາງກາງ Lv.1–3
   - 3c. ໄຮ່ນາ Lv.1–2 (ພືດປ່ຽນຕາມລະດູ)
   - 3d. ໂຮງຕັດຟືນ Lv.1–2
   - 3e. ຄ້າຍທະຫານ Lv.1–2
   - 3f. ຫໍຄອຍ Lv.1–2
   - 3g. ກຳແພງ Lv.1 ໄມ້, Lv.2 ຫີນ (ເຕັມຊ່ອງ ເພື່ອຕໍ່ກັນໄດ້ທຸກທິດ)
4. **ຄົນ:** ຊິ້ນສ່ວນແຂງແຍກກັນ (ຕົວ, ແຂນ, ຂາ), ເຄື່ອນໄຫວ `Idle`, `Walk`, `Work`, `Attack` ດ້ວຍໂຄດ. (ປ່ຽນຈາກໂຄງກະດູກ ແລະ clip: ງ່າຍກວ່າ ແລະ ຄວບຄຸມຕາມ `gameSpeed` ໄດ້ໂດຍກົງ.)
   - 4a. ຊາວບ້ານ (ສີເສື້ອຕາມອາຊີບ) ກັບຂອງທີ່ແບກ
   - 4b. ທະຫານ ແລະ ພົນທະນູ (ໝວກ, ໂລ່, ດາບ, ຄັນທະນູ)
   - 4c. ໂຈນ ແລະ ຫົວໜ້າໂຈນ
   - ໃນໂຄດ: `CharacterModel.tsx` ເລືອກທ່າຈາກ `state`, ຢຸດເມື່ອ pause.
5. **ສັດ:** ໝາປ່າ ແລະ ໝີ ພ້ອມ `Idle`, `Walk`, `Attack`.
6. **ເກັບວຽກ:** ghost preview ໃຊ້ໂມເດວແທ້ແບບໂປ່ງໃສ, ກວດ FPS ຕອນມີຄົນ ແລະ ສັດຕູຫຼາຍ (ໃຊ້ debug panel), ກວດກາງຄືນ ແລະ ທຸກລະດູ, ຕິກ 5.1 ແລະ 5.4 ໃນ `DEVELOPMENT_PLAN.md`.

## Files ທີ່ຈະຖືກກະທົບ

- `art/blender/common.py`, `art/blender/*.blend` — ໃໝ່, ຕົ້ນສະບັບໂມເດວ
- `public/models/{buildings,nature,characters}/*.glb` — ໃໝ່
- `src/components/canvas/GltfModel.tsx` — ໃໝ່, ໂຕໂຫຼດຮ່ວມ
- `src/components/canvas/CampfireModel.tsx` — ໃຊ້ໂຕໂຫຼດຮ່ວມ
- `src/components/canvas/BuildingLayer.tsx` — ປ່ຽນຮູບຊົງເປັນໂມເດວ
- `src/components/canvas/NatureLayer.tsx` — ໂມເດວ ແລະ instancing
- `src/components/canvas/UnitLayer.tsx` — ໂມເດວ ແລະ animation
- `src/components/canvas/Terrain.tsx` — ghost preview
- `DEVELOPMENT_PLAN.md` — ຕິກວຽກທີ່ແລ້ວ

`src/engine/`, `src/store/`, `src/data/` ແລະ ຮູບແບບໄຟລ໌ save ບໍ່ປ່ຽນ.

## ຄວາມສ່ຽງ / ຄຳຖາມທີ່ຍັງເປີດ (Risks / Open Questions)

- **ສັດ ແລະ animation** ເປັນສ່ວນຍາກສຸດ. ຖ້າບໍ່ຖືກໃຈ, ທາງເລືອກແມ່ນຊຸດ CC0 ຂອງ Quaternius ຫຼື Kenney (ຂໍອະນຸຍາດກ່ອນດາວໂຫຼດ).
- **ປະສິດທິພາບ:** ຕົວລະຄອນມີໂຄງກະດູກແຕ່ລະຕົວເພີ່ມ draw call. ຖ້າ FPS ຕົກ ຕ້ອງລວມ mesh ຫຼື ຫຼຸດເງົາ.
- **Instancing** ປ່ຽນວິທີເລືອກ ແລະ ລຶບຕົ້ນໄມ້, ຕ້ອງທົດສອບການຕັດຈົນໝົດ.
- **ບໍ່ຢູ່ໃນແຜນນີ້:** animation `Die` (ຕ້ອງແກ້ engine ໃຫ້ຮັກສາສົບໄວ້ຊົ່ວຄາວ), ປະຕູ, ຕໍໄມ້, ໄລຍະເຕີບໂຕ 3 ຂັ້ນຂອງພືດ. ລາຍການເຫຼົ່ານີ້ຢູ່ໃນ asset checklist ແຕ່ເກມຍັງບໍ່ມີລະບົບຮອງຮັບ.
