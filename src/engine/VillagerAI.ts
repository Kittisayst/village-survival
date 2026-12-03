import {
  COAT_COLD,
  COAT_HEALING,
  COAT_HIDES,
  DEER_HIDES,
  SEWING_SECONDS,
  SKINNING_SECONDS,
  nextForCoat,
} from '../data/hides';
import { employerOf } from '../data/workplaces';
import {
  BUILDINGS_CONFIG,
  isActiveSite,
  isBuildSite,
  isFounded,
  isVillageCenter,
} from '../data/buildingsConfig';
import { JOBS_CONFIG, isFighter } from '../data/jobsConfig';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import {
  BuildingEntity,
  EnemyEntity,
  NatureNodeEntity,
  ResourceType,
  VillagerEntity,
} from '../types/game.types';
import { combatSystem } from './CombatSystem';
import { PACE, WORK_PACE } from '../data/pace';
import { isNight, isSleepTime } from '../data/restPose';
import {
  FETCH_SECONDS,
  SPLIT_SECONDS,
  STICKS_PER_TRIP,
  STICK_SECONDS,
  WARMUP_BURN,
  WOOD_PER_SPLIT,
  finishedHuts,
  firewoodCapacity,
  nightBurn,
  splitYield,
} from '../data/firewood';
import { isIndoors, bedOf } from '../data/housing';
import {
  BERRY_PER_TRIP,
  BERRY_SECONDS,
  FARM_SECONDS,
  foodForADay,
  foodForAMeal,
} from '../data/food';
import {
  HUNGER_PER_FOOD,
  MEAL_FOOD,
  MEAL_SECONDS,
  STARVING_HUNGER,
  mealAt,
} from '../data/meals';
import { MEAT_PER_DEER } from './Wildlife';
import {
  HAUL_LOAD,
  MATERIAL_GATHER_SECONDS,
  MATERIAL_NODE,
  buildSeconds,
  isMaterialNode,
  keepsPouch,
  materialLines,
  materialsComplete,
} from '../data/construction';
import { gridManager } from './GridManager';


/**
 * Finite State Machine (FSM) for Villager AI + Survival Needs + Phase 4 Combat & Rally Points:
 * States: IDLE | MOVE_TO_TARGET | WORK | RETURN_TO_STORAGE | SEEKING_FOOD | SEEKING_WARMTH | COMBAT
 */
export class VillagerAIManager {
  private syncAccumulator = 0;
  // Fractions of firewood owed, so savings work while stocks stay whole numbers
  private firewoodDebt = 0;
  /** The evening whose firewood somebody has already gone for. */
  private fuelRun = '';

  public update(delta: number): void {
    const state = useGameStore.getState();
    if (state.gameSpeed === 0 || state.gameStatus === 'gameover') return;

    const dt = Math.min(delta, 0.1) * state.gameSpeed;
    const villagers = [...state.villagers];
    const deadIds: string[] = [];

    for (let i = 0; i < villagers.length; i++) {
      const v = villagers[i];
      v.attackCooldown = Math.max(0, (v.attackCooldown ?? 0) - dt);

      const alive = this.updateSurvivalNeeds(v, dt, state.season);
      if (!alive) {
        deadIds.push(v.id);
        useUIStore
          .getState()
          .showNotification(`💀 ${v.name} ໄດ້ເສຍຊີວິດຈາກຄວາມອົດຢາກ/ຄວາມໜາວ!`);
        continue;
      }
      this.updateSingleVillager(v, dt, i);
    }

    if (deadIds.length > 0) {
      for (const id of deadIds) {
        useGameStore.getState().removeDeadVillager(id);
      }
    }

    this.syncAccumulator += dt;
    if (this.syncAccumulator >= 0.35) {
      this.syncAccumulator = 0;
      useGameStore.setState({ villagers: [...useGameStore.getState().villagers] });
    }
  }

  private updateSurvivalNeeds(
    v: VillagerEntity,
    dt: number,
    season: 'spring' | 'summer' | 'autumn' | 'winter'
  ): boolean {
    v.hunger = Math.max(0, v.hunger - (2.4 / PACE) * dt);

    const { fireLit, timeOfDay } = useGameStore.getState();
    // Sleeping round a fire that has gone out
    const coldCamp = !fireLit && isNight(timeOfDay) && v.state === 'GATHERING' && !isIndoors(v);

    const cold = v.hasCoat ? COAT_COLD : 1;

    if (season === 'winter') {
      v.warmth = Math.max(0, v.warmth - (2.2 / PACE) * cold * dt);
    } else if (coldCamp) {
      v.warmth = Math.max(30, v.warmth - (3 / PACE) * cold * dt);
    } else if (season === 'autumn') {
      v.warmth = Math.max(40, v.warmth - (0.4 / PACE) * dt);
    } else {
      v.warmth = Math.min(100, v.warmth + (4.0 / PACE) * dt);
    }

    if (v.hunger <= 0 || v.warmth <= 0) {
      const dmgRate = (v.hunger <= 0 ? 3.5 : 0) + (v.warmth <= 0 ? 4.0 : 0);
      v.hp = Math.max(0, v.hp - (dmgRate / PACE) * dt);
    } else if (!coldCamp && v.hunger > 60 && v.warmth > 60 && v.hp < v.maxHp) {
      const healing = v.hasCoat ? COAT_HEALING : 1;
      v.hp = Math.min(v.maxHp, v.hp + (2.5 / PACE) * healing * dt);
    }

    if (v.hp <= 0) {
      return false;
    }

    // Military units prioritize active enemies before minor hunger
    const hasEnemies = useGameStore.getState().enemies.length > 0;
    const isMilitary = isFighter(v.job);
    if (isMilitary && hasEnemies && v.state !== 'COMBAT') {
      v.state = 'COMBAT';
      v.path = [];
      return true;
    }

    if (v.state !== 'SEEKING_FOOD' && v.state !== 'SEEKING_WARMTH' && v.state !== 'COMBAT') {
      if (v.warmth < 28 && season === 'winter') {
        this.sendToWarmShelter(v);
      } else {
        this.checkForMeal(v);
      }
    }

    return true;
  }

  private updateSingleVillager(v: VillagerEntity, dt: number, index: number): void {
    const state = useGameStore.getState();
    const jobCfg = JOBS_CONFIG[v.job];
    const winterMultiplier = state.season === 'winter' ? 0.85 : 1.0;
    const effectiveSpeed = jobCfg.moveSpeed * winterMultiplier;

    // Self-defense check for non-military villagers if an enemy gets very close (< 3.5 units)
    if (v.state !== 'COMBAT' && state.enemies.length > 0) {
      const nearbyEnemy = this.findNearestEnemy(v, this.visibleEnemies(v, state.enemies), 3.5);
      if (nearbyEnemy) {
        v.state = 'COMBAT';
        v.targetEntityId = nearbyEnemy.id;
        v.targetType = 'enemy';
      }
    }

    const slot = this.homelessSlot(v, index);
    const sleepTime = this.isResting(v);
    const canBeCalled =
      v.state === 'IDLE' || v.state === 'MOVE_TO_TARGET' || v.state === 'WORK';
    // Bed time: home if they have one, else the fire. Fighters keep the opposite hours.
    if (sleepTime && canBeCalled && v.carryingAmount === 0) {
      if (this.sendToBed(v, index)) return;
    }

    switch (v.state) {
      case 'GATHERING': {
        const bed = bedOf(v, state.buildings);
        const inside =
          v.targetEntityId === v.homeId ||
          (v.job === 'hunter' && v.targetEntityId === v.workplaceId);
        const atHome = !!v.targetEntityId && inside;
        if (atHome && bed?.id !== v.targetEntityId) {
          this.resetToIdle(v, 'ບ່ອນນອນບໍ່ມີແລ້ວ');
          break;
        }
        if (!this.moveAlongPath(v, effectiveSpeed, dt)) break;
        if (atHome) {
          v.statusText =
            bed?.type === 'hunting_lodge' ? '😴 ນອນຫຼັບຢູ່ໂຮງລ່າສັດ' : '😴 ນອນຫຼັບຢູ່ເຮືອນ';
        } else {
          this.faceCenter(v);
          v.statusText = sleepTime ? '😴 ນອນຫຼັບຢູ່ກອງໄຟ' : '🔥 ນັ່ງອ້ອມກອງໄຟ';
        }
        if (sleepTime) break;
        // By day, look for work again every couple of seconds
        v.workTimer += dt;
        if (v.workTimer >= 2) this.resetToIdle(v, 'ກຳລັງຊອກຫາວຽກ...');
        break;
      }

      case 'COMBAT': {
        this.handleCombatState(v, effectiveSpeed, dt);
        break;
      }

      case 'SEEKING_FOOD': {
        const arrived = this.moveAlongPath(v, effectiveSpeed, dt);
        if (arrived) {
          this.faceCenter(v);
          v.workTimer += dt;
          v.statusText = '🍲 ກຳລັງກິນເຂົ້າ...';
          if (v.workTimer >= MEAL_SECONDS) {
            const eaten = useGameStore.getState().consumeResource('food', MEAL_FOOD);
            v.hunger = Math.min(100, v.hunger + eaten * HUNGER_PER_FOOD);
            this.resetToIdle(v, eaten > 0 ? 'ກິນເຂົ້າແລ້ວ' : '⚠️ ອາຫານໃນສາງໝົດ!');
          }
        }
        break;
      }

      case 'SEEKING_WARMTH': {
        const arrived = this.moveAlongPath(v, effectiveSpeed, dt);
        if (arrived) {
          v.workTimer += dt;
          v.statusText = '🔥 ກຳລັງຜີງໄຟໃຫ້ອົບອຸ່ນ...';
          if (v.workTimer >= 1.4) {
            if (this.burnFirewood(v)) {
              v.warmth = Math.min(100, v.warmth + 75);
              this.resetToIdle(v, 'ຮ່າງກາຍອົບອຸ່ນແລ້ວ');
            } else {
              v.warmth = Math.min(38, v.warmth + 15);
              this.resetToIdle(v, '⚠️ ຟືນໃນສາງໝົດ! ໜາວຫຼາຍ!');
            }
          }
        }
        break;
      }

      case 'IDLE': {
        v.workTimer += dt;
        if (v.workTimer < 0.35 + (index % 4) * 0.1) return;
        v.workTimer = 0;

        if (v.carryingAmount > 0 && v.carryingResource) {
          this.sendToTownHall(v);
          return;
        }
        // Only some jobs keep a pouch; anyone else hands it in first
        if ((v.pouchAmount ?? 0) > 0 && !this.usesPouch(v) && this.returnPouch(v)) return;

        this.assignTaskForJob(v);
        // Nothing to do: homeless villagers wait by the fire
        if (slot !== null && !isFighter(v.job) && (v.state as string) === 'IDLE') {
          this.sendToCampfire(v, slot);
        }
        break;
      }

      case 'MOVE_TO_TARGET': {
        const arrived = this.moveAlongPath(v, effectiveSpeed, dt);
        if (arrived) {
          if (!this.isTargetStillValid(v)) {
            this.resetToIdle(v, 'ກຳລັງຊອກຫາວຽກໃໝ່...');
            return;
          }
          v.state = 'WORK';
          v.workTimer = 0;
          v.constructing = false;
          // Aiming at a deer stays quick; deer supply already limits hunting
          const paced = v.targetType === 'building' || v.targetType === 'nature';
          const site = this.siteOf(v);
          const ownTime = this.taskSeconds(v);
          v.workDuration = site
            ? buildSeconds(v.job, site)
            : this.isGatheringMaterial(v)
              ? MATERIAL_GATHER_SECONDS
              : ownTime ?? jobCfg.workDuration * (paced ? WORK_PACE : 1);
          v.statusText = this.getWorkingLabel(v);
        }
        break;
      }

      case 'WORK': {
        if (!this.isTargetStillValid(v)) {
          this.resetToIdle(v, 'ວຽກສຳເລັດແລ້ວ');
          return;
        }

        const summerBoost =
          state.season === 'summer' && v.job === 'farmer' ? 1.2 : 1.0;

        const before = v.workTimer;
        v.workTimer += dt * summerBoost;
        if (this.buildProgress(v, before)) break;
        if (v.workTimer >= v.workDuration) {
          v.workTimer = 0;
          this.completeWorkCycle(v);
        }
        break;
      }

      case 'RETURN_TO_STORAGE': {
        const arrived = this.moveAlongPath(v, effectiveSpeed, dt);
        if (arrived) {
          if (v.targetType === 'deliver') {
            this.deliver(v);
            break;
          }
          if (v.targetType === 'unload') {
            this.emptyPouch(v);
            this.resetToIdle(v, 'ເອົາຂອງໃນຖົງເຂົ້າສາງແລ້ວ');
            break;
          }
          this.storeHands(v);
          this.resetToIdle(v, 'ສົ່ງຊັບພະຍາກອນເຂົ້າສາງແລ້ວ');
        }
        break;
      }
    }
  }

  /** Whether it is this villager's time to sleep. Fighters stay up while enemies are about. */
  private isResting(v: VillagerEntity): boolean {
    const state = useGameStore.getState();
    // Nobody goes to bed before the first fire is lit
    if (!isFounded(state.buildings)) return false;
    if (isFighter(v.job) && state.enemies.length > 0) return false;
    return isSleepTime(v.job, state.timeOfDay);
  }

  /** Place around the fire for a villager without a home, or null if they have one. */
  private homelessSlot(v: VillagerEntity, index: number): number | null {
    const { buildings } = useGameStore.getState();
    return isFounded(buildings) && !bedOf(v, buildings) ? index : null;
  }

  private sendToBed(v: VillagerEntity, index: number): boolean {
    const home = bedOf(v, useGameStore.getState().buildings);
    const path = home
      ? gridManager.findPathWorld(v.x, v.z, home.gridX, home.gridZ, home.size[0], home.size[1])
      : null;
    // No house, or no way to it: sleep by the fire
    if (!home || !path) return this.sendToCampfire(v, index);

    v.path = path;
    this.dropHaul(v);
    v.state = 'GATHERING';
    v.targetEntityId = home.id;
    v.targetType = 'building';
    v.workTimer = 0;
    v.statusText = '🏠 ກຳລັງກັບເຮືອນ';
    return true;
  }

  /** The next stop on a ring that goes round every building of the village. */
  private patrol(v: VillagerEntity): void {
    const { buildings } = useGameStore.getState();
    const center = buildings.find(isVillageCenter);
    if (!center) return;
    const at = (b: BuildingEntity) =>
      gridManager.gridToWorldCenter(b.gridX, b.gridZ, b.size[0], b.size[1]);
    const [cx, cz] = at(center);
    const spread = Math.max(
      ...buildings.map((b) => {
        const [x, z] = at(b);
        return Math.hypot(x - cx, z - cz);
      })
    );
    const radius = Math.min(18, Math.max(4, spread + 2.5));
    const from = Math.atan2(v.z - cz, v.x - cx);

    // Skip ahead along the ring if a stop cannot be reached
    for (let step = 1; step <= 5; step++) {
      const angle = from + step * 0.6;
      const [gx, gz] = gridManager.worldToGrid(
        cx + Math.cos(angle) * radius,
        cz + Math.sin(angle) * radius
      );
      const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
      if (!path || path.length === 0) continue;
      v.path = path;
      v.targetEntityId = 'patrol';
      v.targetType = 'storage';
      v.state = 'MOVE_TO_TARGET';
      v.statusText = '🔥 ກຳລັງຖືຄົບໄຟລາດຕະເວນ';
      return;
    }
  }

  /** The way to a seat around the campfire, or in front of the Town Hall. */
  private seatPath(
    v: VillagerEntity,
    slot: number
  ): { path: [number, number][]; centerId: string } | null {
    const center = useGameStore.getState().buildings.find(isVillageCenter);
    if (!center) return null;

    const [cx, cz] = gridManager.gridToWorldCenter(
      center.gridX,
      center.gridZ,
      center.size[0],
      center.size[1]
    );
    // Seats ring the fire, and a new ring starts every 8: sleepers lie head-out,
    // so rings are spaced a body-length apart
    const ring = Math.floor(slot / 8);
    const angle = (slot % 8) * (Math.PI / 4) + (ring % 2) * (Math.PI / 8);
    const radius = 1.2 + ring * 1.4;
    const [x, z] =
      center.type === 'campfire'
        ? [cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius]
        : [cx + ((slot % 6) - 2.5) * 0.6, cz + 2.1 + Math.floor(slot / 6) * 1.4];

    const [gx, gz] = gridManager.worldToGrid(x, z);
    const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
    if (!path) return null;
    return {
      path: gridManager.isWalkableWorld(x, z) ? [...path, [x, z]] : path,
      centerId: center.id,
    };
  }

  /** Walk to a seat at the village fire to rest. */
  private sendToCampfire(v: VillagerEntity, slot: number): boolean {
    const seat = this.seatPath(v, slot);
    if (!seat) return false;

    v.path = seat.path;
    this.dropHaul(v);
    v.state = 'GATHERING';
    v.targetEntityId = seat.centerId;
    v.targetType = 'building';
    v.workTimer = 0;
    v.statusText = '🔥 ກຳລັງໄປອ້ອມກອງໄຟ';
    return true;
  }

  private faceCenter(v: VillagerEntity): void {
    const center = useGameStore.getState().buildings.find(isVillageCenter);
    if (!center) return;
    const [cx, cz] = gridManager.gridToWorldCenter(
      center.gridX,
      center.gridZ,
      center.size[0],
      center.size[1]
    );
    v.rotationY = Math.atan2(cx - v.x, cz - v.z);
  }

  /**
   * Phase 4.1 & 4.4: Soldier / Archer / Villager Combat Behavior
   */
  private handleCombatState(v: VillagerEntity, speed: number, dt: number): void {
    const state = useGameStore.getState();
    const isMilitary = isFighter(v.job);
    const maxChaseRadius = isMilitary ? 35 : 5;
    const candidates = isMilitary ? state.enemies : this.visibleEnemies(v, state.enemies);
    const enemy = this.findNearestEnemy(v, candidates, maxChaseRadius);

    if (!enemy) {
      this.resetToIdle(v, 'ສັດຕູຖືກຂັບໄລ່ໝົດແລ້ວ');
      return;
    }

    const jobCfg = JOBS_CONFIG[v.job];
    // Barracks Lv.2 grants +25% attack damage bonus to military units
    const barracksBonus =
      isMilitary && v.job !== 'guard' && state.getHighestBarracksLevel() >= 2 ? 1.25 : 1.0;
    const attackRange = jobCfg.attackRange ?? 1.5;
    const attackDamage = Math.round((jobCfg.attackDamage ?? 8) * barracksBonus);

    const dx = enemy.x - v.x;
    const dz = enemy.z - v.z;
    const dist = Math.hypot(dx, dz);
    v.rotationY = Math.atan2(dx, dz);

    const wallBetween = gridManager.findWallOnLine(v.x, v.z, enemy.x, enemy.z) !== null;
    // Arrows fly over walls; melee fighters have to get around them
    if (dist <= attackRange && (v.job === 'archer' || !wallBetween)) {
      v.statusText = `⚔️ ກຳລັງຕໍ່ສູ້ກັບ ${enemy.nameLao}`;
      if (v.attackCooldown <= 0) {
        v.attackCooldown = v.job === 'archer' ? 1.15 : 1.0;
        if (v.job === 'archer') {
          combatSystem.spawnProjectile(
            v.x,
            0.6,
            v.z,
            enemy.x,
            0.5,
            enemy.z,
            '#f472b6'
          );
        }
        combatSystem.damageEnemy(enemy.id, attackDamage);
      }
    } else {
      // Chase enemy directly
      v.statusText = `🏃 ກຳລັງແລ່ນໄປສະກັດ ${enemy.nameLao}`;
      const goal: [number, number] | null = wallBetween
        ? gridManager.findStepWorld(v.x, v.z, enemy.x, enemy.z, 'villager')
        : [enemy.x, enemy.z];
      if (!goal) {
        v.statusText = `🧱 ກຳແພງກັ້ນທາງໄປຫາ ${enemy.nameLao}`;
        return;
      }

      const gx = goal[0] - v.x;
      const gz = goal[1] - v.z;
      const goalDist = Math.hypot(gx, gz);
      if (goalDist === 0) return;
      const move = Math.min(speed * dt, goalDist);
      v.x += (gx / goalDist) * move;
      v.z += (gz / goalDist) * move;
      v.rotationY = Math.atan2(gx, gz);
    }
  }

  private visibleEnemies(v: VillagerEntity, enemies: EnemyEntity[]): EnemyEntity[] {
    return enemies.filter((e) => gridManager.findWallOnLine(v.x, v.z, e.x, e.z) === null);
  }

  /** Burns firewood for one warm-up; upgraded houses need less. False if the store is empty. */
  private burnFirewood(v: VillagerEntity): boolean {
    const { buildings, resources, consumeResource } = useGameStore.getState();
    if (resources.firewood <= 0) return false;

    const shelter = buildings.find((b) => b.id === v.targetEntityId);
    const saving =
      shelter?.type === 'house'
        ? BUILDINGS_CONFIG.house.levels.find((l) => l.level === shelter.level)?.firewoodSaving ?? 0
        : 0;

    this.firewoodDebt += WARMUP_BURN * (1 - saving);
    const whole = Math.floor(this.firewoodDebt + 1e-9);
    this.firewoodDebt -= whole;
    consumeResource('firewood', whole);
    return true;
  }

  private findNearestEnemy(
    v: VillagerEntity,
    enemies: EnemyEntity[],
    maxRadius = Infinity
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRadius;

    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - v.x, e.z - v.z);
      if (d <= bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  /** Sit down to a meal that is being served, or eat at once if starving. */
  private checkForMeal(v: VillagerEntity): void {
    const state = useGameStore.getState();
    // With an empty store, keep working so someone can still bring food in
    if (state.resources.food <= 0 || !isFounded(state.buildings)) return;

    const meal = mealAt(state.timeOfDay, state.day, state.year);
    const due = meal !== null && v.lastMeal !== meal;
    if (!due && v.hunger >= STARVING_HUNGER) return;

    const seat = this.seatPath(v, state.villagers.indexOf(v));
    if (!seat) return;
    if (meal) v.lastMeal = meal;
    v.path = seat.path;
    this.dropHaul(v);
    v.state = 'SEEKING_FOOD';
    v.targetEntityId = seat.centerId;
    v.targetType = 'storage';
    v.workTimer = 0;
    v.statusText = '🍲 ກຳລັງໄປກິນເຂົ້າ';
  }

  private sendToWarmShelter(v: VillagerEntity): void {
    const state = useGameStore.getState();
    // Where they sleep if they have such a place, else the village fire
    const house =
      bedOf(v, state.buildings) ??
      this.findNearestBuilding(
        v,
        state.buildings.filter((b) => isVillageCenter(b) && b.isConstructed)
      ) ??
      state.buildings[0];

    if (house) {
      const path = gridManager.findPathWorld(
        v.x,
        v.z,
        house.gridX,
        house.gridZ,
        house.size[0],
        house.size[1]
      );
      v.path = path ?? [];
      // No way to the house means no house bonus
      v.targetEntityId = path ? house.id : undefined;
      v.targetType = 'building';
    } else {
      v.path = [];
    }

    v.state = 'SEEKING_WARMTH';
    v.workTimer = 0;
    v.statusText = '❄️ ໜາວຫຼາຍ! ກຳລັງກັບເຮືອນໄປຜີງໄຟ...';
  }

  private moveAlongPath(v: VillagerEntity, speed: number, dt: number): boolean {
    if (!v.path || v.path.length === 0) {
      return true;
    }

    const [targetX, targetZ] = v.path[0];
    if (!gridManager.isWalkableWorld(targetX, targetZ)) {
      this.resetToIdle(v, 'ທາງຖືກກັ້ນ, ກຳລັງຊອກທາງໃໝ່...');
      return false;
    }
    const dx = targetX - v.x;
    const dz = targetZ - v.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= speed * dt) {
      v.x = targetX;
      v.z = targetZ;
      v.path.shift();
      return v.path.length === 0;
    } else {
      v.x += (dx / dist) * speed * dt;
      v.z += (dz / dist) * speed * dt;
      v.rotationY = Math.atan2(dx, dz);
      return false;
    }
  }

  private assignTaskForJob(v: VillagerEntity): void {
    const state = useGameStore.getState();

    // A job lasts only as long as the building that gives it
    if (v.job !== 'laborer' && !employerOf(v, state.buildings)) {
      state.setVillagerJob(v.id, 'laborer');
      return;
    }

    // Until the first campfire is lit, everyone works on it
    const unlit = state.buildings.find((b) => b.type === 'campfire' && !b.isConstructed);
    if (unlit) {
      this.workOnCampfire(v, unlit);
      return;
    }

    // Military units: Attack enemies, or move to Rally Point if set, or patrol
    if (isFighter(v.job)) {
      if (state.enemies.length > 0) {
        v.state = 'COMBAT';
        return;
      }
      // Guards walk their rounds; the rally point is for barracks troops
      if (v.job === 'guard') {
        if (this.goToCarcass(v)) return;
        this.patrol(v);
        return;
      }

      if (state.rallyPoint) {
        const [rx, rz] = state.rallyPoint;
        const distToRally = Math.hypot(rx - v.x, rz - v.z);
        if (distToRally > 2.2) {
          const [gx, gz] = gridManager.worldToGrid(rx, rz);
          const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
          if (!path) {
            v.statusText = '🧱 ໄປຈຸດລວມພົນບໍ່ໄດ້ (ທາງຖືກກັ້ນ)';
            return;
          }
          v.path = path;
          v.targetEntityId = 'rally';
          v.targetType = 'storage';
          v.state = 'MOVE_TO_TARGET';
          v.statusText = '🚩 ກຳລັງເຄື່ອນພົນໄປຈຸດລວມພົນ (Rally Point)';
          return;
        } else {
          v.statusText = '🛡️ ເຝົ້າຍາມຢູ່ຈຸດລວມພົນ (Rally Point)';
          return;
        }
      }

      const angle = Math.random() * Math.PI * 2;
      const dist = 5 + Math.random() * 5;
      const [gx, gz] = gridManager.worldToGrid(Math.cos(angle) * dist, Math.sin(angle) * dist);
      const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
      if (!path) return;
      v.path = path;
      v.targetEntityId = 'patrol';
      v.targetType = 'storage';
      v.state = 'MOVE_TO_TARGET';
      v.statusText = '🛡️ ກຳລັງຍ່າງລາດຕະເວນໝູ່ບ້ານ';
      return;
    }

    // 1. Builder: Prioritize unconstructed buildings, then damaged buildings, then chop wood
    if (v.job === 'builder') {
      if (this.workOnSites(v)) return;

      const damaged = this.findNearestBuilding(
        v,
        state.buildings.filter((b) => !isBuildSite(b) && b.hp < b.maxHp)
      );
      if (damaged) {
        this.navigateToBuilding(
          v,
          damaged,
          `🔧 ກຳລັງຍ່າງໄປສ້ອມແປງ ${BUILDINGS_CONFIG[damaged.type].nameLao}`
        );
        return;
      }
    }

    // The building this villager was hired at, if it is still standing
    const workplace = state.buildings.find((b) => b.id === v.workplaceId && b.isConstructed);
    const ownOrAny = (type: BuildingEntity['type']) =>
      workplace?.type === type
        ? [workplace]
        : state.buildings.filter((b) => b.type === type && b.isConstructed);

    if (v.job === 'tailor') {
      if (workplace) this.tailorWork(v, workplace);
      return;
    }

    if ((v.job === 'lumberjack' || v.job === 'laborer') && this.startFuelRun(v)) return;

    // 2. Lumberjack
    if (v.job === 'lumberjack') {
      const woodcutter = this.findNearestBuilding(v, ownOrAny('woodcutter'));
      // Split logs while there is room, keeping some wood back for building
      const short = state.resources.firewood < nightBurn(state.season) * 2;
      const wantFirewood =
        state.resources.firewood < firewoodCapacity(state.buildings) &&
        state.resources.wood >= (short ? WOOD_PER_SPLIT : 10);

      if (woodcutter && wantFirewood) {
        this.navigateToBuilding(v, woodcutter, 'ກຳລັງຍ່າງໄປຜ່າຟືນຢູ່ໂຮງຕັດຟືນ');
        return;
      }

      const tree = this.findNearestNature(v, state.natureNodes, ['tree'], workplace);
      if (tree) {
        this.navigateToNature(v, tree, 'ກຳລັງຍ່າງໄປຕັດຕົ້ນໄມ້');
        return;
      }
    }

    // 3. Farmer
    if (v.job === 'farmer') {
      if (state.season === 'winter') {
        const berryOrTree = this.findNearestNature(v, state.natureNodes, ['berry', 'tree']);
        if (berryOrTree) {
          this.navigateToNature(
            v,
            berryOrTree,
            '❄️ ລະດູໜາວປູກພືດບໍ່ໄດ້ (ຊ່ວຍຫາຟືນ/ອາຫານປ່າ)'
          );
          return;
        }
        v.statusText = '❄️ ລະດູໜາວໄຮ່ນາຢຸດຜະລິດ';
        return;
      }

      const farm = this.findNearestBuilding(v, ownOrAny('farm'));
      if (farm) {
        this.navigateToBuilding(v, farm, 'ກຳລັງຍ່າງໄປເຮັດນາ');
        return;
      }

      const berry = this.findNearestNature(v, state.natureNodes, ['berry']);
      if (berry) {
        this.navigateToNature(v, berry, 'ກຳລັງຍ່າງໄປເກັບໝາກໄມ້ປ່າ');
        return;
      }
    }

    // 4. Miner
    if (v.job === 'miner') {
      const rockOrIron = this.findNearestNature(
        v,
        state.natureNodes,
        ['rock', 'iron_ore'],
        workplace
      );
      if (rockOrIron) {
        this.navigateToNature(
          v,
          rockOrIron,
          rockOrIron.type === 'iron_ore' ? 'ກຳລັງຍ່າງໄປຂຸດແຮ່ເຫຼັກ' : 'ກຳລັງຍ່າງໄປຂຸດຫີນ'
        );
        return;
      }
    }

    // 5. Hunter: stalk the deer nearest the lodge, or wait there for more
    if (v.job === 'hunter') {
      if (!workplace) return;
      if (this.stalkDeer(v, workplace)) return;

      const [wx, wz] = gridManager.gridToWorldCenter(
        workplace.gridX,
        workplace.gridZ,
        workplace.size[0],
        workplace.size[1]
      );
      if (Math.hypot(wx - v.x, wz - v.z) > 3) {
        this.navigateToBuilding(v, workplace, 'ກັບໄປລໍກວາງຢູ່ໂຮງລ່າສັດ');
      } else {
        v.statusText = '🦌 ລໍກວາງເຂົ້າມາໃກ້';
      }
      return;
    }

    // 6. Laborer
    // With no guard to do it, a labourer brings in what was killed
    const guarded = state.villagers.some((o) => o.job === 'guard');
    if (!guarded && this.goToCarcass(v)) return;
    if (this.collectSticks(v)) return;
    if (!this.shouldForage(v) && v.job !== 'builder' && this.workOnSites(v)) return;

    // Material goes into the pouch only while there is room for that kind
    let types: NatureNodeEntity['type'][] = ['berry', 'tree', 'rock'];
    if (this.usesPouch(v)) {
      const held = v.pouchAmount ?? 0;
      const same = v.pouchResource && MATERIAL_NODE[v.pouchResource];
      if (held >= HAUL_LOAD) types = ['berry'];
      else if (held > 0 && same) types = ['berry', same];
    }

    // Food first when the store is low, or the village starves while cutting wood
    const node =
      (state.resources.food < foodForADay(state.villagers.length)
        ? this.findNearestNature(v, state.natureNodes, ['berry'])
        : null) ?? this.findNearestNature(v, state.natureNodes, types);
    if (node) {
      this.navigateToNature(
        v,
        node,
        node.type === 'berry' ? 'ກຳລັງໄປເກັບໝາກໄມ້' : 'ກຳລັງຍ່າງໄປຫາຊັບພະຍາກອນ'
      );
    } else {
      v.statusText = types.length === 1 ? 'ຖົງເຕັມ ລໍໄຊຕ໌ກໍ່ສ້າງ' : 'ພັກຜ່ອນຢູ່ໝູ່ບ້ານ';
    }
  }

  /**
   * Whether this villager leaves building sites alone to look for food. When the
   * store runs low the labourers split the work, so sites never stand empty.
   */
  private shouldForage(v: VillagerEntity): boolean {
    const { resources, villagers, buildings, natureNodes } = useGameStore.getState();
    // Less than a day's eating in store counts as low
    if (resources.food >= foodForADay(villagers.length)) return false;
    if (!natureNodes.some((n) => n.type === 'berry')) return false;
    if (v.job !== 'laborer' || !buildings.some(isActiveSite)) return true;

    const crew = villagers.filter((o) => o.job === 'laborer');
    // Not even the next meal is in store: send more of them after food
    const share = resources.food < foodForAMeal(villagers.length) ? 2 / 3 : 1 / 2;
    const foragers = Math.min(Math.round(crew.length * share), crew.length - 1);
    return crew.findIndex((o) => o.id === v.id) < foragers;
  }

  private stalkDeer(v: VillagerEntity, lodge: BuildingEntity): boolean {
    const state = useGameStore.getState();
    const [lx, lz] = gridManager.gridToWorldCenter(
      lodge.gridX,
      lodge.gridZ,
      lodge.size[0],
      lodge.size[1]
    );
    // Two hunters never go after the same animal
    const claimed = new Set(
      state.villagers.filter((o) => o.id !== v.id && o.targetType === 'deer').map((o) => o.targetEntityId)
    );
    const nearest = state.deer
      .filter((d) => !claimed.has(d.id))
      .sort((a, b) => Math.hypot(a.x - lx, a.z - lz) - Math.hypot(b.x - lx, b.z - lz));

    for (const d of nearest.slice(0, 3)) {
      const [gx, gz] = gridManager.worldToGrid(d.x, d.z);
      const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
      if (!path) continue;
      v.path = path;
      v.targetEntityId = d.id;
      v.targetType = 'deer';
      v.state = 'MOVE_TO_TARGET';
      v.statusText = '🏹 ກຳລັງຕາມຮອຍກວາງ';
      return true;
    }
    return false;
  }

  /** The arrow flies: the deer becomes meat to carry home. */
  private shootDeer(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const target = state.deer.find((d) => d.id === v.targetEntityId);
    if (!target || Math.hypot(target.x - v.x, target.z - v.z) > 4) {
      this.resetToIdle(v, 'ກວາງຍ່າງໄປໄກແລ້ວ');
      return;
    }
    combatSystem.spawnProjectile(v.x, 0.6, v.z, target.x, 0.5, target.z, '#fde68a');
    useGameStore.setState({ deer: state.deer.filter((d) => d.id !== target.id) });

    const lodge = state.buildings.find((b) => b.id === v.workplaceId);
    const bonus =
      BUILDINGS_CONFIG.hunting_lodge.levels.find((l) => l.level === lodge?.level)
        ?.productionBonus ?? 1;
    v.carryingResource = 'food';
    v.carryingAmount = Math.round(MEAT_PER_DEER * bonus);
    v.carryingHide = DEER_HIDES;
    this.sendToTownHall(v);
  }

  /** Carry wood to the first fire, then build it. */
  private workOnCampfire(v: VillagerEntity, campfire: BuildingEntity): void {
    if (materialsComplete(campfire)) {
      this.navigateToBuilding(v, campfire, 'ກຳລັງໄປສ້າງກອງໄຟ');
      return;
    }
    if (this.startHaul(v, [campfire])) return;

    // Others are already bringing all the wood: pick berries meanwhile
    const berry = this.findNearestNature(v, useGameStore.getState().natureNodes, ['berry']);
    if (berry) this.navigateToNature(v, berry, 'ກຳລັງໄປເກັບໝາກໄມ້');
    else v.statusText = 'ລໍຖ້າໄມ້ມາຄົບ';
  }

  /** Build the nearest ready site, or carry materials to one. False if there is neither. */
  private workOnSites(v: VillagerEntity): boolean {
    const sites = useGameStore.getState().buildings.filter(isActiveSite);
    const ready = this.findNearestBuilding(
      v,
      sites.filter((b) => b.hallProgress !== undefined || materialsComplete(b))
    );
    if (ready) {
      this.navigateToBuilding(
        v,
        ready,
        `ກຳລັງຍ່າງໄປກໍ່ສ້າງ ${BUILDINGS_CONFIG[ready.type].nameLao}`
      );
      return true;
    }
    return this.startHaul(
      v,
      sites.filter((b) => b.hallProgress === undefined && !materialsComplete(b))
    );
  }

  /** What a site still needs, minus what others are already bringing. */
  private unclaimed(site: BuildingEntity, resource: ResourceType, v: VillagerEntity): number {
    const line = materialLines(site).find((l) => l.type === resource);
    if (!line) return 0;
    const coming = useGameStore
      .getState()
      .villagers.filter(
        (o) => o.id !== v.id && o.haulSiteId === site.id && o.haulResource === resource
      )
      .reduce((total, o) => total + (o.haulAmount ?? 0), 0);
    return line.required - line.delivered - coming;
  }

  /**
   * Take one load towards the nearest site: from the pouch if it already holds what is
   * needed, else from the store if it has some, else from the land.
   */
  private startHaul(v: VillagerEntity, sites: BuildingEntity[]): boolean {
    const state = useGameStore.getState();
    const held = v.pouchAmount ?? 0;
    const holding = held > 0 ? v.pouchResource : undefined;

    if (holding) {
      const site = this.findNearestBuilding(
        v,
        sites.filter((s) => this.unclaimed(s, holding, v) > 0)
      );
      if (site) {
        v.haulSiteId = site.id;
        v.haulResource = holding;
        v.haulAmount = held;
        this.carryToSite(v);
        return true;
      }
    }

    const open = sites.filter((s) =>
      materialLines(s).some((l) => this.unclaimed(s, l.type, v) > 0)
    );
    const site = this.findNearestBuilding(v, open);
    if (!site) return false;
    // One kind at a time: the other kind has to go into the store first
    if (holding) return this.returnPouch(v);

    for (const { type } of materialLines(site)) {
      const amount = Math.min(HAUL_LOAD, this.unclaimed(site, type, v));
      if (amount <= 0) continue;
      v.haulSiteId = site.id;
      v.haulResource = type;
      v.haulAmount = amount;

      const store = state.buildings.find((b) => isVillageCenter(b) && b.isConstructed);
      if (store && state.resources[type] > 0) {
        this.navigateToBuilding(v, store, 'ໄປເບີກວັດສະດຸຈາກສາງ');
        if (v.state === 'MOVE_TO_TARGET') {
          v.targetType = 'withdraw';
          return true;
        }
      }

      const nodeType = MATERIAL_NODE[type];
      if (!nodeType) continue;
      const node = this.findNearestNature(v, state.natureNodes, [nodeType], site);
      if (node) {
        this.navigateToNature(v, node, 'ກຳລັງໄປຫາວັດສະດຸ');
        if (v.state === 'MOVE_TO_TARGET') return true;
      }
    }
    this.dropHaul(v);
    return false;
  }

  private dropHaul(v: VillagerEntity): void {
    v.haulSiteId = undefined;
    v.haulResource = undefined;
    v.haulAmount = undefined;
  }

  /** Walk the pouch to its site. If the site is gone or paused, the pouch is kept. */
  private carryToSite(v: VillagerEntity): void {
    const site = useGameStore.getState().buildings.find((b) => b.id === v.haulSiteId);
    const wanted = site && !site.isConstructed && !site.constructionPaused;
    const path = wanted
      ? gridManager.findPathWorld(v.x, v.z, site.gridX, site.gridZ, site.size[0], site.size[1])
      : null;
    if (!site || !path) {
      this.resetToIdle(v, 'ເກັບວັດສະດຸໄວ້ໃນຖົງ');
      return;
    }
    v.path = path;
    v.targetEntityId = site.id;
    v.targetType = 'deliver';
    v.state = 'RETURN_TO_STORAGE';
    v.statusText = `ກຳລັງຂົນວັດສະດຸໄປໄຊຕ໌ (${v.pouchAmount ?? 0})`;
  }

  /** Put down what the site still needs; the rest stays in the pouch. */
  private deliver(v: VillagerEntity): void {
    const site = useGameStore.getState().buildings.find((b) => b.id === v.targetEntityId);
    const resource = v.pouchResource;
    const held = v.pouchAmount ?? 0;
    const line = site && materialLines(site).find((l) => l.type === resource);
    const used =
      line && site && !site.isConstructed ? Math.min(held, line.required - line.delivered) : 0;
    if (used > 0 && site && line) {
      useGameStore.setState((s) => ({
        buildings: s.buildings.map((b) =>
          b.id === site.id
            ? { ...b, delivered: { ...b.delivered, [line.type]: line.delivered + used } }
            : b
        ),
      }));
      v.pouchAmount = held - used;
      if (v.pouchAmount === 0) v.pouchResource = undefined;
    }
    this.resetToIdle(v, 'ວາງວັດສະດຸແລ້ວ');
  }

  /** Whether material gathered now stays with this villager. Everyone's does before the first fire. */
  private usesPouch(v: VillagerEntity): boolean {
    return keepsPouch(v.job) || !isFounded(useGameStore.getState().buildings);
  }

  private emptyPouch(v: VillagerEntity): void {
    if (v.pouchResource && v.pouchAmount) {
      useGameStore.getState().depositResource(v.pouchResource, v.pouchAmount);
    }
    v.pouchResource = undefined;
    v.pouchAmount = 0;
  }

  /** Walk the pouch to the store. False if there is no store to reach. */
  private returnPouch(v: VillagerEntity): boolean {
    const store = useGameStore
      .getState()
      .buildings.find((b) => isVillageCenter(b) && b.isConstructed);
    if (!store) return false;
    const path = gridManager.findPathWorld(
      v.x,
      v.z,
      store.gridX,
      store.gridZ,
      store.size[0],
      store.size[1]
    );
    if (!path) return false;
    this.dropHaul(v);
    v.path = path;
    v.targetEntityId = store.id;
    v.targetType = 'unload';
    v.state = 'RETURN_TO_STORAGE';
    v.statusText = `ກຳລັງເອົາຂອງໃນຖົງເຂົ້າສາງ (${v.pouchAmount ?? 0})`;
    return true;
  }

  /** The building site this villager is working on, if that is what they are doing. */
  private siteOf(v: VillagerEntity): BuildingEntity | undefined {
    if (v.targetType !== 'building') return undefined;
    const b = useGameStore.getState().buildings.find((item) => item.id === v.targetEntityId);
    return b && isBuildSite(b) ? b : undefined;
  }

  /** Before there is a hut, a few labourers keep the pile by the campfire stocked. */
  private collectSticks(v: VillagerEntity): boolean {
    const { buildings, villagers, resources, season, natureNodes } = useGameStore.getState();
    if (v.job !== 'laborer' || finishedHuts(buildings).length > 0) return false;

    const others = villagers.filter(
      (o) => o.id !== v.id && (o.targetType === 'sticks' || o.carryingResource === 'firewood')
    );
    const wanted = Math.min(firewoodCapacity(buildings), nightBurn(season) * 2);
    const crew = villagers.filter((o) => o.job === 'laborer').length;
    if (resources.firewood + others.length * STICKS_PER_TRIP >= wanted) return false;
    if (others.length >= Math.max(1, Math.floor(crew / 3))) return false;

    const tree = this.findNearestNature(v, natureNodes, ['tree']);
    if (!tree) return false;
    this.navigateToNature(v, tree, 'ກຳລັງໄປເກັບກິ່ງໄມ້ເປັນຟືນ');
    if ((v.state as string) !== 'MOVE_TO_TARGET') return false;
    v.targetType = 'sticks';
    return true;
  }

  /** Each evening one villager carries the night's firewood from the hut to the fire. */
  private startFuelRun(v: VillagerEntity): boolean {
    const { buildings, resources, timeOfDay, day, year } = useGameStore.getState();
    const hour = Math.floor(timeOfDay * 24);
    const tonight = `${year}-${day}`;
    if (hour < 17 || hour >= 19 || this.fuelRun === tonight || resources.firewood <= 0) {
      return false;
    }
    const hut = this.findNearestBuilding(v, finishedHuts(buildings));
    if (!hut) return false;
    this.navigateToBuilding(v, hut, 'ກຳລັງໄປເອົາຟືນມາໃສ່ກອງໄຟ');
    if ((v.state as string) !== 'MOVE_TO_TARGET') return false;
    v.targetType = 'fetch';
    this.fuelRun = tonight;
    return true;
  }

  /** How long food and firewood work takes, or null for other work. */
  private taskSeconds(v: VillagerEntity): number | null {
    const { natureNodes, buildings } = useGameStore.getState();
    if (v.targetType === 'carcass') return SKINNING_SECONDS;
    if (v.targetType === 'sticks') return STICK_SECONDS;
    if (v.targetType === 'fetch') return FETCH_SECONDS;
    if (v.targetType === 'nature') {
      const node = natureNodes.find((n) => n.id === v.targetEntityId);
      return node?.type === 'berry' ? BERRY_SECONDS : null;
    }
    const b = v.targetType === 'building' && buildings.find((i) => i.id === v.targetEntityId);
    if (!b || !b.isConstructed) return null;
    if (b.type === 'woodcutter') return SPLIT_SECONDS;
    if (b.type === 'tailor') return SEWING_SECONDS;
    return b.type === 'farm' ? FARM_SECONDS : null;
  }

  private isGatheringMaterial(v: VillagerEntity): boolean {
    if (v.targetType !== 'nature') return false;
    const node = useGameStore.getState().natureNodes.find((n) => n.id === v.targetEntityId);
    return !!node && isMaterialNode(node.type);
  }

  /**
   * Add a site's progress bit by bit as the work cycle runs, so its bar moves.
   * True when this villager's building work is over.
   */
  private buildProgress(v: VillagerEntity, before: number): boolean {
    const state = useGameStore.getState();
    const site =
      v.targetType === 'building'
        ? state.buildings.find((b) => b.id === v.targetEntityId)
        : undefined;

    if (!site || !isBuildSite(site)) {
      if (!v.constructing) return false;
      // Someone else finished it
      this.resetToIdle(v, 'ວຽກສຳເລັດແລ້ວ');
      return true;
    }
    v.constructing = true;

    // One work cycle on a site is the whole building, so the percent follows the timer
    const done = (timer: number) => Math.floor(100 * Math.min(1, timer / v.workDuration));
    const gain = done(v.workTimer) - done(before);
    if (gain <= 0) return false;

    if (state.advanceBuildingConstruction(site.id, gain)) {
      const builtType = site.hallProgress !== undefined ? 'town_hall' : site.type;
      this.resetToIdle(v, `ສ້າງ ${BUILDINGS_CONFIG[builtType].nameLao} ສຳເລັດແລ້ວ!`);
      return true;
    }
    const progress = site.hallProgress ?? site.constructionProgress;
    v.statusText = `ກຳລັງກໍ່ສ້າງ (${Math.min(100, progress + gain)}%)`;
    return false;
  }

  private completeWorkCycle(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const jobCfg = JOBS_CONFIG[v.job];

    if (v.targetType === 'deer') {
      this.shootDeer(v);
      return;
    }

    if (v.targetType === 'carcass') {
      this.skin(v);
      return;
    }
    if (v.targetType === 'sticks') {
      v.carryingResource = 'firewood';
      v.carryingAmount = STICKS_PER_TRIP;
      this.sendToTownHall(v);
      return;
    }
    if (v.targetType === 'fetch') {
      const load = state.consumeResource('firewood', nightBurn(state.season));
      if (load <= 0) {
        this.resetToIdle(v, 'ບໍ່ມີຟືນໃນໂຮງ');
        return;
      }
      v.carryingResource = 'firewood';
      v.carryingAmount = load;
      this.sendToTownHall(v);
      v.statusText = `🔥 ແບກຟືນໄປໃສ່ກອງໄຟ (${load})`;
      return;
    }

    if (v.haulSiteId && v.haulResource) {
      const resource = v.haulResource;
      const held = v.pouchAmount ?? 0;
      const room = HAUL_LOAD - held;
      // From the store take only what is needed; from the land fill the pouch
      const wanted =
        v.targetType === 'withdraw' ? Math.min(room, v.haulAmount ?? room) : room;
      let got = 0;
      if (v.targetType === 'withdraw') {
        got = state.consumeResource(resource, wanted);
      } else if (v.targetType === 'nature' && v.targetEntityId) {
        const result = state.extractFromNatureNode(v.targetEntityId, wanted);
        got = result?.resource === resource ? result.extracted : 0;
      }
      if (got <= 0) {
        this.dropHaul(v);
        this.resetToIdle(v, 'ຫາວັດສະດຸບໍ່ໄດ້');
        return;
      }
      v.pouchResource = resource;
      v.pouchAmount = held + got;
      v.haulAmount = v.pouchAmount;
      this.carryToSite(v);
      return;
    }

    if (v.targetType === 'building' && v.targetEntityId) {
      const b = state.buildings.find((item) => item.id === v.targetEntityId);
      if (!b) {
        this.resetToIdle(v, 'ອາຄານບໍ່ມີຢູ່ແລ້ວ');
        return;
      }

      // Sites gain progress while the work is going on
      if (isBuildSite(b)) return;

      // Repairing damaged building
      if (v.job === 'builder' && b.hp < b.maxHp) {
        state.repairBuilding(b.id, 40);
        if (b.hp + 40 >= b.maxHp) {
          this.resetToIdle(v, `ສ້ອມແປງ ${BUILDINGS_CONFIG[b.type].nameLao} ສຳເລັດ!`);
        } else {
          v.statusText = `🔧 ກຳລັງສ້ອມແປງ ${BUILDINGS_CONFIG[b.type].nameLao}`;
        }
        return;
      }

      if (b.type === 'farm') {
        if (state.season === 'winter') {
          this.resetToIdle(v, '❄️ ລະດູໜາວປູກພືດບໍ່ໄດ້');
          return;
        }
        const lvlCfg = BUILDINGS_CONFIG.farm.levels.find((l) => l.level === b.level);
        const bonus = lvlCfg?.productionBonus ?? 1;
        const autumnMult = state.season === 'autumn' ? 1.2 : 1.0;
        v.carryingResource = 'food';
        v.carryingAmount = Math.round(jobCfg.harvestAmount * bonus * autumnMult);
        this.sendToTownHall(v);
        return;
      }

      if (b.type === 'tailor') {
        this.sew(v);
        return;
      }

      if (b.type === 'woodcutter') {
        // Logs are split and stacked right there in the hut
        const used = state.consumeResource('wood', WOOD_PER_SPLIT);
        if (used > 0) {
          const amount = splitYield(b);
          state.depositResource('firewood', amount);
          v.made = { resource: 'firewood', amount, count: (v.made?.count ?? 0) + 1 };
        }
        this.resetToIdle(v, used > 0 ? 'ເກັບຟືນໄວ້ໃນໂຮງແລ້ວ' : 'ບໍ່ມີໄມ້ໃຫ້ຜ່າ');
        return;
      }
    }

    if (v.targetType === 'nature' && v.targetEntityId) {
      const material = this.isGatheringMaterial(v);
      if (material && this.usesPouch(v)) {
        const held = v.pouchAmount ?? 0;
        const got = state.extractFromNatureNode(v.targetEntityId, HAUL_LOAD - held);
        if (got && got.extracted > 0) {
          v.pouchResource = got.resource;
          v.pouchAmount = held + got.extracted;
        }
        this.resetToIdle(v, 'ເກັບໃສ່ຖົງແລ້ວ');
        return;
      }
      const result = state.extractFromNatureNode(
        v.targetEntityId,
        material ? HAUL_LOAD : BERRY_PER_TRIP
      );
      if (result && result.extracted > 0) {
        v.carryingResource = result.resource;
        v.carryingAmount = result.extracted;
        this.sendToTownHall(v);
        return;
      }
    }

    this.resetToIdle(v, 'ລໍຖ້າວຽກຕໍ່ໄປ');
  }

  /** Put down everything being carried. */
  private storeHands(v: VillagerEntity): void {
    const state = useGameStore.getState();
    if (v.carryingResource && v.carryingAmount > 0) {
      state.depositResource(v.carryingResource, v.carryingAmount);
    }
    if (v.carryingHide) state.depositResource('hide', v.carryingHide);
    v.carryingResource = undefined;
    v.carryingAmount = 0;
    v.carryingHide = 0;
  }

  /** Walk to the nearest carcass nobody else is after. */
  private goToCarcass(v: VillagerEntity): boolean {
    const { carcasses, villagers } = useGameStore.getState();
    const claimed = new Set(
      villagers.filter((o) => o.id !== v.id && o.targetType === 'carcass').map((o) => o.targetEntityId)
    );
    const nearest = carcasses
      .filter((c) => !claimed.has(c.id))
      .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
    for (const c of nearest) {
      const [gx, gz] = gridManager.worldToGrid(c.x, c.z);
      const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
      if (!path) continue;
      v.path = path;
      v.targetEntityId = c.id;
      v.targetType = 'carcass';
      v.state = 'MOVE_TO_TARGET';
      v.statusText = '🥩 ກຳລັງໄປເກັບຊີ້ນ ແລະ ໜັງ';
      return true;
    }
    return false;
  }

  /** The carcass becomes meat and hides to carry home. */
  private skin(v: VillagerEntity): void {
    const { carcasses } = useGameStore.getState();
    const carcass = carcasses.find((c) => c.id === v.targetEntityId);
    if (!carcass) {
      this.resetToIdle(v, 'ຊາກບໍ່ມີແລ້ວ');
      return;
    }
    useGameStore.setState({ carcasses: carcasses.filter((c) => c.id !== carcass.id) });
    v.carryingResource = 'food';
    v.carryingAmount = carcass.meat;
    v.carryingHide = carcass.hides;
    this.sendToTownHall(v);
  }

  /** A tailor sews while there are hides and somebody without a coat. */
  private tailorWork(v: VillagerEntity, shop: BuildingEntity): void {
    const { resources, villagers } = useGameStore.getState();
    if (!nextForCoat(villagers)) v.statusText = 'ທຸກຄົນມີເສື້ອແລ້ວ';
    else if (resources.hide < COAT_HIDES) v.statusText = `ລໍໜັງສັດ (${resources.hide}/${COAT_HIDES})`;
    else this.navigateToBuilding(v, shop, 'ກຳລັງໄປຕັດເສື້ອ');
  }

  private sew(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const wearer = nextForCoat(state.villagers);
    if (!wearer || state.resources.hide < COAT_HIDES) {
      this.resetToIdle(v, 'ລໍໜັງສັດ');
      return;
    }
    state.consumeResource('hide', COAT_HIDES);
    wearer.hasCoat = true;
    useUIStore.getState().showNotification(`🧥 ${wearer.name} ໄດ້ໃສ່ເສື້ອໜັງແລ້ວ`);
    this.resetToIdle(v, 'ຕັດເສື້ອສຳເລັດ');
  }

  private sendToTownHall(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const townHall = state.buildings.find(isVillageCenter);
    if (!townHall) {
      this.storeHands(v);
      this.resetToIdle(v, 'ສົ່ງຂອງສຳເລັດ');
      return;
    }

    const path = gridManager.findPathWorld(
      v.x,
      v.z,
      townHall.gridX,
      townHall.gridZ,
      townHall.size[0],
      townHall.size[1]
    );
    if (!path) {
      this.resetToIdle(v, '🧱 ໄປສາງກາງບໍ່ໄດ້ (ທາງຖືກກັ້ນ)');
      return;
    }
    v.path = path;
    v.targetEntityId = townHall.id;
    v.targetType = 'storage';
    v.state = 'RETURN_TO_STORAGE';
    v.statusText = `ກຳລັງຂົນສົ່ງເຂົ້າສາງກາງ (+${v.carryingAmount})`;
  }

  private navigateToBuilding(v: VillagerEntity, b: BuildingEntity, label: string): void {
    const path = gridManager.findPathWorld(v.x, v.z, b.gridX, b.gridZ, b.size[0], b.size[1]);
    if (!path) return;
    v.path = path;
    v.targetEntityId = b.id;
    v.targetType = 'building';
    v.state = 'MOVE_TO_TARGET';
    v.statusText = label;
  }

  private navigateToNature(v: VillagerEntity, node: NatureNodeEntity, label: string): void {
    const path = gridManager.findPathWorld(v.x, v.z, node.gridX, node.gridZ, 1, 1);
    if (!path) return;
    v.path = path;
    v.targetEntityId = node.id;
    v.targetType = 'nature';
    v.state = 'MOVE_TO_TARGET';
    v.statusText = label;
  }

  private findNearestBuilding(
    v: VillagerEntity,
    candidates: BuildingEntity[]
  ): BuildingEntity | null {
    if (candidates.length === 0) return null;
    let best: BuildingEntity | null = null;
    let bestDist = Infinity;

    const reach = gridManager.getReachable(v.x, v.z);
    for (const b of candidates) {
      if (!gridManager.canReach(reach, b.gridX, b.gridZ, b.size[0], b.size[1])) continue;
      const [wx, wz] = gridManager.gridToWorldCenter(b.gridX, b.gridZ, b.size[0], b.size[1]);
      const d = Math.hypot(wx - v.x, wz - v.z);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  private findNearestNature(
    v: VillagerEntity,
    nodes: NatureNodeEntity[],
    allowedTypes: Array<NatureNodeEntity['type']>,
    /** Search outwards from this building instead of from the villager. */
    around?: BuildingEntity
  ): NatureNodeEntity | null {
    const [fromX, fromZ] = around
      ? gridManager.gridToWorldCenter(around.gridX, around.gridZ, around.size[0], around.size[1])
      : [v.x, v.z];
    const priorityIds = useGameStore.getState().priorityNatureIds;
    const reach = gridManager.getReachable(v.x, v.z);
    const filtered = nodes.filter(
      (n) => allowedTypes.includes(n.type) && gridManager.canReach(reach, n.gridX, n.gridZ)
    );
    if (filtered.length === 0) return null;

    const priorityCandidates = filtered.filter((n) => priorityIds.includes(n.id));
    const pool = priorityCandidates.length > 0 ? priorityCandidates : filtered;

    let best: NatureNodeEntity | null = null;
    let bestDist = Infinity;
    for (const n of pool) {
      const [wx, wz] = gridManager.gridToWorldCenter(n.gridX, n.gridZ, 1, 1);
      const d = Math.hypot(wx - fromX, wz - fromZ);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  private isTargetStillValid(v: VillagerEntity): boolean {
    if (v.targetEntityId === 'patrol' || v.targetEntityId === 'rally') return true;
    const state = useGameStore.getState();
    if (v.targetType === 'withdraw') {
      return state.buildings.some((b) => b.id === v.haulSiteId && isActiveSite(b));
    }
    if (v.targetType === 'building') {
      const b = state.buildings.find((item) => item.id === v.targetEntityId);
      if (!b) return false;
      if (isBuildSite(b) && b.constructionPaused) return false;
      if (v.targetType === 'building' && !b.isConstructed && !materialsComplete(b)) return false;
      if (v.job === 'builder' && !isBuildSite(b) && b.hp >= b.maxHp) return false;
      if (b.type === 'farm' && state.season === 'winter') return false;
      return true;
    }
    if (v.targetType === 'nature' || v.targetType === 'sticks') {
      return state.natureNodes.some((n) => n.id === v.targetEntityId);
    }
    if (v.targetType === 'carcass') {
      return state.carcasses.some((c) => c.id === v.targetEntityId);
    }
    if (v.targetType === 'fetch') {
      return state.resources.firewood > 0 && finishedHuts(state.buildings).length > 0;
    }
    if (v.targetType === 'deer') {
      return state.deer.some((d) => d.id === v.targetEntityId);
    }
    return true;
  }

  private getWorkingLabel(v: VillagerEntity): string {
    if (v.targetType === 'carcass') return 'ກຳລັງລອກໜັງ...';
    if (v.job === 'tailor') return 'ກຳລັງຕັດເສື້ອ...';
    if (v.targetType === 'sticks') return 'ກຳລັງເກັບກິ່ງໄມ້ເປັນຟືນ...';
    if (v.targetType === 'fetch') return 'ກຳລັງຂົນຟືນອອກຈາກໂຮງ...';
    if (v.targetType === 'building') {
      const b = useGameStore.getState().buildings.find((item) => item.id === v.targetEntityId);
      if (b && isBuildSite(b)) {
        const builtType = b.hallProgress !== undefined ? 'town_hall' : b.type;
        const progress = b.hallProgress ?? b.constructionProgress;
        return `ກຳລັງກໍ່ສ້າງ ${BUILDINGS_CONFIG[builtType].nameLao} (${progress}%)`;
      }
      if (b && b.hp < b.maxHp && v.job === 'builder') {
        return `🔧 ກຳລັງສ້ອມແປງ ${BUILDINGS_CONFIG[b.type].nameLao}`;
      }
      if (b?.type === 'farm') return 'ກຳລັງເກັບກ່ຽວເຂົ້າໃນນາ...';
      if (b?.type === 'woodcutter') return 'ກຳລັງຜ່າຟືນ...';
    }
    if (v.job === 'hunter' && v.targetType === 'deer') return '🏹 ກຳລັງເລັງກວາງ...';
    if (v.job === 'lumberjack') return 'ກຳລັງຕັດຕົ້ນໄມ້...';
    if (v.job === 'miner') return 'ກຳລັງຂຸດເຈາະຫີນ/ແຮ່...';
    if (v.job === 'farmer') return 'ກຳລັງເກັບກ່ຽວອາຫານ...';
    if (isFighter(v.job)) return '🛡️ ກຳລັງເຝົ້າຍາມ...';
    return 'ກຳລັງເຮັດວຽກ...';
  }

  private resetToIdle(v: VillagerEntity, statusText: string): void {
    // Whatever is in the pouch stays there; only the claim on the site is freed
    this.dropHaul(v);
    v.constructing = false;
    v.state = 'IDLE';
    v.path = [];
    v.targetEntityId = undefined;
    v.targetType = undefined;
    v.workTimer = 0;
    v.statusText = statusText;
  }
}

export const villagerAI = new VillagerAIManager();
