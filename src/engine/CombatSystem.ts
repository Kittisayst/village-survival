import { damageTakenMultiplier } from '../data/equipment';
import { CARCASS_DAYS, CARCASS_HIDES } from '../data/hides';
import { BUILDINGS_CONFIG, isFounded, isVillageCenter } from '../data/buildingsConfig';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import {
  ENEMY_CONFIG,
  FIRST_BEAR_DAY,
  isRaidDay,
} from '../data/wavesConfig';
import { getDifficultyConfig } from '../data/difficulty';
import {
  BuildingEntity,
  EnemyEntity,
  ProjectileEntity,
  VillagerEntity,
} from '../types/game.types';
import { gridManager } from './GridManager';
import { addCameraTrauma, spawnFloatingPop } from './gameFeel';

export class CombatSystem {
  private syncTimer = 0;

  public update(delta: number): void {
    const state = useGameStore.getState();
    if (state.gameSpeed === 0 || state.gameStatus === 'gameover') return;

    const dt = Math.min(delta, 0.1) * state.gameSpeed;

    this.updateWatchtowers(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);

    // Sync enemy & projectile state for React HUD / HP bars every 0.25s
    this.syncTimer += dt;
    if (this.syncTimer >= 0.25) {
      this.syncTimer = 0;
      const latest = useGameStore.getState();
      if (latest.enemies.length > 0 || latest.projectiles.length > 0) {
        useGameStore.setState({
          enemies: [...latest.enemies],
          projectiles: [...latest.projectiles],
        });
      }
    }
  }

  /**
   * Called by SeasonManager when a new day starts
   * GDD Section 6.1:
   * - Wild animals (Wolves/Bears) spawn at forest edge during Winter or night
   * - Bandits attack in waves every 7-8 days (with 1-day advance warning)
   */
  /** Pick an edge spawn point on dry land reachable from the village (respects unbridged rivers). */
  private pickBeastSpawn(): [number, number] {
    const state = useGameStore.getState();
    const center = state.buildings.find(isVillageCenter);
    const [anchorX, anchorZ] = center
      ? gridManager.gridToWorldCenter(center.gridX, center.gridZ, center.size[0], center.size[1])
      : state.villagers[0]
        ? [state.villagers[0].x, state.villagers[0].z]
        : [0, 0];
    const eastOk = gridManager.isEastBankReachable(anchorX, anchorZ);

    const halfW = gridManager.width / 2 - 3;
    const halfH = gridManager.height / 2 - 3;
    for (let attempt = 0; attempt < 30; attempt++) {
      const useEast = eastOk && Math.random() < 0.45;
      const x =
        state.mapId === 'twin_banks'
          ? useEast
            ? 8 + Math.random() * (halfW - 8)
            : -halfW + Math.random() * (halfW - 8)
          : (Math.random() * 2 - 1) * halfW;
      const edgeSide = Math.random();
      const z =
        edgeSide < 0.4
          ? -halfH + Math.random() * 3
          : edgeSide < 0.8
            ? halfH - Math.random() * 3
            : (Math.random() * 2 - 1) * halfH;
      const sx = edgeSide >= 0.8 ? (useEast ? halfW : -halfW) : x;
      if (gridManager.isWaterWorld(sx, z)) continue;
      return [sx, z];
    }
    return [-halfW, 0];
  }

  /** The first night's visitor: one wolf, so a new village learns what nights bring. */
  public sendFirstWolf(): void {
    const [x, z] = this.pickBeastSpawn();
    useGameStore.getState().spawnEnemy('wolf', x, z);
    useGameStore.setState({ firstWolfCame: true });
    useUIStore.getState().showNotification('🐺 ຄືນທຳອິດ: ໝາປ່າຕົວໜຶ່ງກຳລັງເຂົ້າມາ!');
  }

  /** One bear, a first real test of the village's guards. */
  public sendFirstBear(): void {
    const [x, z] = this.pickBeastSpawn();
    useGameStore.getState().spawnEnemy('bear', x, z);
    useUIStore.getState().showNotification('🐻 ໝີຕົວໜຶ່ງກຳລັງເຂົ້າມາ!');
  }

  public onNewDay(year: number, day: number, _season: string): void {
    const state = useGameStore.getState();
    const diffCfg = getDifficultyConfig(state.difficulty);
    const totalDaysElapsed = (year - 1) * 25 + day;

    // 1. One-day advance raid warning (e.g., Day 9, 16, 23 on Normal)
    if (isRaidDay(totalDaysElapsed + 1, state.difficulty)) {
      useUIStore
        .getState()
        .showNotification(
          totalDaysElapsed + 1 === diffCfg.firstRaidDay
            ? '🐺 ໄດ້ຍິນສຽງໝາປ່າໃກ້ໝູ່ບ້ານ! ມື້ອື່ນມັນຈະເຂົ້າມາ!'
            : '🎺 ແຈ້ງເຕືອນໄພ: ພົບກຸ່ມໂຈນປ່າຕັ້ງຄ້າຍໃກ້ໝູ່ບ້ານ! ພວກມັນຈະບຸກມາໃນມື້ອື່ນ!'
        );
    }

    // The first attack is a wolf pack, not bandits; it comes with the other animals
    if (totalDaysElapsed === diffCfg.firstRaidDay) return;

    // 2. Bandit Wave Raid on schedule
    if (isRaidDay(totalDaysElapsed, state.difficulty)) {
      const includeBoss = year >= 3 || totalDaysElapsed >= 35;
      const dir = state.spawnBanditWave(undefined, includeBoss);
      useUIStore
        .getState()
        .showNotification(
          includeBoss
            ? `👑 ຫົວໜ້າໂຈນປ່າ ພ້ອມລູກນ້ອງກຳລັງບຸກມາຈາກ ${dir}!`
            : `🏴‍☠️ ໂຈນປ່າກຳລັງບຸກໂຈມຕີໝູ່ບ້ານຈາກ ${dir}!`
        );
      return;
    }
  }

  /**
   * Late-night wildlife prowl (23:00): every unscheduled night brings scaled wild animals
   * so no night feels empty, while avoiding double-spawns on Day 1, Day 5 (First Bear), and Bandit Raid days.
   */
  public onAnimalHour(year: number, day: number, season: string): void {
    const state = useGameStore.getState();
    if (!isFounded(state.buildings)) return;

    const totalDaysElapsed = (year - 1) * 25 + day;
    const prowl = (type: 'wolf' | 'bear' | 'alpha_wolf' | 'shadow_wolf' | 'alpha_bear') => {
      const [x, z] = this.pickBeastSpawn();
      state.spawnEnemy(type, x, z);
    };

    // Day 1 (sendFirstWolf) & Day 5 (sendFirstBear) have their own scripted encounters
    if (!state.firstWolfCame || totalDaysElapsed === FIRST_BEAR_DAY) return;

    // Day 12 Milestone Mini-Boss: Alpha Bear (drops Ancient Relic!)
    if (totalDaysElapsed === 12) {
      prowl('alpha_bear');
      prowl('wolf');
      useUIStore
        .getState()
        .showNotification('🐻‍❄️ ບອສຍ່ອຍ: ໝີຍັກຈ່າຝູງ ບຸກເຂົ້າມາ! ປາບມັນເພື່ອຮັບ 💎 ຫີນສັກສິດ!');
      state.addChronicle('🐻‍❄️', 'ໝີຍັກຈ່າຝູງບຸກໂຈມຕີໝູ່ບ້ານໃນຄືນມື້ທີ 12!');
      return;
    }

    const diffCfg = getDifficultyConfig(state.difficulty);
    // First raid milestone: 2 hungry wolves as the first real pack test
    if (totalDaysElapsed === diffCfg.firstRaidDay) {
      prowl('wolf');
      prowl('wolf');
      useUIStore.getState().showNotification(`🐺 ຄືນທີ ${diffCfg.firstRaidDay}: ໝາປ່າ 2 ໂຕ ກຳລັງບຸກເຂົ້າມາ!`);
      return;
    }

    // Bandit Raid days belong to bandits alone
    if (isRaidDay(totalDaysElapsed, state.difficulty)) return;

    // Every other unscheduled night spawns a balanced wildlife encounter scaled by progression & season
    const spawned: Array<'wolf' | 'bear' | 'alpha_wolf' | 'shadow_wolf' | 'alpha_bear'> = [];
    const isBloodMoon = state.activeNightEvent === 'blood_moon';

    if (totalDaysElapsed <= 4) {
      spawned.push('wolf');
    } else if (totalDaysElapsed <= 9) {
      const count = totalDaysElapsed >= 8 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        spawned.push(i === 0 && totalDaysElapsed >= 8 && Math.random() < 0.25 ? 'bear' : 'wolf');
      }
    } else if (year === 1 && season === 'autumn') {
      spawned.push(isBloodMoon ? 'shadow_wolf' : Math.random() < 0.3 ? 'bear' : 'wolf');
      spawned.push('wolf');
    } else if (year === 1 && season === 'winter') {
      // Winter Year 1 (Days 16-25): 2-3 hungry winter beasts (wolves, bears, late-winter alpha wolf)
      const count = day >= 21 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        if (i === 0 && day >= 20 && Math.random() < 0.22) {
          spawned.push('alpha_wolf');
        } else if (Math.random() < 0.3) {
          spawned.push('bear');
        } else {
          spawned.push('wolf');
        }
      }
    } else {
      // Year 2+ every unscheduled night scales by season
      const count = season === 'winter' ? (year >= 3 ? 4 : 3) : season === 'autumn' ? 3 : 2;
      const alphaChance = season === 'winter' ? 0.35 : season === 'autumn' ? 0.25 : 0.15;
      const bearChance = season === 'winter' ? 0.35 : season === 'autumn' ? 0.3 : 0.25;
      for (let i = 0; i < count; i++) {
        if (i === 0 && Math.random() < alphaChance) {
          spawned.push('alpha_wolf');
        } else if (Math.random() < bearChance) {
          spawned.push('bear');
        } else {
          spawned.push('wolf');
        }
      }
    }

    for (const type of spawned) prowl(type);

    const hasAlpha = spawned.includes('alpha_wolf');
    const hasBear = spawned.includes('bear');
    const total = spawned.length;
    const msg = hasAlpha
      ? `🐺 ຍາມເດິກ: ຈ່າຝູງໝາປ່ານຳຝູງ (${total} ໂຕ) ບຸກເຂົ້າມາ!`
      : hasBear && total > 1
      ? `🐻 ຍາມເດິກ: ໝີປ່າ ແລະ ໝາປ່າ (${total} ໂຕ) ປາກົດຕົວຕາມຂອບປ່າ!`
      : hasBear
      ? '🐻 ຍາມເດິກ: ໝີປ່າຕົວໜຶ່ງກຳລັງຍ່ອງເຂົ້າມາ!'
      : total === 1
      ? '🐺 ຍາມເດິກ: ໝາປ່າຕົວໜຶ່ງກຳລັງຍ່ອງເຂົ້າມາ!'
      : `🐺 ຍາມເດິກ: ຝູງໝາປ່າ ${total} ໂຕ ກຳລັງບຸກເຂົ້າມາ!`;

    useUIStore.getState().showNotification(msg);
  }

  private updateWatchtowers(_dt: number): void {
    // Watchtowers no longer fire automatically: stationed archers fire from the platform in VillagerAI.
  }

  private updateEnemies(dt: number): void {
    const state = useGameStore.getState();
    if (state.enemies.length === 0) return;

    const enemies = state.enemies;
    const villagers = state.villagers;
    const buildings = state.buildings;

    const deadVillagerIds: string[] = [];
    const destroyedBuildingIds: string[] = [];

    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);

      // Bandit Thief fleeing back to map edge with stolen loot!
      if (enemy.fleeing) {
        const edgeX = enemy.x >= 0 ? gridManager.width / 2 - 1 : -(gridManager.width / 2 - 1);
        const dx = edgeX - enemy.x;
        if (Math.abs(dx) <= 1.2) {
          useGameStore.setState((s) => ({
            enemies: s.enemies.filter((e) => e.id !== enemy.id),
          }));
          useUIStore
            .getState()
            .showNotification('💨 ໂຈນລັກຊັບໜີໄປໄດ້ພ້ອມຊັບພະຍາກອນທີ່ລັກ!');
          continue;
        }
        enemy.x += Math.sign(dx) * enemy.moveSpeed * dt;
        enemy.rotationY = Math.atan2(dx, 0);
        continue;
      }

      // Find closest target: prioritize Soldiers/Villagers within 9 units, otherwise nearest Building (or Town Hall)
      let targetX = 0;
      let targetZ = 0;
      let targetDist = Infinity;
      let targetVillager: VillagerEntity | null = null;
      let targetBuilding: BuildingEntity | null = null;
      const isThief = Boolean(ENEMY_CONFIG[enemy.type].isThief);

      for (const v of villagers) {
        // Archers stationed on top of a watchtower or villagers on expedition are safe
        if (v.hp <= 0 || v.garrisonedBuildingId || v.onExpeditionId) continue;
        const d = Math.hypot(v.x - enemy.x, v.z - enemy.z);
        // Thieves rush straight to storage unless blocked at point-blank range
        if (isThief && d > 2.2) continue;
        const weight =
          enemy.type === 'wolf' || enemy.type === 'bear' || enemy.type === 'shadow_wolf'
            ? d * 0.75
            : d;
        if (weight < targetDist && d < 12) {
          targetDist = d;
          targetX = v.x;
          targetZ = v.z;
          targetVillager = v;
          targetBuilding = null;
        }
      }

      if (!targetVillager) {
        for (const b of buildings) {
          if (b.hp <= 0 || b.type === 'bridge') continue;
          const [bx, bz] = gridManager.gridToWorldCenter(
            b.gridX,
            b.gridZ,
            b.size[0],
            b.size[1]
          );
          const d = Math.hypot(bx - enemy.x, bz - enemy.z);
          if (d < targetDist) {
            targetDist = d;
            targetX = bx;
            targetZ = bz;
            targetBuilding = b;
          }
        }
      }

      // A wall, gate, or unbridged river in the way: route around through an opening/bridge, or break a wall if shorter
      let detouring = false;
      if (
        (targetVillager || targetBuilding) &&
        (gridManager.findWallOnLine(enemy.x, enemy.z, targetX, targetZ, true) ||
          gridManager.hasWaterOnLine(enemy.x, enemy.z, targetX, targetZ))
      ) {
        const step = gridManager.findStepWorld(enemy.x, enemy.z, targetX, targetZ, 'enemy');
        if (step) {
          const [gx, gz] = gridManager.worldToGrid(step[0], step[1]);
          const id = gridManager.getCell(gx, gz)?.occupantId;
          const wall = buildings.find(
            (b) => b.id === id && (b.type === 'wall' || b.type === 'gate') && b.hp > 0
          );
          [targetX, targetZ] = step;
          targetDist = Math.hypot(targetX - enemy.x, targetZ - enemy.z);
          targetVillager = null;
          targetBuilding = wall ?? null;
          detouring = !wall;
        }
      }

      const effectiveRange = targetBuilding
        ? enemy.attackRange + Math.max(targetBuilding.size[0], targetBuilding.size[1]) * 0.55
        : enemy.attackRange;

      if (!detouring && targetDist <= effectiveRange) {
        // Attack target
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = ENEMY_CONFIG[enemy.type].attackCooldown ?? 1.55;
          if (targetVillager) {
            if (ENEMY_CONFIG[enemy.type].isRanged) {
              this.spawnProjectile(enemy.x, 0.6, enemy.z, targetVillager.x, 0.5, targetVillager.z, '#f87171');
            }
            const blow = enemy.damage * damageTakenMultiplier(targetVillager);
            targetVillager.hp = Math.max(0, targetVillager.hp - blow);
            spawnFloatingPop(
              targetVillager.x,
              1.35,
              targetVillager.z,
              `-${Math.max(1, Math.round(blow))}`,
              'enemy_hit'
            );
            if (enemy.isBoss || enemy.isMiniBoss || enemy.type === 'bear') {
              addCameraTrauma(enemy.isBoss ? 0.36 : 0.2);
            }
            // Shadow Wolf applies poison cured by the Apothecary
            if (ENEMY_CONFIG[enemy.type].isPoisonous && targetVillager.hp > 0 && !targetVillager.illness) {
              targetVillager.illness = 'poison';
              targetVillager.illnessTimer = 0;
              useGameStore.getState().sayVillager(targetVillager.id, '☠️ ຖືກພິດ! ຕ້ອງໄປໂຮງຢາ!');
            }
            if (targetVillager.hp <= 0 && !deadVillagerIds.includes(targetVillager.id)) {
              deadVillagerIds.push(targetVillager.id);
            }
          } else if (targetBuilding) {
            const bMult = ENEMY_CONFIG[enemy.type].buildingDamageMultiplier ?? 1;
            if (ENEMY_CONFIG[enemy.type].isRanged) {
              this.spawnProjectile(enemy.x, 0.6, enemy.z, targetX, 0.6, targetZ, '#f87171');
            }
            // Thief loots storage & sprints away!
            if (
              ENEMY_CONFIG[enemy.type].isThief &&
              (isVillageCenter(targetBuilding) || targetBuilding.type === 'gear_store')
            ) {
              const st = useGameStore.getState();
              const candidates: Array<'iron' | 'food' | 'wood'> = ['iron', 'food', 'wood'];
              const pick = candidates.find((r) => st.resources[r] >= 3) ?? 'food';
              const stolen = st.consumeResource(pick, 6);
              enemy.stolenResource = pick;
              enemy.stolenAmount = stolen;
              enemy.fleeing = true;
              if (stolen > 0) {
                useUIStore
                  .getState()
                  .showNotification(`💰 ໂຈນລັກຊັບຂະໂມຍຂອງໄປ ${stolen}! ຮີບສະກັດກ່ອນມັນໜີ!`);
              }
            } else {
              const dmg = Math.round(enemy.damage * bMult);
              targetBuilding.hp = Math.max(0, targetBuilding.hp - dmg);
              spawnFloatingPop(targetX, 1.8, targetZ, `-${dmg}`, 'enemy_hit');
              if (enemy.isBoss || enemy.isMiniBoss || enemy.type === 'bear') {
                addCameraTrauma(enemy.isBoss ? 0.3 : 0.16);
              }
              if (isVillageCenter(targetBuilding) && enemy.type.startsWith('bandit')) {
                useGameStore.getState().consumeResource('food', 2);
              }
            }
            if (
              targetBuilding.hp <= 0 &&
              !destroyedBuildingIds.includes(targetBuilding.id)
            ) {
              destroyedBuildingIds.push(targetBuilding.id);
            }
          }
        }
      } else {
        // Move towards target
        const dx = targetX - enemy.x;
        const dz = targetZ - enemy.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          enemy.x += (dx / dist) * enemy.moveSpeed * dt;
          enemy.z += (dz / dist) * enemy.moveSpeed * dt;
          enemy.rotationY = Math.atan2(dx, dz);
        }
      }
    }

    // Handle killed villagers
    if (deadVillagerIds.length > 0) {
      for (const vid of deadVillagerIds) {
        const victim = villagers.find((v) => v.id === vid);
        if (victim) {
          useUIStore
            .getState()
            .showNotification(`⚔️ ${victim.name} ຖືກສັດຕູສັງຫານໃນການຕໍ່ສູ້!`);
        }
        useGameStore.getState().removeDeadVillager(vid);
      }
    }

    // Handle destroyed buildings
    if (destroyedBuildingIds.length > 0) {
      const currentState = useGameStore.getState();
      for (const bid of destroyedBuildingIds) {
        const b = currentState.buildings.find((item) => item.id === bid);
        if (!b) continue;

        if (isVillageCenter(b)) {
          currentState.checkVictoryOrDefeat();
          return;
        }

        gridManager.clearRect(b.gridX, b.gridZ, b.size[0], b.size[1]);
        // Safely drop any archers stationed on a destroyed watchtower back to ground level
        for (const v of currentState.villagers) {
          if (v.garrisonedBuildingId === bid) {
            v.garrisonedBuildingId = undefined;
          }
        }
        useUIStore
          .getState()
          .showNotification(`💥 ${BUILDINGS_CONFIG[b.type].nameLao} ຖືກສັດຕູທຳລາຍ!`);
        addCameraTrauma(0.55);
      }

      useGameStore.setState((s) => ({
        buildings: s.buildings.filter((b) => !destroyedBuildingIds.includes(b.id)),
        gridVersion: s.gridVersion + 1,
      }));
    }
  }

  public damageEnemy(
    enemyId: string,
    damage: number,
    killerVillagerId?: string,
    isCrit = false
  ): void {
    const state = useGameStore.getState();
    const enemy = state.enemies.find((e) => e.id === enemyId);
    if (!enemy || enemy.hp <= 0) return;

    enemy.hp = Math.max(0, enemy.hp - damage);
    spawnFloatingPop(
      enemy.x,
      enemy.isBoss ? 2.1 : 1.3,
      enemy.z,
      isCrit ? `💥 -${damage}!` : `-${damage}`,
      isCrit ? 'crit' : 'damage'
    );
    if (isCrit) addCameraTrauma(0.18);

    if (enemy.hp <= 0) {
      if (enemy.isBoss) addCameraTrauma(0.7);
      else if (enemy.isMiniBoss) addCameraTrauma(0.42);
      if (killerVillagerId) {
        const killer = state.villagers.find((v) => v.id === killerVillagerId);
        if (killer) killer.kills = (killer.kills ?? 0) + 1;
      }

      if (enemy.stolenResource && enemy.stolenAmount && enemy.stolenAmount > 0) {
        state.depositResource(enemy.stolenResource, enemy.stolenAmount);
        useUIStore
          .getState()
          .showNotification(`✅ ຊິງຊັບພະຍາກອນຄືນຈາກໂຈນລັກຊັບໄດ້ +${enemy.stolenAmount}!`);
      }

      // Grant rewards. Blood Moon doubles hides & has a chance to drop an Ancient Relic!
      const isBloodMoon = state.activeNightEvent === 'blood_moon';
      const baseHides = CARCASS_HIDES[enemy.type];
      const hides = baseHides ? (isBloodMoon ? baseHides * 2 : baseHides) : undefined;
      if (hides) {
        const { year, day, timeOfDay, carcasses } = useGameStore.getState();
        useGameStore.setState({
          carcasses: [
            ...carcasses,
            {
              id: `carcass_${enemy.id}`,
              kind: enemy.type,
              x: enemy.x,
              z: enemy.z,
              meat: enemy.rewardFood ?? 0,
              hides,
              expiresAt: (year - 1) * 25 + day + timeOfDay + CARCASS_DAYS,
            },
          ],
        });
      } else if (enemy.rewardFood) {
        state.depositResource('food', enemy.rewardFood);
      }
      if (enemy.rewardIron) {
        state.depositResource('iron', enemy.rewardIron);
      }
      if (enemy.rewardCoal) {
        state.depositResource('coal', enemy.rewardCoal);
      }

      const relicGain =
        (enemy.rewardRelic ?? 0) +
        (isBloodMoon && !enemy.rewardRelic && Math.random() < 0.25 ? 1 : 0);
      if (relicGain > 0) {
        state.addRelics(relicGain);
        useUIStore
          .getState()
          .showNotification(`💎 ໄດ້ຮັບ ຫີນສັກສິດ +${relicGain} ຈາກ ${enemy.nameLao}!`);
        state.addChronicle('💎', `ປາບ ${enemy.nameLao} ສຳເລັດ ແລະ ໄດ້ຮັບ ຫີນສັກສິດ +${relicGain}!`);
      }

      const wasBoss = Boolean(enemy.isBoss);
      const remainingEnemies = state.enemies.filter((e) => e.id !== enemyId);
      useGameStore.setState((s) => ({
        enemies: remainingEnemies,
        enemiesKilled: s.enemiesKilled + 1,
        bossDefeated: s.bossDefeated || wasBoss,
        ...(remainingEnemies.length === 0 && s.alarmActive ? { alarmActive: false } : {}),
      }));

      if (wasBoss) {
        state.addChronicle('🏆', 'ປາບຫົວໜ້າໂຈນປ່າສຳເລັດ! ໝູ່ບ້ານປອດໄພແລ້ວ.');
        useUIStore
          .getState()
          .showNotification('🏆 ປາບຫົວໜ້າໂຈນປ່າສຳເລັດແລ້ວ! (+10 ອາຫານ, +40 ເຫຼັກ, +20 ຖ່ານຫີນ)');
      } else if (enemy.rewardFood) {
        useUIStore
          .getState()
          .showNotification(
            hides
              ? `🥩 ລົ້ມ ${enemy.nameLao} ແລ້ວ! ຍາມຈະໄປເກັບຊີ້ນ ແລ້ວກັບມາເກັບໜັງ`
              : `🥩 ລ່າ ${enemy.nameLao} ສຳເລັດ! (+${enemy.rewardFood} ອາຫານ)`
          );
      }

      useGameStore.getState().checkVictoryOrDefeat();
    }
  }

  public spawnProjectile(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    color = '#fde047'
  ): void {
    const proj: ProjectileEntity = {
      id: `proj_${Date.now()}_${Math.random()}`,
      fromX,
      fromY,
      fromZ,
      toX,
      toY,
      toZ,
      progress: 0,
      color,
    };
    useGameStore.setState((s) => ({
      projectiles: [...s.projectiles, proj],
    }));
  }

  private updateProjectiles(dt: number): void {
    const state = useGameStore.getState();
    if (state.projectiles.length === 0) return;

    let hasExpired = false;
    for (const p of state.projectiles) {
      p.progress += dt * 4.5;
      if (p.progress >= 1) {
        hasExpired = true;
      }
    }

    if (hasExpired) {
      useGameStore.setState((s) => ({
        projectiles: s.projectiles.filter((p) => p.progress < 1),
      }));
    }
  }
}

export const combatSystem = new CombatSystem();
