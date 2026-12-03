import { damageTakenMultiplier } from '../data/equipment';
import { canCollectHides, CARCASS_DAYS, CARCASS_HIDES } from '../data/hides';
import { BUILDINGS_CONFIG, isVillageCenter } from '../data/buildingsConfig';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { ENEMY_CONFIG, isRaidDay, FIRST_RAID_DAY } from '../data/wavesConfig';
import {
  BuildingEntity,
  EnemyEntity,
  ProjectileEntity,
  VillagerEntity,
} from '../types/game.types';
import { gridManager } from './GridManager';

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
  /** The first night's visitor: one wolf, so a new village learns what nights bring. */
  public sendFirstWolf(): void {
    const angle = Math.random() * Math.PI * 2;
    useGameStore.getState().spawnEnemy('wolf', Math.cos(angle) * 21, Math.sin(angle) * 21);
    useGameStore.setState({ firstWolfCame: true });
    useUIStore.getState().showNotification('🐺 ຄືນທຳອິດ: ໝາປ່າຕົວໜຶ່ງກຳລັງເຂົ້າມາ!');
  }

  /** One bear, a first real test of the village's guards. */
  public sendFirstBear(): void {
    const angle = Math.random() * Math.PI * 2;
    useGameStore.getState().spawnEnemy('bear', Math.cos(angle) * 21, Math.sin(angle) * 21);
    useUIStore.getState().showNotification('🐻 ໝີຕົວໜຶ່ງກຳລັງເຂົ້າມາ!');
  }

  public onNewDay(year: number, day: number, season: string): void {
    const state = useGameStore.getState();
    const totalDaysElapsed = (year - 1) * 20 + day;

    // 1. One-day advance raid warning (e.g., Day 7, 14, 19...)
    if (isRaidDay(totalDaysElapsed + 1)) {
      useUIStore
        .getState()
        .showNotification(
          totalDaysElapsed + 1 === FIRST_RAID_DAY
            ? '🐺 ໄດ້ຍິນສຽງໝາປ່າໃກ້ໝູ່ບ້ານ! ມື້ອື່ນມັນຈະເຂົ້າມາ!'
            : '🎺 ແຈ້ງເຕືອນໄພ: ພົບກຸ່ມໂຈນປ່າຕັ້ງຄ້າຍໃກ້ໝູ່ບ້ານ! ພວກມັນຈະບຸກມາໃນມື້ອື່ນ!'
        );
    }

    // The first attack is a wolf, not bandits; it comes with the other animals
    if (totalDaysElapsed === FIRST_RAID_DAY) return;

    // 2. Bandit Wave Raid every 7 days
    if (isRaidDay(totalDaysElapsed)) {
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

  /** The late-night prowl: the lone wolf of the first raid day, or the season's beasts. */
  public onAnimalHour(year: number, day: number, season: string): void {
    const state = useGameStore.getState();
    const totalDaysElapsed = (year - 1) * 20 + day;
    const prowl = (type: 'wolf' | 'bear' | 'alpha_wolf') => {
      const angle = Math.random() * Math.PI * 2;
      state.spawnEnemy(type, Math.cos(angle) * 21, Math.sin(angle) * 21);
    };

    // The first attack is a single wolf, a gentle warning of what is to come
    if (totalDaysElapsed === FIRST_RAID_DAY) {
      prowl('wolf');
      useUIStore.getState().showNotification('🐺 ໝາປ່າຕົວໜຶ່ງກຳລັງເຂົ້າມາ!');
      return;
    }
    // Bandits have this day to themselves
    if (isRaidDay(totalDaysElapsed)) return;

    // Winter / Autumn Wildlife spawns (Wolves, Bears, and Year 2+ Alpha Wolves)
    if (season === 'winter' || (season === 'autumn' && day % 2 === 0)) {
      const count = season === 'winter' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        if (season === 'winter' && year >= 2 && Math.random() < 0.25) {
          prowl('alpha_wolf');
        } else if (season === 'winter' && Math.random() < 0.25) {
          prowl('bear');
        } else {
          prowl('wolf');
        }
      }
      useUIStore
        .getState()
        .showNotification('🐺 ຝູງສັດປ່າຫິວໂຫຍປາກົດຕົວຕາມຂອບປ່າ!');
    }
  }

  private updateWatchtowers(dt: number): void {
    const state = useGameStore.getState();
    if (state.enemies.length === 0) return;

    const towers = state.buildings.filter(
      (b) => b.type === 'watchtower' && b.isConstructed
    );

    for (const tower of towers) {
      tower.attackCooldown = Math.max(0, (tower.attackCooldown ?? 0) - dt);
      if (tower.attackCooldown > 0) continue;

      const lvlCfg = BUILDINGS_CONFIG.watchtower.levels.find(
        (l) => l.level === tower.level
      );
      const range = lvlCfg?.attackRange ?? 9;
      const damage = lvlCfg?.attackDamage ?? 16;

      const [tx, tz] = gridManager.gridToWorldCenter(
        tower.gridX,
        tower.gridZ,
        tower.size[0],
        tower.size[1]
      );

      let nearestEnemy: EnemyEntity | null = null;
      let nearestDist = range;

      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const d = Math.hypot(enemy.x - tx, enemy.z - tz);
        if (d <= nearestDist) {
          nearestDist = d;
          nearestEnemy = enemy;
        }
      }

      if (nearestEnemy) {
        tower.attackCooldown = 1.25;
        this.spawnProjectile(tx, 3.2, tz, nearestEnemy.x, 0.5, nearestEnemy.z, '#fbbf24');
        this.damageEnemy(nearestEnemy.id, damage);
      }
    }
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

      // Find closest target: prioritize Soldiers/Villagers within 9 units, otherwise nearest Building (or Town Hall)
      let targetX = 0;
      let targetZ = 0;
      let targetDist = Infinity;
      let targetVillager: VillagerEntity | null = null;
      let targetBuilding: BuildingEntity | null = null;

      for (const v of villagers) {
        if (v.hp <= 0) continue;
        const d = Math.hypot(v.x - enemy.x, v.z - enemy.z);
        // Animals prefer attacking villagers; bandits attack nearby defenders or buildings
        const weight = enemy.type === 'wolf' || enemy.type === 'bear' ? d * 0.75 : d;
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
          if (b.hp <= 0) continue;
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

      // A wall in the way: walk around through an opening, or break it if that is shorter
      let detouring = false;
      if (
        (targetVillager || targetBuilding) &&
        gridManager.findWallOnLine(enemy.x, enemy.z, targetX, targetZ)
      ) {
        const step = gridManager.findStepWorld(enemy.x, enemy.z, targetX, targetZ, 'enemy');
        if (step) {
          const [gx, gz] = gridManager.worldToGrid(step[0], step[1]);
          const id = gridManager.getCell(gx, gz)?.occupantId;
          const wall = buildings.find((b) => b.id === id && b.type === 'wall' && b.hp > 0);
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
          enemy.attackCooldown = 1.3;
          if (targetVillager) {
            if (ENEMY_CONFIG[enemy.type].isRanged) {
              this.spawnProjectile(enemy.x, 0.6, enemy.z, targetVillager.x, 0.5, targetVillager.z, '#f87171');
            }
            const blow = enemy.damage * damageTakenMultiplier(targetVillager);
            targetVillager.hp = Math.max(0, targetVillager.hp - blow);
            if (targetVillager.hp <= 0 && !deadVillagerIds.includes(targetVillager.id)) {
              deadVillagerIds.push(targetVillager.id);
            }
          } else if (targetBuilding) {
            const bMult = ENEMY_CONFIG[enemy.type].buildingDamageMultiplier ?? 1;
            if (ENEMY_CONFIG[enemy.type].isRanged) {
              this.spawnProjectile(enemy.x, 0.6, enemy.z, targetX, 0.6, targetZ, '#f87171');
            }
            targetBuilding.hp = Math.max(0, targetBuilding.hp - Math.round(enemy.damage * bMult));
            // Bandits steal a small amount of resources when hitting Town Hall
            if (isVillageCenter(targetBuilding) && enemy.type.startsWith('bandit')) {
              useGameStore.getState().consumeResource('food', 2);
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
        useUIStore
          .getState()
          .showNotification(`💥 ${BUILDINGS_CONFIG[b.type].nameLao} ຖືກສັດຕູທຳລາຍ!`);
      }

      useGameStore.setState((s) => ({
        buildings: s.buildings.filter((b) => !destroyedBuildingIds.includes(b.id)),
        gridVersion: s.gridVersion + 1,
      }));
    }
  }

  public damageEnemy(enemyId: string, damage: number): void {
    const state = useGameStore.getState();
    const enemy = state.enemies.find((e) => e.id === enemyId);
    if (!enemy || enemy.hp <= 0) return;

    enemy.hp = Math.max(0, enemy.hp - damage);
    if (enemy.hp <= 0) {
      // Grant rewards. A beast stays where it fell until someone fetches it.
      const hides = CARCASS_HIDES[enemy.type];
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
              expiresAt: (year - 1) * 20 + day + timeOfDay + CARCASS_DAYS,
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

      const wasBoss = Boolean(enemy.isBoss);
      useGameStore.setState((s) => ({
        enemies: s.enemies.filter((e) => e.id !== enemyId),
        enemiesKilled: s.enemiesKilled + 1,
        bossDefeated: s.bossDefeated || wasBoss,
      }));

      if (wasBoss) {
        useUIStore
          .getState()
          .showNotification('🏆 ປາບຫົວໜ້າໂຈນປ່າສຳເລັດແລ້ວ! (+10 ອາຫານ, +40 ເຫຼັກ, +20 ຖ່ານຫີນ)');
      } else if (enemy.rewardFood) {
        const getsHide = hides && canCollectHides(useGameStore.getState().buildings);
        useUIStore
          .getState()
          .showNotification(
            hides
              ? getsHide
                ? `🥩 ລົ້ມ ${enemy.nameLao} ແລ້ວ! ຍາມຈະໄປເກັບຊີ້ນ ແລະ ໜັງ`
                : `🥩 ລົ້ມ ${enemy.nameLao} ແລ້ວ! ຍາມຈະໄປເກັບຊີ້ນ (ສ້າງໂຮງລ່າສັດເພື່ອເກັບໜັງໄດ້)`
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
