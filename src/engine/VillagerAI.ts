import {
  attackDamageMultiplier,
  cartMoveMultiplier,
  coldMultiplier,
  damageTakenMultiplier,
  EQUIPMENT_CONFIG,
  gatherAmountMultiplier,
  gearCapacity,
  haulLoadFor,
  healingMultiplier,
  huntHideBonus,
  huntMeatBonus,
  itemsForBuilding,
  mineralCapacity,
  totalGearCount,
  workSpeedMultiplier,
} from '../data/equipment';
import {
  canCollectHides,
  DEER_HIDES,
  SKINNING_SECONDS,
} from '../data/hides';
import { employerOf } from '../data/workplaces';
import {
  depositsNearWorkplace,
  isMineBuilding,
  MINE_RESOURCE,
  mineStockCapacity,
} from '../data/deposits';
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
import { playSfx } from '../utils/audioManager';
import { PACE, WORK_PACE } from '../data/pace';
import { getDifficultyConfig } from '../data/difficulty';
import { isNight, isSleepTime } from '../data/restPose';
import {
  FETCH_SECONDS,
  HOUSE_FETCH_SECONDS,
  HOUSE_FIREWOOD_CAPACITY,
  HOUSE_FUEL_TRIP,
  SPLIT_SECONDS,
  STICKS_PER_TRIP,
  STICK_SECONDS,
  WARMUP_BURN,
  WOOD_PER_SPLIT,
  finishedHuts,
  firewoodCapacity,
  houseMinFuelNeeded,
  nightBurn,
  splitYield,
} from '../data/firewood';
import {
  FORAGE_NODE_TYPES,
  foragerSeconds,
  foragerYield,
  isForageableInSeason,
} from '../data/foraging';
import {
  agiMoveMultiplier,
  COMBAT_HIT_XP,
  COMBAT_KILL_XP,
  craftBuildSpeedMultiplier,
  gatherSpeedMultiplier,
  grantVillagerXp,
  PATROL_STOP_XP,
  rollCritMultiplier,
  strDamageBonus,
  traitColdMultiplier,
  traitDamageMultiplier,
  traitYieldMultiplier,
  veteranCombatMultiplier,
  xpForBuildSeconds,
  xpForWorkSeconds,
} from '../data/villagerStats';
import { isIndoors, bedOf, restHealMultiplier, sleepsAtWorkplace } from '../data/housing';
import { computeVillageMorale } from '../data/morale';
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
import { spawnFloatingPop } from './gameFeel';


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
  /** Detects villagers stuck without meaningful displacement for 2+ seconds so they smoothly re-plan. */
  private stuckTrack = new Map<string, { x: number; z: number; timer: number }>();

  public update(delta: number): void {
    const state = useGameStore.getState();
    if (state.gameSpeed === 0 || state.gameStatus === 'gameover') return;

    const dt = Math.min(delta, 0.1) * state.gameSpeed;
    const villagers = [...state.villagers];
    const deadIds: string[] = [];

    for (let i = 0; i < villagers.length; i++) {
      const v = villagers[i];
      // Villagers away on river expeditions are safely off-map until they return
      if (v.onExpeditionId) continue;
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
        this.stuckTrack.delete(id);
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
    const state = useGameStore.getState();
    const diffCfg = getDifficultyConfig(state.difficulty);
    v.hunger = Math.max(0, v.hunger - (2.4 / PACE) * diffCfg.upkeepMultiplier * dt);

    const { fireLit, timeOfDay, activeNightEvent, bonfireOverdriveUntilDay } = state;
    const nowDay = (state.year - 1) * 25 + state.day + timeOfDay;
    const overdriveActive = bonfireOverdriveUntilDay > nowDay;
    const blizzardActive = activeNightEvent === 'blizzard';
    // Sleeping round a fire that has gone out, or indoors in a warm/cold House
    const inside = isIndoors(v);
    const bed = inside ? bedOf(v, state.buildings) : undefined;
    const inWarmHouse =
      inside &&
      bed?.type === 'house' &&
      (overdriveActive || Boolean(bed.heatedTonight) || (bed.firewoodStock ?? 0) > 0);
    const inColdHouse =
      inside &&
      bed?.type === 'house' &&
      !overdriveActive &&
      !bed.heatedTonight &&
      (bed.firewoodStock ?? 0) <= 0;
    const coldCamp = !fireLit && isNight(timeOfDay) && v.state === 'GATHERING' && !inside;

    const cold = coldMultiplier(v) * traitColdMultiplier(v) * diffCfg.coldMultiplier;
    const blizzardMult = blizzardActive ? 2.0 : 1.0;

    if (overdriveActive || inWarmHouse) {
      // Bonfire Overdrive or a heated House hearth radiates steady warmth
      v.warmth = Math.min(100, v.warmth + (5.0 / PACE) * dt);
    } else if (inColdHouse) {
      // Unheated House with 0 firewood: chills residents at night and risks frostbite in winter
      if (season === 'winter' || blizzardActive) {
        v.warmth = Math.max(0, v.warmth - (2.0 / PACE) * cold * blizzardMult * dt);
      } else if (season === 'autumn') {
        v.warmth = Math.max(22, v.warmth - (1.4 / PACE) * cold * dt);
      } else if (isNight(timeOfDay)) {
        v.warmth = Math.max(35, v.warmth - (1.0 / PACE) * cold * dt);
      } else {
        v.warmth = Math.min(100, v.warmth + (3.0 / PACE) * dt);
      }
    } else if (season === 'winter' || blizzardActive) {
      v.warmth = Math.max(0, v.warmth - (2.2 / PACE) * cold * blizzardMult * dt);
    } else if (coldCamp) {
      v.warmth = Math.max(30, v.warmth - (3 / PACE) * cold * dt);
    } else if (season === 'autumn') {
      v.warmth = Math.max(40, v.warmth - (0.4 / PACE) * cold * dt);
    } else {
      v.warmth = Math.min(100, v.warmth + (4.0 / PACE) * dt);
    }

    // Illness system: Poison drains HP over time; Frostbite strikes freezing uncloaked villagers outdoors or in cold houses
    if (v.illness === 'poison') {
      v.hp = Math.max(0, v.hp - (1.25 / PACE) * dt);
    } else if (v.illness === 'frostbite') {
      if ((inside && !inColdHouse) || overdriveActive) {
        v.illnessTimer = (v.illnessTimer ?? 0) + dt;
        if (v.illnessTimer >= 12) {
          v.illness = undefined;
          v.illnessTimer = 0;
          state.sayVillager(v.id, '🌡️ ອົບອຸ່ນແລ້ວ! ໄຂ້ໜາວຫາຍດີ!');
        }
      }
    } else if (
      (season === 'winter' || blizzardActive) &&
      (!inside || inColdHouse) &&
      !overdriveActive &&
      v.warmth < 22 &&
      !v.equippedBody
    ) {
      v.illnessTimer = (v.illnessTimer ?? 0) + dt;
      if (v.illnessTimer >= 10) {
        v.illness = 'frostbite';
        v.illnessTimer = 0;
        state.sayVillager(v.id, '🥶 ໜາວສັ່ນ! ເປັນໄຂ້ໜາວແລ້ວ!');
        useUIStore.getState().showNotification(`🥶 ${v.name} ເປັນໄຂ້ໜາວ! ຕ້ອງພັກໃນເຮືອນອຸ່ນ ຫຼື ໄປໂຮງຢາ`);
      }
    } else if (v.illnessTimer) {
      v.illnessTimer = Math.max(0, v.illnessTimer - dt * 0.5);
    }

    if (v.hunger <= 0 || v.warmth <= 0) {
      const dmgRate = (v.hunger <= 0 ? 3.5 : 0) + (v.warmth <= 0 ? 4.0 : 0);
      v.hp = Math.max(0, v.hp - (dmgRate / PACE) * dt);
    } else if (!coldCamp && !inColdHouse && !v.illness && v.hunger > 60 && v.warmth > 60 && v.hp < v.maxHp) {
      const restBonus = restHealMultiplier(v, state.buildings, fireLit, overdriveActive);
      const healing = healingMultiplier(v) * restBonus;
      v.hp = Math.min(v.maxHp, v.hp + (2.5 / PACE) * healing * dt);
    }

    if (v.hp <= 0) {
      return false;
    }

    // Military units prioritize active enemies before minor hunger (unless retreating at <25% HP)
    const hasEnemies = state.enemies.length > 0;
    const isMilitary = isFighter(v.job);
    const shouldRetreat = !state.holdGround && v.hp < v.maxHp * 0.25 && !v.garrisonedBuildingId;
    if (isMilitary && hasEnemies && !shouldRetreat && v.state !== 'COMBAT') {
      v.state = 'COMBAT';
      v.path = [];
      return true;
    }

    if (v.state !== 'SEEKING_FOOD' && v.state !== 'SEEKING_WARMTH' && v.state !== 'COMBAT') {
      if (
        (v.warmth < 28 && (season === 'winter' || blizzardActive)) ||
        (inColdHouse && v.warmth < 32 && fireLit)
      ) {
        this.sendToWarmShelter(v);
      } else if (
        (v.illness || v.hp < v.maxHp * 0.6) &&
        v.targetType !== 'heal' &&
        (!hasEnemies || !isMilitary || shouldRetreat)
      ) {
        if (!this.sendToApothecary(v)) {
          this.checkForMeal(v);
        }
      } else {
        this.checkForMeal(v);
      }
    }

    return true;
  }

  private updateSingleVillager(v: VillagerEntity, dt: number, index: number): void {
    const state = useGameStore.getState();
    // Maintain tower garrison invariant: climb down if eating, sleeping, healing, or unassigned
    if (v.garrisonedBuildingId) {
      const stillManned =
        v.job === 'archer' &&
        v.workplaceId === v.garrisonedBuildingId &&
        (v.state === 'IDLE' || v.state === 'COMBAT') &&
        state.buildings.some(
          (b) => b.id === v.garrisonedBuildingId && b.type === 'watchtower' && b.isConstructed
        );
      if (!stillManned) {
        v.garrisonedBuildingId = undefined;
      }
    }
    const jobCfg = JOBS_CONFIG[v.job];
    const winterMultiplier = state.season === 'winter' ? 0.85 : 1.0;
    const monsoonMultiplier = state.activeNightEvent === 'monsoon' ? 0.85 : 1.0;
    const illnessMultiplier = v.illness ? 0.72 : 1.0;
    const effectiveSpeed =
      jobCfg.moveSpeed *
      winterMultiplier *
      monsoonMultiplier *
      illnessMultiplier *
      agiMoveMultiplier(v) *
      cartMoveMultiplier(v) *
      gridManager.getRoadSpeedMultiplier(v.x, v.z);

    // Alarm Bell: call non-combatant civilians immediately indoors for safety
    if (state.alarmActive && !isFighter(v.job)) {
      if (v.state !== 'GATHERING') {
        this.sendToBed(v, index);
        v.statusText = '🔔 ລະຄັງດັງ! ກຳລັງຫຼົບໄພໃນເຮືອນ!';
        return;
      }
    }

    // Self-defense check for non-military villagers if an enemy gets very close (< 3.5 units, or < 1.8 when fleeing alarm)
    const defenseRadius = state.alarmActive && !isFighter(v.job) ? 1.8 : 3.5;
    if (v.state !== 'COMBAT' && state.enemies.length > 0 && (!state.alarmActive || isFighter(v.job) || !isIndoors(v))) {
      const nearbyEnemy = this.findNearestEnemy(v, this.visibleEnemies(v, state.enemies), defenseRadius);
      if (nearbyEnemy) {
        v.state = 'COMBAT';
        v.targetEntityId = nearbyEnemy.id;
        v.targetType = 'enemy';
      }
    }

    const slot = this.homelessSlot(v, index);
    const sleepTime = this.isResting(v);
    const doingHomeFuel =
      v.targetType === 'fetch_home_fuel' || v.targetType === 'deposit_home_fuel';
    const canBeCalled =
      !doingHomeFuel &&
      (v.state === 'IDLE' || v.state === 'MOVE_TO_TARGET' || v.state === 'WORK');
    // Bed time: home if they have one, else the fire. Fighters keep the opposite hours.
    if (sleepTime && canBeCalled && v.carryingAmount === 0) {
      if (this.sendToBed(v, index)) {
        if (v.targetType !== 'fetch_home_fuel') {
          state.sayVillager(v.id, 'ຮອດເວລານອນແລ້ວ');
        }
        return;
      }
    }

    switch (v.state) {
      case 'GATHERING': {
        const bed = bedOf(v, state.buildings);
        const inside =
          v.targetEntityId === v.homeId ||
          (sleepsAtWorkplace(v.job) && v.targetEntityId === v.workplaceId);
        const atHome = !!v.targetEntityId && inside;
        if (atHome && bed?.id !== v.targetEntityId) {
          this.resetToIdle(v, 'ບ່ອນນອນບໍ່ມີແລ້ວ');
          break;
        }
        if (!this.moveAlongPath(v, effectiveSpeed, dt)) break;
        if (atHome) {
          const nowDay = (state.year - 1) * 25 + state.day + state.timeOfDay;
          const houseCold =
            bed?.type === 'house' &&
            state.bonfireOverdriveUntilDay <= nowDay &&
            !bed.heatedTonight &&
            (bed.firewoodStock ?? 0) <= 0;
          v.statusText =
            bed && bed.type !== 'house'
              ? `😴 ນອນຫຼັບຢູ່${BUILDINGS_CONFIG[bed.type].nameLao}`
              : houseCold
              ? '🥶 ນອນໃນເຮືອນເຢັນ (ບໍ່ມີຟືນ!)'
              : '😴 ນອນຫຼັບອຸ່ນຢູ່ເຮືອນ';
        } else {
          this.faceCenter(v);
          v.statusText = sleepTime ? '😴 ນອນຫຼັບຢູ່ກອງໄຟ' : '🔥 ນັ່ງອ້ອມກອງໄຟ';
        }
        if (sleepTime || (state.alarmActive && !isFighter(v.job))) {
          if (state.alarmActive && !isFighter(v.job)) {
            v.statusText = '🔔 ຫຼົບໄພຢູ່ໃນເຮືອນ (ລໍລະຄັງປິດ)';
          }
          break;
        }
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
            // Warm Meal Bonus: eating a hot meal by a lit campfire restores warmth & a little HP
            if (eaten > 0 && useGameStore.getState().fireLit) {
              v.warmth = Math.min(100, v.warmth + 18);
              v.hp = Math.min(v.maxHp, v.hp + 5);
            }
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
          const mine =
            v.job === 'miner'
              ? state.buildings.find(
                  (b) => b.id === v.workplaceId && b.isConstructed && isMineBuilding(b.type)
                )
              : undefined;
          if (mine && (mine.oreStock ?? 0) < mineStockCapacity(mine)) {
            this.sendToMineStockpile(v, mine);
          } else {
            this.sendToTownHall(v);
          }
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
        const isCraftOrBuild =
          v.job === 'builder' ||
          v.job === 'tailor' ||
          v.job === 'toolsmith' ||
          v.constructing;
        const statSpeed = isCraftOrBuild
          ? craftBuildSpeedMultiplier(v)
          : gatherSpeedMultiplier(v);
        const nowDay = (state.year - 1) * 25 + state.day + state.timeOfDay;
        const moraleMult = computeVillageMorale({
          buildings: state.buildings,
          villagers: state.villagers,
          resources: state.resources,
          fireLit: state.fireLit,
          season: state.season,
          feastActive: state.feastBuffUntilDay > nowDay,
        }).workMultiplier;

        const before = v.workTimer;
        v.workTimer +=
          dt * summerBoost * moraleMult * illnessMultiplier * workSpeedMultiplier(v) * statSpeed;
        if (this.buildProgress(v, before)) break;
        if (v.workTimer >= v.workDuration) {
          v.workTimer = 0;
          const isPatrol = v.targetEntityId === 'patrol' || v.targetEntityId === 'rally';
          const patrolXp =
            isPatrol && isFighter(v.job) && state.getHighestBarracksLevel() >= 2
              ? PATROL_STOP_XP * 2
              : PATROL_STOP_XP;
          this.rewardXp(v, isPatrol ? patrolXp : xpForWorkSeconds(v.workDuration));
          this.completeWorkCycle(v);
        }
        break;
      }

      case 'RETURN_TO_STORAGE': {
        const arrived = this.moveAlongPath(v, effectiveSpeed, dt);
        if (arrived) {
          if (v.targetType === 'deposit_home_fuel' && v.targetEntityId) {
            const added = useGameStore
              .getState()
              .depositHouseFirewood(v.targetEntityId, v.carryingAmount);
            if (added < v.carryingAmount && v.carryingResource) {
              useGameStore
                .getState()
                .depositResource(v.carryingResource, v.carryingAmount - added);
            }
            v.carryingResource = undefined;
            v.carryingAmount = 0;
            v.haulSiteId = undefined;
            if (this.isResting(v)) {
              state.sayVillager(v.id, '🔥 ໃສ່ຟືນໃນເຮືອນແລ້ວ, ນອນອຸ່ນ!');
              this.sendToBed(v, index, true);
            } else {
              this.resetToIdle(v, '🪵 ເກັບຟືນເຂົ້າເຮືອນແລ້ວ');
            }
            break;
          }
          if (v.targetType === 'deposit_mine' && v.targetEntityId) {
            const added = useGameStore.getState().depositMineStock(v.targetEntityId, v.carryingAmount);
            if (added < v.carryingAmount && v.carryingResource) {
              useGameStore.getState().depositResource(v.carryingResource, v.carryingAmount - added);
            }
            v.carryingResource = undefined;
            v.carryingAmount = 0;
            this.resetToIdle(v, '⛏️ ກອງແຮ່ໄວ້ທີ່ເໝືອງແລ້ວ');
            break;
          }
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

  private sendToBed(v: VillagerEntity, index: number, skipFuelFetch = false): boolean {
    const state = useGameStore.getState();
    const home = bedOf(v, state.buildings);
    const path = home
      ? gridManager.findPathWorld(v.x, v.z, home.gridX, home.gridZ, home.size[0], home.size[1])
      : null;
    // No house, or no way to it: sleep by the fire
    if (!home || !path) return this.sendToCampfire(v, index);

    // Before sleeping in a House (ເຮືອນພັກ), fetch firewood if the house hearth is running low!
    if (!skipFuelFetch && !state.alarmActive && home.type === 'house') {
      const nowDay = (state.year - 1) * 25 + state.day + state.timeOfDay;
      const overdrive = state.bonfireOverdriveUntilDay > nowDay;
      const need = houseMinFuelNeeded(state.season, state.activeNightEvent === 'blizzard');
      const stock = home.firewoodStock ?? 0;

      if (!overdrive && !home.heatedTonight && stock < need) {
        const alreadyFetching = state.villagers.some(
          (o) =>
            o.id !== v.id &&
            (o.targetType === 'fetch_home_fuel' || o.targetType === 'deposit_home_fuel') &&
            (o.haulSiteId === home.id || o.targetEntityId === home.id)
        );
        if (!alreadyFetching && state.resources.firewood > 0) {
          if (this.sendToFetchHouseFuel(v, home)) {
            return true;
          }
        } else if (stock <= 0 && !alreadyFetching && state.resources.firewood <= 0) {
          state.sayVillager(v.id, '🥶 ເຮືອນບໍ່ມີຟືນ!');
        }
      }
    }

    v.path = path;
    this.dropHaul(v);
    v.state = 'GATHERING';
    v.targetEntityId = home.id;
    v.targetType = 'building';
    v.workTimer = 0;
    v.statusText =
      home.type === 'house'
        ? (home.firewoodStock ?? 0) <= 0 && !home.heatedTonight
          ? '🥶 ກັບເຮືອນ (ເຮືອນບໍ່ມີຟືນ!)'
          : '🏠 ກຳລັງກັບເຮືອນ'
        : `🏠 ກຳລັງໄປນອນຢູ່${BUILDINGS_CONFIG[home.type].nameLao}`;
    return true;
  }

  /** Sends a resident to grab firewood from the nearest Woodcutter / Warehouse / Campfire for their House. */
  private sendToFetchHouseFuel(v: VillagerEntity, home: BuildingEntity): boolean {
    const state = useGameStore.getState();
    const sources = [
      ...finishedHuts(state.buildings),
      ...state.buildings.filter(
        (b) => b.isConstructed && (b.type === 'gear_store' || isVillageCenter(b))
      ),
    ];
    const source = this.findNearestBuilding(v, sources);
    if (!source) return false;
    const path = gridManager.findPathWorld(
      v.x,
      v.z,
      source.gridX,
      source.gridZ,
      source.size[0],
      source.size[1]
    );
    if (!path) return false;

    this.dropHaul(v);
    v.path = path;
    v.state = 'MOVE_TO_TARGET';
    v.targetEntityId = source.id;
    v.targetType = 'fetch_home_fuel';
    v.haulSiteId = home.id;
    v.workTimer = 0;
    v.statusText = '🪵 ກຳລັງໄປເອົາຟືນເຂົ້າເຮືອນກ່ອນນອນ';
    state.sayVillager(v.id, '🪵 ໄປເອົາຟືນເຂົ້າເຮືອນກ່ອນນອນ');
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

  /** Returns this archer's constructed Watchtower if they are assigned to one. */
  private assignedWatchtower(
    v: VillagerEntity,
    buildings: BuildingEntity[]
  ): BuildingEntity | undefined {
    if (v.job !== 'archer' || !v.workplaceId) return undefined;
    return buildings.find(
      (b) => b.id === v.workplaceId && b.type === 'watchtower' && b.isConstructed
    );
  }

  /** Computes the archer's standing position on top of their Watchtower platform (side-by-side for 2 slots). */
  private towerPlatformPos(
    v: VillagerEntity,
    tower: BuildingEntity,
    villagers: VillagerEntity[]
  ): [number, number] {
    const [tx, tz] = gridManager.gridToWorldCenter(
      tower.gridX,
      tower.gridZ,
      tower.size[0],
      tower.size[1]
    );
    const crew = villagers
      .filter((o) => o.workplaceId === tower.id && o.job === 'archer')
      .map((o) => o.id)
      .sort();
    if (crew.length <= 1) return [tx, tz];
    const slotIdx = crew.indexOf(v.id);
    const offset = slotIdx === 0 ? -0.22 : 0.22;
    return [tx + offset, tz];
  }

  /**
   * Watchtower Archer Combat: rush onto the tower platform if not yet stationed,
   * then fire arrows from elevated cover using the archer's own stats/bow + tower bonus.
   */
  private handleWatchtowerCombat(
    v: VillagerEntity,
    tower: BuildingEntity,
    speed: number,
    dt: number
  ): void {
    const state = useGameStore.getState();
    if (state.enemies.length === 0) {
      this.resetToIdle(v, 'ສັດຕູຖືກຂັບໄລ່ໝົດແລ້ວ');
      return;
    }

    const [px, pz] = this.towerPlatformPos(v, tower, state.villagers);
    const distToTower = Math.hypot(px - v.x, pz - v.z);

    if (v.garrisonedBuildingId !== tower.id) {
      if (distToTower <= 1.35) {
        v.garrisonedBuildingId = tower.id;
        v.x = px;
        v.z = pz;
        v.path = [];
      } else {
        v.statusText = '🏃 ກຳລັງແລ່ນຂຶ້ນຫໍຄອຍຍິງທະນູ';
        const wallBetween = gridManager.findWallOnLine(v.x, v.z, px, pz) !== null;
        const goal: [number, number] | null = wallBetween
          ? gridManager.findStepWorld(v.x, v.z, px, pz, 'villager')
          : [px, pz];
        if (!goal) return;
        const gx = goal[0] - v.x;
        const gz = goal[1] - v.z;
        const gd = Math.hypot(gx, gz);
        if (gd > 0.01) {
          const move = Math.min(speed * dt, gd);
          v.x += (gx / gd) * move;
          v.z += (gz / gd) * move;
          v.rotationY = Math.atan2(gx, gz);
        }
        return;
      }
    }

    // Stationed on top of the tower: stay anchored & shoot enemies within tower range
    v.x = px;
    v.z = pz;
    const lvlCfg = BUILDINGS_CONFIG.watchtower.levels.find((l) => l.level === tower.level);
    const towerRange = lvlCfg?.attackRange ?? 9;
    const towerBonusDmg = lvlCfg?.attackDamage ?? 4;

    const enemy = this.findNearestEnemy(v, state.enemies, towerRange);
    if (!enemy) {
      v.statusText = '🏹 ລໍຖ້າສັດຕູເຂົ້າໄລຍະຫໍຄອຍ';
      return;
    }

    const jobCfg = JOBS_CONFIG[v.job];
    const nowDay = (state.year - 1) * 25 + state.day + state.timeOfDay;
    const overdriveBonus = state.bonfireOverdriveUntilDay > nowDay ? 1.2 : 1.0;
    const barracksBonus = state.getHighestBarracksLevel() >= 2 ? 1.25 : 1.0;
    const critMult = rollCritMultiplier(v);
    const isCrit = critMult > 1;
    const archerDamage = Math.round(
      ((jobCfg.attackDamage ?? 16) + strDamageBonus(v)) *
        barracksBonus *
        overdriveBonus *
        veteranCombatMultiplier(v) *
        attackDamageMultiplier(v) *
        traitDamageMultiplier(v) *
        critMult
    );
    const totalDamage = archerDamage + towerBonusDmg;

    v.rotationY = Math.atan2(enemy.x - v.x, enemy.z - v.z);
    v.statusText = `🏹 ຍິງຈາກຫໍຄອຍໃສ່ ${enemy.nameLao}`;

    if (v.attackCooldown <= 0) {
      v.attackCooldown = 1.35;
      combatSystem.spawnProjectile(v.x, 3.2, v.z, enemy.x, 0.5, enemy.z, '#fbbf24');
      const hpBefore = enemy.hp;
      combatSystem.damageEnemy(enemy.id, totalDamage, v.id, isCrit);
      this.rewardXp(v, hpBefore <= totalDamage ? COMBAT_KILL_XP : COMBAT_HIT_XP);
    }
  }

  /**
   * Phase 4.1 & 4.4: Soldier / Archer / Villager Combat Behavior
   */
  private handleCombatState(v: VillagerEntity, speed: number, dt: number): void {
    const state = useGameStore.getState();
    const tower = this.assignedWatchtower(v, state.buildings);
    if (tower) {
      this.handleWatchtowerCombat(v, tower, speed, dt);
      return;
    }

    // Tactical Auto-Retreat when below 25% HP (unless Hold Ground is toggled on)
    if (!state.holdGround && v.hp < v.maxHp * 0.25 && !v.garrisonedBuildingId) {
      state.sayVillager(v.id, '🛡️ ບາດເຈັບໜັກ! ຖອຍໄປປິ່ນປົວ!');
      if (!this.sendToApothecary(v)) {
        const idx = state.villagers.findIndex((o) => o.id === v.id);
        if (!this.sendToBed(v, Math.max(0, idx))) {
          this.resetToIdle(v, '🩹 ຖອຍອອກຈາກການສູ້ຮົບ');
        }
      }
      return;
    }

    const isMilitary = isFighter(v.job);
    const maxChaseRadius = isMilitary ? 35 : 5;
    const candidates = isMilitary ? state.enemies : this.visibleEnemies(v, state.enemies);
    const enemy = this.findNearestEnemy(v, candidates, maxChaseRadius);

    if (!enemy) {
      this.resetToIdle(v, 'ສັດຕູຖືກຂັບໄລ່ໝົດແລ້ວ');
      return;
    }

    const jobCfg = JOBS_CONFIG[v.job];
    const nowDay = (state.year - 1) * 25 + state.day + state.timeOfDay;
    const overdriveBonus = state.bonfireOverdriveUntilDay > nowDay ? 1.2 : 1.0;
    // Barracks Lv.2 grants +25% attack damage bonus to military units
    const barracksBonus =
      isMilitary && v.job !== 'guard' && state.getHighestBarracksLevel() >= 2 ? 1.25 : 1.0;
    const attackRange = jobCfg.attackRange ?? 1.5;
    const critMult = rollCritMultiplier(v);
    const isCrit = critMult > 1;
    const attackDamage = Math.round(
      ((jobCfg.attackDamage ?? 8) + strDamageBonus(v)) *
        barracksBonus *
        overdriveBonus *
        veteranCombatMultiplier(v) *
        attackDamageMultiplier(v) *
        traitDamageMultiplier(v) *
        critMult
    );

    const dx = enemy.x - v.x;
    const dz = enemy.z - v.z;
    const dist = Math.hypot(dx, dz);
    v.rotationY = Math.atan2(dx, dz);

    const wallBetween = gridManager.findWallOnLine(v.x, v.z, enemy.x, enemy.z) !== null;
    // Arrows fly over walls; melee fighters have to get around them
    if (dist <= attackRange && (v.job === 'archer' || !wallBetween)) {
      v.statusText = `⚔️ ກຳລັງຕໍ່ສູ້ກັບ ${enemy.nameLao}`;
      if (v.attackCooldown <= 0) {
        v.attackCooldown = 1.35;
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
        const hpBefore = enemy.hp;
        combatSystem.damageEnemy(enemy.id, attackDamage, v.id, isCrit);
        this.rewardXp(v, hpBefore <= attackDamage ? COMBAT_KILL_XP : COMBAT_HIT_XP);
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

  /** Burns firewood for one warm-up; heated houses reuse their hearth, upgraded houses need less. */
  private burnFirewood(v: VillagerEntity): boolean {
    const { buildings, resources, consumeResource } = useGameStore.getState();
    const shelter = buildings.find((b) => b.id === v.targetEntityId);
    // Already warming up inside a House whose hearth is burning tonight
    if (shelter?.type === 'house' && shelter.heatedTonight) {
      return true;
    }
    if (resources.firewood <= 0) return false;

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
    // Finish delivering carried resources (e.g. fish/ore/wood) to storage before sitting down for a routine meal
    if (v.state === 'RETURN_TO_STORAGE' && v.carryingAmount > 0 && v.hunger >= STARVING_HUNGER) {
      return;
    }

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
    if (v.hunger < 45) {
      state.sayVillager(v.id, 'ຫິວເຂົ້າແລ້ວ!');
    }
  }

  private sendToApothecary(v: VillagerEntity): boolean {
    const state = useGameStore.getState();
    const staffedApos = state.buildings.filter(
      (b) =>
        b.type === 'apothecary' &&
        b.isConstructed &&
        state.villagers.some((h) => h.job === 'healer' && h.workplaceId === b.id)
    );
    const apo = this.findNearestBuilding(v, staffedApos);
    if (!apo) return false;
    const path = gridManager.findPathWorld(v.x, v.z, apo.gridX, apo.gridZ, apo.size[0], apo.size[1]);
    if (!path) return false;
    v.path = path;
    this.dropHaul(v);
    v.state = 'MOVE_TO_TARGET';
    v.targetEntityId = apo.id;
    v.targetType = 'heal';
    v.workTimer = 0;
    v.statusText = '🩹 ບາດເຈັບ! ກຳລັງຍ່າງໄປໂຮງຢາ';
    return true;
  }

  private sendToWarmShelter(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const ownBed = bedOf(v, state.buildings);
    const ownHouseCold =
      ownBed?.type === 'house' && !ownBed.heatedTonight && (ownBed.firewoodStock ?? 0) <= 0;
    // Use own bed unless it is an unheated empty house — in that case head to the lit Campfire!
    const house =
      (!ownHouseCold ? ownBed : undefined) ??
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
    v.statusText = ownHouseCold
      ? '🥶 ເຮືອນບໍ່ມີຟືນ! ອອກມາຜີງກອງໄຟ...'
      : '❄️ ໜາວຫຼາຍ! ກຳລັງກັບເຮືອນໄປຜີງໄຟ...';
    state.sayVillager(v.id, ownHouseCold ? '🥶 ເຮືອນບໍ່ມີຟືນ!' : 'ໜາວຫຼາຍ!');
  }

  private moveAlongPath(v: VillagerEntity, speed: number, dt: number): boolean {
    if (!v.path || v.path.length === 0) {
      this.stuckTrack.delete(v.id);
      return true;
    }

    const [targetX, targetZ] = v.path[0];
    if (!gridManager.isWalkableWorld(targetX, targetZ)) {
      this.stuckTrack.delete(v.id);
      this.resetToIdle(v, 'ທາງຖືກກັ້ນ, ກຳລັງຊອກທາງໃໝ່...');
      return false;
    }
    const dx = targetX - v.x;
    const dz = targetZ - v.z;
    const dist = Math.hypot(dx, dz);

    let arrived = false;
    if (dist <= speed * dt) {
      v.x = targetX;
      v.z = targetZ;
      v.path.shift();
      arrived = v.path.length === 0;
    } else {
      v.x += (dx / dist) * speed * dt;
      v.z += (dz / dist) * speed * dt;
      v.rotationY = Math.atan2(dx, dz);
    }

    if (arrived) {
      this.stuckTrack.delete(v.id);
      return true;
    }

    // 2-second Stuck Guard: if a villager moves < 0.35 units over 2s, reset cleanly to re-plan
    const track = this.stuckTrack.get(v.id);
    if (!track) {
      this.stuckTrack.set(v.id, { x: v.x, z: v.z, timer: 0 });
    } else if (Math.hypot(v.x - track.x, v.z - track.z) >= 0.35) {
      track.x = v.x;
      track.z = v.z;
      track.timer = 0;
    } else {
      track.timer += dt;
      if (track.timer >= 2.0) {
        this.stuckTrack.delete(v.id);
        this.resetToIdle(v, 'ຊອກເສັ້ນທາງໃໝ່...');
        return false;
      }
    }

    return false;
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

      // Watchtower archers climb onto their assigned Watchtower and keep watch from above
      const tower = this.assignedWatchtower(v, state.buildings);
      if (tower) {
        const [px, pz] = this.towerPlatformPos(v, tower, state.villagers);
        const distToTower = Math.hypot(px - v.x, pz - v.z);
        if (distToTower <= 1.35) {
          v.garrisonedBuildingId = tower.id;
          v.x = px;
          v.z = pz;
          v.path = [];
          v.statusText = '🏹 ເຝົ້າຍາມເທິງຫໍຄອຍ';
          return;
        }
        v.garrisonedBuildingId = undefined;
        const path = gridManager.findPathWorld(v.x, v.z, tower.gridX, tower.gridZ, tower.size[0], tower.size[1]);
        if (path) {
          v.path = path;
          v.targetEntityId = tower.id;
          v.targetType = 'storage';
          v.state = 'MOVE_TO_TARGET';
          v.statusText = '🏹 ກຳລັງຍ່າງໄປປະຈຳຫໍຄອຍ';
          return;
        }
        v.statusText = '🧱 ໄປຫໍຄອຍບໍ່ໄດ້ (ທາງຖືກກັ້ນ)';
        return;
      }

      // Dual Rally Points (Squad A & Squad B): split barracks troops evenly when both are set
      let targetRally: [number, number] | null = null;
      let squadLabel = 'A';
      if (state.rallyPoint && state.rallyPointB) {
        const troops = state.villagers
          .filter(
            (o) =>
              (o.job === 'soldier' || o.job === 'archer') &&
              !o.onExpeditionId &&
              !this.assignedWatchtower(o, state.buildings)
          )
          .map((o) => o.id)
          .sort();
        const myIdx = troops.indexOf(v.id);
        if (myIdx % 2 === 1) {
          targetRally = state.rallyPointB;
          squadLabel = 'B';
        } else {
          targetRally = state.rallyPoint;
          squadLabel = 'A';
        }
      } else if (state.rallyPoint) {
        targetRally = state.rallyPoint;
        squadLabel = 'A';
      } else if (state.rallyPointB) {
        targetRally = state.rallyPointB;
        squadLabel = 'B';
      }

      if (targetRally) {
        const [rx, rz] = targetRally;
        const distToRally = Math.hypot(rx - v.x, rz - v.z);
        if (distToRally > 2.2) {
          const [gx, gz] = gridManager.worldToGrid(rx, rz);
          const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
          if (!path) {
            v.statusText = `🧱 ໄປຈຸດລວມພົນ ${squadLabel} ບໍ່ໄດ້ (ທາງຖືກກັ້ນ)`;
            return;
          }
          v.path = path;
          v.targetEntityId = 'rally';
          v.targetType = 'storage';
          v.state = 'MOVE_TO_TARGET';
          v.statusText = `🚩 ກຳລັງເຄື່ອນພົນໄປຈຸດ ${squadLabel}`;
          return;
        } else {
          v.statusText = `🛡️ ເຝົ້າຍາມຢູ່ຈຸດລວມພົນ ${squadLabel}`;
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

    // 1. Builder: Prioritize unconstructed buildings, then damaged buildings, then craft workshop wood gear
    if (v.job === 'builder') {
      if (this.workOnSites(v)) return;

      // Auto-repair: prioritize most-damaged reachable building (lowest HP ratio first)
      const damagedList = state.buildings.filter((b) => !isBuildSite(b) && b.hp < b.maxHp);
      const reach = damagedList.length > 0 ? gridManager.getReachable(v.x, v.z) : null;
      const damaged =
        reach && damagedList.length > 0
          ? damagedList
              .filter((b) => gridManager.canReach(reach, b.gridX, b.gridZ, b.size[0], b.size[1]))
              .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))[0] ?? null
          : null;
      if (damaged) {
        this.navigateToBuilding(
          v,
          damaged,
          `🔧 ກຳລັງຍ່າງໄປສ້ອມແປງ ${BUILDINGS_CONFIG[damaged.type].nameLao}`
        );
        return;
      }

      const shop = state.buildings.find(
        (b) => b.id === v.workplaceId && b.type === 'workshop' && b.isConstructed
      );
      if (shop && this.craftWork(v, shop)) return;
    }

    // The building this villager was hired at, if it is still standing
    const workplace = state.buildings.find((b) => b.id === v.workplaceId && b.isConstructed);
    const ownOrAny = (type: BuildingEntity['type']) =>
      workplace?.type === type
        ? [workplace]
        : state.buildings.filter((b) => b.type === type && b.isConstructed);

    if (v.job === 'tailor' || v.job === 'toolsmith') {
      if (workplace) this.craftWork(v, workplace);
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
        const tree = this.findNearestNature(v, state.natureNodes, ['tree'], workplace);
        if (tree) {
          this.navigateToNature(v, tree, '❄️ ລະດູໜາວປູກພືດບໍ່ໄດ້ (ຊ່ວຍຫາຟືນ)');
          if ((v.state as string) === 'MOVE_TO_TARGET') {
            v.targetType = 'sticks';
          }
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

    // 3b. Fisher (ຄົນຫາປາ): fishes year-round at the riverside Fishing Hut
    if (v.job === 'fisher') {
      const hut = this.findNearestBuilding(v, ownOrAny('fishing_hut'));
      if (hut) {
        this.navigateToBuilding(
          v,
          hut,
          state.season === 'winter'
            ? '🎣 ກຳລັງໄປຕຶກປາລະດູໜາວ'
            : '🎣 ກຳລັງໄປຕຶກປາຢູ່ໂຮງຫາປາ'
        );
        return;
      }
      v.statusText = 'ລໍຖ້າໂຮງຫາປາແຄມແມ່ນ້ຳ';
      return;
    }

    // 4. Miner (ຄົນຂຸດແຮ່): digs at the nearby deposit and piles ore at the mine for collectors
    if (v.job === 'miner') {
      const mCap = mineralCapacity(state.buildings);
      if (mCap <= 0) {
        v.statusText = 'ຕ້ອງມີສາງເກັບເຄື່ອງກ່ອນຈຶ່ງເກັບຫີນ/ແຮ່ໄດ້';
        return;
      }

      if (workplace && isMineBuilding(workplace.type)) {
        const stockCap = mineStockCapacity(workplace);
        if ((workplace.oreStock ?? 0) >= stockCap) {
          v.statusText = `📦 ກອງແຮ່ທີ່${BUILDINGS_CONFIG[workplace.type].nameLao}ເຕັມ (${stockCap}) — ລໍຄົນເກັບ!`;
          return;
        }
        const depositType =
          workplace.type === 'quarry'
            ? 'rock'
            : workplace.type === 'iron_mine'
            ? 'iron_ore'
            : 'coal_ore';
        const nearby = depositsNearWorkplace(workplace, state.natureNodes);
        const pool = nearby.length > 0 ? nearby : state.natureNodes;
        const deposit = this.findNearestNature(v, pool, [depositType], workplace);
        if (deposit) {
          const label =
            workplace.type === 'quarry'
              ? '⛏️ ກຳລັງໄປຂຸດຫີນຢູ່ແຫຼ່ງຫີນໃຫຍ່'
              : workplace.type === 'iron_mine'
              ? '⛏️ ກຳລັງໄປຂຸດແຮ່ເຫຼັກຢູ່ແຫຼ່ງແຮ່'
              : '⛏️ ກຳລັງໄປຂຸດຖ່ານຫີນຢູ່ແຫຼ່ງຖ່ານຫີນ';
          this.navigateToNature(v, deposit, label);
          return;
        }
        v.statusText = `ບໍ່ພົບແຫຼ່ງແຮ່ໃກ້${BUILDINGS_CONFIG[workplace.type].nameLao}`;
        return;
      }

      // Fallback for unassigned miners
      const wantedMinerals: Array<'rock' | 'iron_ore'> = [];
      if (state.resources.stone < mCap) wantedMinerals.push('rock');
      if (state.resources.iron < mCap) wantedMinerals.push('iron_ore');
      if (wantedMinerals.length === 0) {
        v.statusText = `ສາງເກັບເຄື່ອງເຕັມ (ຫີນ/ແຮ່ ${mCap})`;
        return;
      }
      const rockOrIron = this.findNearestNature(
        v,
        state.natureNodes,
        wantedMinerals,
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

    // 4a. Mine Collector (ຄົນເກັບແຮ່): collects piled ore from the mine and hauls it to village storage
    if (v.job === 'mine_hauler') {
      const mCap = mineralCapacity(state.buildings);
      if (mCap <= 0) {
        v.statusText = 'ຕ້ອງມີສາງເກັບເຄື່ອງກ່ອນຈຶ່ງເກັບຫີນ/ແຮ່ໄດ້';
        return;
      }
      if (!workplace || !isMineBuilding(workplace.type)) {
        v.statusText = 'ລໍຖ້າເໝືອງທີ່ປະຈຳ';
        return;
      }
      const res = MINE_RESOURCE[workplace.type];
      if (state.resources[res] >= mCap) {
        v.statusText = `ສາງເກັບເຄື່ອງເຕັມ (${mCap})`;
        return;
      }
      if ((workplace.oreStock ?? 0) > 0) {
        this.navigateToBuilding(
          v,
          workplace,
          `🧺 ກຳລັງໄປເກັບແຮ່ຢູ່${BUILDINGS_CONFIG[workplace.type].nameLao}`
        );
        if (v.state === 'MOVE_TO_TARGET') {
          v.targetType = 'collect_ore';
        }
        return;
      }
      v.statusText = `⏳ ລໍຄົນຂຸດກອງແຮ່ຢູ່${BUILDINGS_CONFIG[workplace.type].nameLao}...`;
      return;
    }

    const HERB_STOCK_TARGET = 30;

    if (v.job === 'healer') {
      const hasPatient = state.villagers.some(
        (other) => other.id !== v.id && other.targetType === 'heal'
      );
      if (hasPatient && workplace) {
        this.navigateToBuilding(v, workplace, '🌿 ກຳລັງໄປປິ່ນປົວຄົນເຈັບຢູ່ໂຮງຢາ');
        return;
      }
      if (isForageableInSeason('herb', state.season) && state.resources.herb < HERB_STOCK_TARGET) {
        const herb = this.findNearestNature(v, state.natureNodes, ['herb'], workplace);
        if (herb) {
          this.navigateToNature(v, herb, '🌿 ກຳລັງໄປເກັບສະໝຸນໄພ');
          return;
        }
      }
      if (workplace) {
        this.navigateToBuilding(v, workplace, '🌿 ກຳລັງກຽມຢາຢູ່ໂຮງຢາ');
        return;
      }
    }

    // 4b. Forager: gather wild plants nearest the forager hut; in winter help with firewood/trees
    if (v.job === 'forager') {
      const seasonalPlants = FORAGE_NODE_TYPES.filter(
        (t) =>
          isForageableInSeason(t, state.season) &&
          (t !== 'herb' || state.resources.herb < HERB_STOCK_TARGET)
      );
      if (seasonalPlants.length > 0) {
        const plant = this.findNearestNature(v, state.natureNodes, seasonalPlants, workplace);
        if (plant) {
          const label =
            plant.type === 'herb'
              ? '🌿 ກຳລັງໄປເກັບສະໝຸນໄພ'
              : plant.type === 'mushroom'
              ? '🍄 ກຳລັງໄປເກັບເຫັດປ່າ'
              : '🫐 ກຳລັງໄປເກັບຂອງປ່າ';
          this.navigateToNature(v, plant, label);
          return;
        }
      }
      // Winter or no plants left: help gather sticks/wood
      const tree = this.findNearestNature(v, state.natureNodes, ['tree'], workplace);
      if (tree) {
        this.navigateToNature(
          v,
          tree,
          state.season === 'winter'
            ? '❄️ ລະດູໜາວບໍ່ມີຂອງປ່າ (ຊ່ວຍຫາຟືນ)'
            : 'ຊ່ວຍຕັດໄມ້ (ບໍ່ພົບຂອງປ່າ)'
        );
        if (state.season === 'winter' && (v.state as string) === 'MOVE_TO_TARGET') {
          v.targetType = 'sticks';
        }
        return;
      }
      v.statusText = '❄️ ລະດູໜາວບໍ່ມີຂອງປ່າ';
      return;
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
    const canStoreMinerals = mineralCapacity(state.buildings) > 0;
    let types: NatureNodeEntity['type'][] = canStoreMinerals
      ? ['berry', 'tree', 'rock']
      : ['berry', 'tree'];
    if (this.usesPouch(v)) {
      const held = v.pouchAmount ?? 0;
      const same = v.pouchResource && MATERIAL_NODE[v.pouchResource];
      if (held >= haulLoadFor(v)) types = ['berry'];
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
    // Two hunters never go after the same animal; wounded hunters (<40% HP) avoid wild boars
    const claimed = new Set(
      state.villagers.filter((o) => o.id !== v.id && o.targetType === 'deer').map((o) => o.targetEntityId)
    );
    const avoidBoar = v.hp < v.maxHp * 0.4;
    const nearest = state.deer
      .filter((d) => !claimed.has(d.id) && (!avoidBoar || d.kind !== 'boar'))
      .sort((a, b) => Math.hypot(a.x - lx, a.z - lz) - Math.hypot(b.x - lx, b.z - lz));

    for (const d of nearest.slice(0, 3)) {
      const [gx, gz] = gridManager.worldToGrid(d.x, d.z);
      const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
      if (!path) continue;
      v.path = path;
      v.targetEntityId = d.id;
      v.targetType = 'deer';
      v.state = 'MOVE_TO_TARGET';
      v.statusText = d.kind === 'boar' ? '🏹 ກຳລັງຕາມລ່າໝູປ່າ' : '🏹 ກຳລັງຕາມຮອຍກວາງ';
      return true;
    }
    return false;
  }

  /** The arrow flies: deer fall in one shot; wild boars have HP and charge back! */
  private shootDeer(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const target = state.deer.find((d) => d.id === v.targetEntityId);
    if (!target || Math.hypot(target.x - v.x, target.z - v.z) > 6.5) {
      if (target && target.aggroHunterId === v.id) target.aggroHunterId = undefined;
      this.resetToIdle(v, 'ສັດລ່າຍ່າງໄປໄກແລ້ວ');
      return;
    }

    const isBoar = target.kind === 'boar';
    if (isBoar && v.hp < v.maxHp * 0.25) {
      // Wounded hunter retreats from a dangerous boar instead of dying needlessly
      target.aggroHunterId = undefined;
      state.sayVillager(v.id, '🐗 ໝູປ່າດຸໂພດ! ຖອຍໄປປິ່ນປົວກ່ອນ');
      this.resetToIdle(v, 'ຖອຍໜີຈາກໝູປ່າ');
      return;
    }

    v.rotationY = Math.atan2(target.x - v.x, target.z - v.z);
    combatSystem.spawnProjectile(v.x, 0.6, v.z, target.x, 0.5, target.z, '#fde68a');

    if (isBoar) {
      const maxHp = target.maxHp ?? 35;
      const curHp = target.hp ?? maxHp;
      const arrowDamage = Math.round(
        (14 + strDamageBonus(v) * 0.5) * attackDamageMultiplier(v) * traitDamageMultiplier(v)
      );
      target.maxHp = maxHp;
      target.hp = curHp - arrowDamage;

      if (target.hp > 0) {
        // Boar survives, turns around and charges back while hunter reloads for next shot
        target.aggroHunterId = v.id;
        v.state = 'WORK';
        v.workTimer = 0;
        v.workDuration = 1.15;
        v.statusText = '🏹 ກຳລັງສູ້ກັບໝູປ່າ!';
        this.rewardXp(v, COMBAT_HIT_XP);
        return;
      }
      this.rewardXp(v, COMBAT_KILL_XP);
    }

    useGameStore.setState({ deer: state.deer.filter((d) => d.id !== target.id) });

    const lodge = state.buildings.find((b) => b.id === v.workplaceId);
    const bonus =
      BUILDINGS_CONFIG.hunting_lodge.levels.find((l) => l.level === lodge?.level)
        ?.productionBonus ?? 1;
    const baseMeat = isBoar ? 3 : MEAT_PER_DEER;
    v.carryingResource = 'food';
    v.carryingAmount = Math.round(baseMeat * bonus) + huntMeatBonus(v);
    v.carryingHide = (isBoar ? 3 : DEER_HIDES) + huntHideBonus(v);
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

  /** Build the nearest ready site, or carry materials to one. Priority sites ("ສ້າງດ່ວນ") always come first. */
  private workOnSites(v: VillagerEntity): boolean {
    const sites = useGameStore.getState().buildings.filter(isActiveSite);
    const prioritySites = sites.filter((b) => b.constructionPriority);
    const pools = prioritySites.length > 0 ? [prioritySites, sites] : [sites];

    for (const pool of pools) {
      const ready = this.findNearestBuilding(
        v,
        pool.filter((b) => b.hallProgress !== undefined || materialsComplete(b))
      );
      if (ready) {
        this.navigateToBuilding(
          v,
          ready,
          `ກຳລັງຍ່າງໄປກໍ່ສ້າງ ${BUILDINGS_CONFIG[ready.type].nameLao}`
        );
        return true;
      }
      if (
        this.startHaul(
          v,
          pool.filter((b) => b.hallProgress === undefined && !materialsComplete(b))
        )
      ) {
        return true;
      }
    }
    return false;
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
      const amount = Math.min(haulLoadFor(v), this.unclaimed(site, type, v));
      if (amount <= 0) continue;
      v.haulSiteId = site.id;
      v.haulResource = type;
      v.haulAmount = amount;

      const depots = state.buildings.filter(
        (b) => b.isConstructed && (isVillageCenter(b) || b.type === 'gear_store')
      );
      const store = this.findNearestBuilding(v, depots);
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
    if (v.targetType === 'heal') {
      const { villagers } = useGameStore.getState();
      const apo = buildings.find((i) => i.id === v.targetEntityId);
      const lvl = apo
        ? BUILDINGS_CONFIG.apothecary.levels.find((l) => l.level === apo.level)
        : undefined;
      // Healers equipped with Iron/Steel Tools treat patients faster at their Apothecary
      const healerToolBoost = apo
        ? Math.max(
            1,
            ...villagers
              .filter((h) => h.job === 'healer' && h.workplaceId === apo.id && !h.onExpeditionId)
              .map((h) => workSpeedMultiplier(h))
          )
        : 1;
      return 6 / ((lvl?.productionBonus ?? 1) * healerToolBoost);
    }
    if (v.targetType === 'carcass') return SKINNING_SECONDS;
    if (v.targetType === 'sticks') return STICK_SECONDS;
    if (v.targetType === 'fetch') return FETCH_SECONDS;
    if (v.targetType === 'fetch_home_fuel') return HOUSE_FETCH_SECONDS;
    if (v.targetType === 'nature') {
      const node = natureNodes.find((n) => n.id === v.targetEntityId);
      if (!node) return null;
      if (v.job === 'forager' && FORAGE_NODE_TYPES.includes(node.type)) {
        return foragerSeconds(node.type);
      }
      return node.type === 'berry' ? BERRY_SECONDS : null;
    }
    const b = v.targetType === 'building' && buildings.find((i) => i.id === v.targetEntityId);
    if (!b || !b.isConstructed) return null;
    if (b.type === 'woodcutter') return SPLIT_SECONDS;
    if (b.type === 'tailor' || b.type === 'toolsmith' || (b.type === 'workshop' && v.craftingItemId)) {
      const cfg = v.craftingItemId ? EQUIPMENT_CONFIG[v.craftingItemId] : undefined;
      const base = cfg?.craftSeconds ?? 25;
      const lvl = BUILDINGS_CONFIG[b.type].levels.find((l) => l.level === b.level);
      return base / (lvl?.productionBonus ?? 1);
    }
    if (b.type === 'fishing_hut') {
      const season = useGameStore.getState().season;
      const lvl = BUILDINGS_CONFIG.fishing_hut.levels.find((l) => l.level === b.level);
      const base = season === 'winter' ? 12 : 8;
      return base / (lvl?.productionBonus ?? 1);
    }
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
      this.rewardXp(v, xpForBuildSeconds(v.workDuration));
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

    if (v.targetType === 'heal') {
      const apo = state.buildings.find((b) => b.id === v.targetEntityId && b.type === 'apothecary');
      const usedHerb = state.consumeResource('herb', 1) > 0;
      const healAmt = usedHerb ? (apo && apo.level >= 2 ? 75 : 50) : 20;
      const hadIllness = !!v.illness;
      v.hp = Math.min(v.maxHp, v.hp + healAmt);
      if (hadIllness) {
        v.illness = undefined;
        v.illnessTimer = 0;
      }
      if (apo) {
        for (const healer of state.villagers) {
          if (healer.job === 'healer' && healer.workplaceId === apo.id) {
            this.rewardXp(healer, 10);
          }
        }
      }
      state.sayVillager(
        v.id,
        hadIllness
          ? '🌿 ແກ້ພິດ/ຮັກສາອາການປ່ວຍຫາຍດີແລ້ວ!'
          : usedHerb
          ? '🌿 ຮັກສາຫາຍດີແລ້ວ!'
          : 'ພັກຟື້ນດີຂຶ້ນແລ້ວ'
      );
      playSfx('heal_chime');
      spawnFloatingPop(v.x, 1.45, v.z, `+${healAmt} HP`, 'heal');
      this.resetToIdle(v, 'ຮັກສາຢູ່ໂຮງຢາແລ້ວ');
      return;
    }

    if (v.targetType === 'deer') {
      this.shootDeer(v);
      return;
    }

    if (v.targetType === 'carcass') {
      this.skin(v);
      return;
    }
    if (v.targetType === 'collect_ore' && v.targetEntityId) {
      const mine = state.buildings.find(
        (b) => b.id === v.targetEntityId && b.isConstructed && isMineBuilding(b.type)
      );
      if (!mine || !isMineBuilding(mine.type)) {
        this.resetToIdle(v, 'ເໝືອງບໍ່ມີຢູ່ແລ້ວ');
        return;
      }
      const res = MINE_RESOURCE[mine.type];
      const maxLoad = Math.max(
        1,
        Math.round(jobCfg.harvestAmount * gatherAmountMultiplier(v) * traitYieldMultiplier(v))
      );
      const taken = state.takeMineStock(mine.id, maxLoad);
      if (taken <= 0) {
        this.resetToIdle(v, 'ກອງແຮ່ທີ່ເໝືອງໝົດແລ້ວ');
        return;
      }
      v.carryingResource = res;
      v.carryingAmount = taken;
      this.sendToTownHall(v);
      return;
    }

    if (v.targetType === 'sticks') {
      v.carryingResource = 'firewood';
      v.carryingAmount = STICKS_PER_TRIP;
      this.sendToTownHall(v);
      return;
    }
    if (v.targetType === 'fetch_home_fuel') {
      const home = state.buildings.find(
        (b) => b.id === v.haulSiteId && b.type === 'house' && b.isConstructed
      );
      if (!home) {
        v.haulSiteId = undefined;
        this.resetToIdle(v, 'ເຮືອນບໍ່ມີແລ້ວ');
        return;
      }
      const room = Math.max(0, HOUSE_FIREWOOD_CAPACITY - (home.firewoodStock ?? 0));
      const want = Math.min(HOUSE_FUEL_TRIP, room);
      const load = want > 0 ? state.consumeResource('firewood', want) : 0;
      if (load <= 0) {
        v.haulSiteId = undefined;
        if (this.isResting(v)) {
          const idx = state.villagers.findIndex((o) => o.id === v.id);
          state.sayVillager(v.id, '🥶 ຟືນໝົດ! ຕ້ອງນອນໜາວໃນເຮືອນ');
          this.sendToBed(v, Math.max(0, idx), true);
        } else {
          this.resetToIdle(v, '⚠️ ຟືນໃນສາງໝົດ!');
        }
        return;
      }
      const path = gridManager.findPathWorld(
        v.x,
        v.z,
        home.gridX,
        home.gridZ,
        home.size[0],
        home.size[1]
      );
      if (!path) {
        state.depositResource('firewood', load);
        v.haulSiteId = undefined;
        this.resetToIdle(v, '🧱 ກັບເຮືອນບໍ່ໄດ້ (ທາງຖືກກັ້ນ)');
        return;
      }
      v.carryingResource = 'firewood';
      v.carryingAmount = load;
      v.path = path;
      v.targetEntityId = home.id;
      v.targetType = 'deposit_home_fuel';
      v.state = 'RETURN_TO_STORAGE';
      v.statusText = `🪵 ກຳລັງແບກຟືນເຂົ້າເຮືອນ (+${load})`;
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
      const room = haulLoadFor(v) - held;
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

      if (b.type === 'fishing_hut') {
        // Lv.2 productionBonus speeds up fishing duration in taskSeconds (no double-dipping yield)
        v.carryingResource = 'food';
        v.carryingAmount = Math.max(
          1,
          Math.round(
            jobCfg.harvestAmount * gatherAmountMultiplier(v) * traitYieldMultiplier(v)
          )
        );
        this.sendToTownHall(v);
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
        v.carryingAmount = Math.max(
          1,
          Math.round(
            jobCfg.harvestAmount *
              bonus *
              autumnMult *
              gatherAmountMultiplier(v) *
              traitYieldMultiplier(v)
          )
        );
        this.sendToTownHall(v);
        return;
      }

      if (b.type === 'tailor' || b.type === 'toolsmith' || (b.type === 'workshop' && v.craftingItemId)) {
        this.finishCraft(v, b);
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
        const got = state.extractFromNatureNode(v.targetEntityId, haulLoadFor(v) - held);
        if (got && got.extracted > 0) {
          v.pouchResource = got.resource;
          v.pouchAmount = held + got.extracted;
        }
        this.resetToIdle(v, 'ເກັບໃສ່ຖົງແລ້ວ');
        return;
      }
      const targetNode = state.natureNodes.find((n) => n.id === v.targetEntityId);
      const baseAmount = material
        ? HAUL_LOAD
        : v.job === 'forager' && targetNode && FORAGE_NODE_TYPES.includes(targetNode.type)
        ? foragerYield(targetNode.type, employerOf(v, state.buildings))
        : BERRY_PER_TRIP;
      const amount = Math.max(
        1,
        Math.round(baseAmount * gatherAmountMultiplier(v) * traitYieldMultiplier(v))
      );
      const result = state.extractFromNatureNode(v.targetEntityId, amount);
      if (result && result.extracted > 0) {
        v.carryingResource = result.resource;
        v.carryingAmount = result.extracted;
        // Assigned miners pile freshly dug ore at their mine for mine_haulers to collect
        const mine =
          v.job === 'miner'
            ? state.buildings.find(
                (b) => b.id === v.workplaceId && b.isConstructed && isMineBuilding(b.type)
              )
            : undefined;
        if (mine) {
          this.sendToMineStockpile(v, mine);
        } else {
          this.sendToTownHall(v);
        }
        return;
      }
    }

    this.resetToIdle(v, 'ລໍຖ້າວຽກຕໍ່ໄປ');
  }

  /** Put down everything being carried. */
  private storeHands(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const broughtFirewood = v.carryingResource === 'firewood' && v.carryingAmount > 0;
    const deliveredFish =
      v.job === 'fisher' && v.carryingResource === 'food' && v.carryingAmount > 0
        ? v.carryingAmount
        : 0;
    if (v.carryingResource && v.carryingAmount > 0) {
      state.depositResource(v.carryingResource, v.carryingAmount);
    }
    if (deliveredFish > 0) {
      spawnFloatingPop(v.x, 1.55, v.z, `+${deliveredFish} 🐟`, 'heal');
    }
    if (v.carryingHide) state.depositResource('hide', v.carryingHide);
    v.carryingResource = undefined;
    v.carryingAmount = 0;
    v.carryingHide = 0;

    // If the fire was out and firewood just arrived, relight it right away
    if (broughtFirewood) {
      const latest = useGameStore.getState();
      if (!latest.fireLit && isFounded(latest.buildings)) {
        if (isNight(latest.timeOfDay)) {
          const need = nightBurn(latest.season);
          if (latest.resources.firewood >= need) {
            latest.consumeResource('firewood', need);
            useGameStore.setState({ fireLit: true });
            useUIStore.getState().showNotification('🔥 ຕື່ມຟືນແລ້ວ ກອງໄຟຕິດຄືນ!');
          }
        } else {
          useGameStore.setState({ fireLit: true });
        }
      }
    }
  }

  /** Walk to the nearest carcass nobody else is after (Trip 1: meat, Trip 2: hide). */
  private goToCarcass(v: VillagerEntity): boolean {
    const { carcasses, villagers } = useGameStore.getState();
    const claimed = new Set(
      villagers.filter((o) => o.id !== v.id && o.targetType === 'carcass').map((o) => o.targetEntityId)
    );
    const nearest = carcasses
      .filter((c) => !claimed.has(c.id) && (c.meat > 0 || c.hides > 0))
      .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
    for (const c of nearest) {
      const [gx, gz] = gridManager.worldToGrid(c.x, c.z);
      const path = gridManager.findPathWorld(v.x, v.z, gx, gz, 1, 1);
      if (!path) continue;
      v.path = path;
      v.targetEntityId = c.id;
      v.targetType = 'carcass';
      v.state = 'MOVE_TO_TARGET';
      v.statusText = c.meat > 0 ? '🥩 ກຳລັງໄປເກັບຊີ້ນ' : '🧥 ກຳລັງກັບໄປເກັບໜັງສັດ';
      return true;
    }
    return false;
  }

  /**
   * 2-trip carcass harvesting:
   * - Trip 1: butcher meat and haul it to storage (carcass remains on the ground with meat=0 if hides remain)
   * - Trip 2: return to the carcass, skin the hide, remove the carcass, and haul hide to storage
   */
  private skin(v: VillagerEntity): void {
    const { carcasses } = useGameStore.getState();
    const carcass = carcasses.find((c) => c.id === v.targetEntityId);
    if (!carcass) {
      this.resetToIdle(v, 'ຊາກບໍ່ມີແລ້ວ');
      return;
    }

    if (carcass.meat > 0) {
      // Trip 1: harvest meat; keep carcass on the ground if hides are still left to skin
      v.carryingResource = 'food';
      v.carryingAmount = carcass.meat;
      v.carryingHide = 0;
      if (carcass.hides > 0) {
        useGameStore.setState({
          carcasses: carcasses.map((c) => (c.id === carcass.id ? { ...c, meat: 0 } : c)),
        });
      } else {
        useGameStore.setState({ carcasses: carcasses.filter((c) => c.id !== carcass.id) });
      }
      this.sendToTownHall(v);
      v.statusText = `🥩 ກຳລັງຂົນຊີ້ນກັບສາງ (${carcass.meat})`;
      return;
    }

    if (carcass.hides > 0) {
      // Trip 2: skin hide and remove carcass completely
      v.carryingResource = 'hide';
      v.carryingAmount = carcass.hides;
      v.carryingHide = 0;
      useGameStore.setState({ carcasses: carcasses.filter((c) => c.id !== carcass.id) });
      this.sendToTownHall(v);
      v.statusText = `🧥 ກຳລັງຂົນໜັງສັດກັບສາງ (${carcass.hides})`;
      return;
    }

    useGameStore.setState({ carcasses: carcasses.filter((c) => c.id !== carcass.id) });
    this.resetToIdle(v, 'ເກັບຮ່າງສັດແລ້ວ');
  }

  /** A builder, tailor, or blacksmith crafts the next queued item into the warehouse. */
  private craftWork(v: VillagerEntity, shop: BuildingEntity): boolean {
    const state = useGameStore.getState();
    const cap = gearCapacity(state.buildings);
    if (cap <= 0) {
      if (shop.type !== 'workshop') v.statusText = 'ຕ້ອງມີສາງເກັບຂອງກ່ອນ';
      return false;
    }
    if (totalGearCount(state.gear) >= cap) {
      if (shop.type !== 'workshop') v.statusText = `ສາງເກັບຂອງເຕັມ (${cap}/${cap})`;
      return false;
    }

    const candidates = itemsForBuilding(shop.type, shop.level).filter(
      (item) => (shop.craftQueue?.[item.id] ?? 0) > 0
    );
    if (candidates.length === 0) {
      if (shop.type !== 'workshop') v.statusText = 'ລໍຄຳສັ່ງຜະລິດ (ກົດໃສ່ໂຮງເພື່ອສັ່ງ)';
      return false;
    }

    const craftable = candidates.find((item) => state.canAfford(item.cost));
    if (!craftable) {
      if (shop.type !== 'workshop') v.statusText = `ລໍວັດຖຸດິບສຳລັບ ${candidates[0].nameLao}`;
      return false;
    }

    v.craftingItemId = craftable.id;
    this.navigateToBuilding(v, shop, `ກຳລັງໄປຜະລິດ ${craftable.nameLao}`);
    return true;
  }

  private finishCraft(v: VillagerEntity, shop: BuildingEntity): void {
    const itemId = v.craftingItemId;
    v.craftingItemId = undefined;
    if (!itemId) {
      this.resetToIdle(v, 'ລໍຄຳສັ່ງຜະລິດ');
      return;
    }
    const ok = useGameStore.getState().completeCraft(shop.id, itemId);
    if (ok) {
      const cfg = EQUIPMENT_CONFIG[itemId];
      useUIStore
        .getState()
        .showNotification(`✅ ຜະລິດ ${cfg.nameLao} ເຂົ້າສາງເກັບເຄື່ອງແລ້ວ!`);
      this.resetToIdle(v, `ຜະລິດ ${cfg.nameLao} ສຳເລັດ`);
    } else {
      this.resetToIdle(v, 'ວັດຖຸດິບບໍ່ພໍ ຫຼື ສາງເຕັມ');
    }
  }

  /** Assigned miners drop freshly dug ore onto their mine's local stockpile. */
  private sendToMineStockpile(v: VillagerEntity, mine: BuildingEntity): void {
    const path = gridManager.findPathWorld(
      v.x,
      v.z,
      mine.gridX,
      mine.gridZ,
      mine.size[0],
      mine.size[1]
    );
    if (!path) {
      useGameStore.getState().depositMineStock(mine.id, v.carryingAmount);
      v.carryingResource = undefined;
      v.carryingAmount = 0;
      this.resetToIdle(v, '⛏️ ກອງແຮ່ໄວ້ທີ່ເໝືອງແລ້ວ');
      return;
    }
    v.path = path;
    v.targetEntityId = mine.id;
    v.targetType = 'deposit_mine';
    v.state = 'RETURN_TO_STORAGE';
    v.statusText = `⛏️ ກຳລັງເອົາແຮ່ໄປກອງທີ່${BUILDINGS_CONFIG[mine.type].nameLao} (+${v.carryingAmount})`;
  }

  private sendToTownHall(v: VillagerEntity): void {
    const state = useGameStore.getState();
    const candidates = state.buildings.filter((b) => {
      if (isVillageCenter(b)) return true;
      if (!b.isConstructed) return false;
      // Multi-purpose Warehouse (ສາງເກັບຂອງ) accepts every resource (Map 1 & Map 2 depot!)
      if (b.type === 'gear_store') return true;
      // Fishers always haul caught fish back into the village (Campfire / Town Hall / Warehouse)
      if (v.carryingResource === 'food' && v.job !== 'fisher' && b.type === 'forager_hut') {
        return true;
      }
      if (v.carryingResource === 'hide' && (b.type === 'tailor' || b.type === 'hunting_lodge')) {
        return true;
      }
      if (v.carryingResource === 'herb' && (b.type === 'apothecary' || b.type === 'forager_hut')) {
        return true;
      }
      if (v.carryingResource === 'wood' && b.type === 'woodcutter') return true;
      return false;
    });

    const dropoff = this.findNearestBuilding(v, candidates) ?? state.buildings.find(isVillageCenter);
    if (!dropoff) {
      this.storeHands(v);
      this.resetToIdle(v, 'ສົ່ງຂອງສຳເລັດ');
      return;
    }

    const path = gridManager.findPathWorld(
      v.x,
      v.z,
      dropoff.gridX,
      dropoff.gridZ,
      dropoff.size[0],
      dropoff.size[1]
    );
    if (!path) {
      this.resetToIdle(v, `🧱 ໄປ ${BUILDINGS_CONFIG[dropoff.type].nameLao} ບໍ່ໄດ້ (ທາງຖືກກັ້ນ)`);
      return;
    }
    v.path = path;
    v.targetEntityId = dropoff.id;
    v.targetType = 'storage';
    v.state = 'RETURN_TO_STORAGE';
    v.statusText =
      v.job === 'fisher' && v.carryingResource === 'food'
        ? `🐟 ກຳລັງແບກປາໄປສົ່ງ ${BUILDINGS_CONFIG[dropoff.type].nameLao} (+${v.carryingAmount})`
        : `ກຳລັງຂົນສົ່ງໄປ ${BUILDINGS_CONFIG[dropoff.type].nameLao} (+${v.carryingAmount})`;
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
    const [nw, nd] = node.size ?? [1, 1];
    const path = gridManager.findPathWorld(v.x, v.z, node.gridX, node.gridZ, nw, nd);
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
    const filtered = nodes.filter((n) => {
      const [nw, nd] = n.size ?? [1, 1];
      return allowedTypes.includes(n.type) && gridManager.canReach(reach, n.gridX, n.gridZ, nw, nd);
    });
    if (filtered.length === 0) return null;

    const priorityCandidates = filtered.filter((n) => priorityIds.includes(n.id));
    const pool = priorityCandidates.length > 0 ? priorityCandidates : filtered;

    let best: NatureNodeEntity | null = null;
    let bestDist = Infinity;
    for (const n of pool) {
      const [nw, nd] = n.size ?? [1, 1];
      const [wx, wz] = gridManager.gridToWorldCenter(n.gridX, n.gridZ, nw, nd);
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
    if (v.targetType === 'collect_ore') {
      return state.buildings.some(
        (b) => b.id === v.targetEntityId && b.isConstructed && (b.oreStock ?? 0) > 0
      );
    }
    if (v.targetType === 'carcass') {
      return state.carcasses.some((c) => c.id === v.targetEntityId);
    }
    if (v.targetType === 'fetch') {
      return state.resources.firewood > 0 && finishedHuts(state.buildings).length > 0;
    }
    if (v.targetType === 'fetch_home_fuel') {
      return (
        state.resources.firewood > 0 &&
        state.buildings.some((b) => b.id === v.targetEntityId && b.isConstructed) &&
        state.buildings.some((b) => b.id === v.haulSiteId && b.type === 'house' && b.isConstructed)
      );
    }
    if (v.targetType === 'heal') {
      return (
        v.hp < v.maxHp &&
        state.buildings.some((b) => b.id === v.targetEntityId && b.type === 'apothecary' && b.isConstructed)
      );
    }
    if (v.targetType === 'deer') {
      return state.deer.some((d) => d.id === v.targetEntityId);
    }
    return true;
  }

  private getWorkingLabel(v: VillagerEntity): string {
    if (v.targetType === 'carcass') {
      const carcass = useGameStore.getState().carcasses.find((c) => c.id === v.targetEntityId);
      return carcass && carcass.meat > 0 ? '🥩 ກຳລັງແລ່ຊີ້ນ...' : '🧥 ກຳລັງລອກໜັງສັດ...';
    }
    if (v.craftingItemId && EQUIPMENT_CONFIG[v.craftingItemId]) {
      return `🔨 ກຳລັງຜະລິດ ${EQUIPMENT_CONFIG[v.craftingItemId].nameLao}...`;
    }
    if (v.job === 'tailor') return '🧵 ກຳລັງຕັດເສື້ອໜັງ...';
    if (v.job === 'toolsmith') return '🔨 ກຳລັງຕີເຫຼັກ...';
    if (v.targetType === 'sticks') return 'ກຳລັງເກັບກິ່ງໄມ້ເປັນຟືນ...';
    if (v.targetType === 'fetch') return 'ກຳລັງຂົນຟືນອອກຈາກໂຮງ...';
    if (v.targetType === 'fetch_home_fuel') return '🪵 ກຳລັງກອບຟືນກັບເຮືອນ...';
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
      if (b?.type === 'fishing_hut') return '🎣 ກຳລັງຕຶກປາແຄມນ້ຳ...';
      if (b?.type === 'woodcutter') return 'ກຳລັງຜ່າຟືນ...';
    }
    if (v.job === 'hunter' && v.targetType === 'deer') return '🏹 ກຳລັງເລັງກວາງ...';
    if (v.job === 'lumberjack') return 'ກຳລັງຕັດຕົ້ນໄມ້...';
    if (v.targetType === 'collect_ore') return '🧺 ກຳລັງເກັບແຮ່ໃສ່ກະຕ່າ/ລໍ້...';
    if (v.job === 'miner') return '⛏️ ກຳລັງຂຸດເຈາະຫີນ/ແຮ່...';
    if (v.job === 'forager') return '🫐 ກຳລັງເກັບຂອງປ່າ...';
    if (v.job === 'farmer') return 'ກຳລັງເກັບກ່ຽວອາຫານ...';
    if (isFighter(v.job)) return '🛡️ ກຳລັງເຝົ້າຍາມ...';
    return 'ກຳລັງເຮັດວຽກ...';
  }

  private rewardXp(v: VillagerEntity, amount: number): void {
    if (grantVillagerXp(v, amount)) {
      spawnFloatingPop(v.x, 1.65, v.z, `⬆️ Lv.${v.level}!`, 'level');
      useGameStore.getState().sayVillager(v.id, `ອັບເລເວວ Lv.${v.level}!`);
      useUIStore
        .getState()
        .showNotification(`⭐ ${v.name} ຂຶ້ນລະດັບ Lv.${v.level} ແລ້ວ!`);
    }
  }

  private resetToIdle(v: VillagerEntity, statusText: string): void {
    this.stuckTrack.delete(v.id);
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
