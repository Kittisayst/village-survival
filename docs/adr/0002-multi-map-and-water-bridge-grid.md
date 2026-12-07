# 0002. Multi-Map Terrain & Tile-by-Tile Water Bridges

- **Date**: 2026-12-07
- **Status**: Accepted

## Context

Village Survival previously had a single open 50×50 meadow map (`ຮ່ອມພູແຄມນ້ຳ`) with rivers only outside the South and East borders. We want a second map (`ສອງຝັ່ງນ້ຳ`) with a river dividing the playable grid so players must build a **ຂົວ** (bridge) to reach East-bank mineral deposits (iron, coal, second stone deposit) and expansion land.

## Decision

1. **Explicit `terrain: 'land' | 'water'` on `GridCell`**, separate from `occupantType`:
   - `terrain` is immutable map geometry initialized from `mapId` (`river_valley` | `twin_banks`).
   - Water cells start with `terrain: 'water'`, `occupantType: 'water'`, `walkable: false`.
   - When a `bridge` (`1×1`) is placed on a water cell, `occupantType` becomes `'building'`, `walkable` stays `false` while under construction, and becomes `true` once `isConstructed === true`.
   - Demolishing a bridge restores `occupantType: 'water'`, `walkable: false` (blocked if any villager/soldier stands on that tile).
2. **Tile-by-tile (`1×1`) bridges (`ຂົວ`)**:
   - Bridges are regular `BuildingEntity` entries (`type: 'bridge'`, `size: [1, 1]`) with 2 levels: **ຂົວໄມ້** (Lv.1: 6 wood, `1.0×` speed) and **ຂົວຫີນ** (Lv.2: 6 stone + 2 wood, requires `town_hall`, `+35%` walk speed via EasyStar tile cost).
   - Placement requires `terrain === 'water'` and at least one orthogonally adjacent `land` cell or existing `bridge` building, allowing players to cross anywhere along a winding river and build multi-lane bridges.
3. **Impassable water & bank-aware spawning**:
   - Both villager and enemy pathfinders treat unbridged water cells as impassable (enemies cannot "break through" water like walls).
   - Before a bridge connects West and East banks, enemies/bandits spawn only on the village's reachable side; once connected, enemies can spawn across the river and funnel through bridge chokepoints.
   - Enemies never target or destroy bridges; defense uses `ປະຕູກຳແພງ` and `ຫໍຄອຍຍິງທະນູ` at bridgeheads.
4. **Outer-river Pier rule preserved**:
   - `ທ່າເຮືອ` (`pier`) stays on the outer South/East river edge so the river trader boat does not collide with narrow inner bridges.

## Consequences

- **Positive**: Reuses existing construction hauling, upgrade, demolish, and pathfinding pipelines without special-casing bridge construction sites; adding future maps (islands, canyons, lakes) only requires a new `MapId` and terrain generator.
- **Negative**: Save files must persist `mapId` (defaulting legacy saves to `'river_valley'`), and `GridManager.syncPathfinderGrid` / `findStepWorld` must respect `terrain === 'water'` for both villagers and enemies.
