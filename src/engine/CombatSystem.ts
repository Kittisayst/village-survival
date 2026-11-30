import { BUILDINGS_CONFIG } from '../data/buildingsConfig';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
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
  public onNewDay(year: number, day: number, season: string): void {
    const state = useGameStore.getState();
    const totalDaysElapsed = (year - 1) * 20 + day;

    // 1. One-day advance raid warning (e.g., Day 7, 14, 19...)
    if (totalDaysElapsed > 1 && (totalDaysElapsed + 1) % 7 === 0) {
      useUIStore
        .getState()
        .showNotification('🎺 ແຈ້ງເຕືອນໄພ: ພົບກຸ່ມໂຈນປ່າຕັ້ງຄ້າຍໃກ້ໝູ່ບ້ານ! ພວກມັນຈະບຸກມາໃນມື້ອື່ນ!');
    }

    // 2. Bandit Wave Raid every 7 days
    if (totalDaysElapsed > 1 && totalDaysElapsed % 7 === 0) {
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

    // 3. Winter / Autumn Wildlife spawns (Wolves & Bears)
    if (season === 'winter' || (season === 'autumn' && day % 2 === 0)) {
      const count = season === 'winter' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 21;
        const wx = Math.cos(angle) * radius;
        const wz = Math.sin(angle) * radius;
        const type = season === 'winter' && Math.random() < 0.25 ? 'bear' : 'wolf';
        state.spawnEnemy(type, wx, wz);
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

      // A wall between the enemy and its target must be broken first
      const wall = this.findBlockingWall(enemy, targetX, targetZ, buildings);
      if (wall) {
        [targetX, targetZ] = gridManager.gridToWorldCenter(wall.gridX, wall.gridZ);
        targetDist = Math.hypot(targetX - enemy.x, targetZ - enemy.z);
        targetVillager = null;
        targetBuilding = wall;
      }

      const effectiveRange = targetBuilding
        ? enemy.attackRange + Math.max(targetBuilding.size[0], targetBuilding.size[1]) * 0.55
        : enemy.attackRange;

      if (targetDist <= effectiveRange) {
        // Attack target
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = 1.3;
          if (targetVillager) {
            targetVillager.hp = Math.max(0, targetVillager.hp - enemy.damage);
            if (targetVillager.hp <= 0 && !deadVillagerIds.includes(targetVillager.id)) {
              deadVillagerIds.push(targetVillager.id);
            }
          } else if (targetBuilding) {
            targetBuilding.hp = Math.max(0, targetBuilding.hp - enemy.damage);
            // Bandits steal a small amount of resources when hitting Town Hall
            if (targetBuilding.type === 'town_hall' && enemy.type.startsWith('bandit')) {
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

        if (b.type === 'town_hall') {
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

  /**
   * First standing wall on the straight line to the target, within the enemy's reach.
   * Diagonal cell changes also check both side cells so enemies cannot slip between corners.
   */
  private findBlockingWall(
    enemy: EnemyEntity,
    targetX: number,
    targetZ: number,
    buildings: BuildingEntity[]
  ): BuildingEntity | null {
    const dx = targetX - enemy.x;
    const dz = targetZ - enemy.z;
    const dist = Math.hypot(dx, dz);
    if (dist === 0) return null;

    const reach = Math.min(dist, enemy.attackRange);
    let [prevX, prevZ] = gridManager.worldToGrid(enemy.x, enemy.z);

    for (let travelled = 0.1; travelled <= reach; travelled += 0.1) {
      const [gx, gz] = gridManager.worldToGrid(
        enemy.x + (dx / dist) * travelled,
        enemy.z + (dz / dist) * travelled
      );
      if (gx === prevX && gz === prevZ) continue;

      const crossed: Array<[number, number]> =
        gx !== prevX && gz !== prevZ
          ? [[gx, prevZ], [prevX, gz], [gx, gz]]
          : [[gx, gz]];

      for (const [cx, cz] of crossed) {
        const id = gridManager.getCell(cx, cz)?.occupantId;
        const wall = buildings.find((b) => b.id === id && b.type === 'wall' && b.hp > 0);
        if (wall) return wall;
      }

      prevX = gx;
      prevZ = gz;
    }
    return null;
  }

  public damageEnemy(enemyId: string, damage: number): void {
    const state = useGameStore.getState();
    const enemy = state.enemies.find((e) => e.id === enemyId);
    if (!enemy || enemy.hp <= 0) return;

    enemy.hp = Math.max(0, enemy.hp - damage);
    if (enemy.hp <= 0) {
      // Grant rewards
      if (enemy.rewardFood) {
        state.depositResource('food', enemy.rewardFood);
      }
      if (enemy.rewardIron) {
        state.depositResource('iron', enemy.rewardIron);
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
          .showNotification('🏆 ປາບຫົວໜ້າໂຈນປ່າສຳເລັດແລ້ວ! (+50 ອາຫານ, +40 ເຫຼັກ)');
      } else if (enemy.rewardFood) {
        useUIStore
          .getState()
          .showNotification(`🥩 ລ່າ ${enemy.nameLao} ສຳເລັດ! (+${enemy.rewardFood} ອາຫານ)`);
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
