# ADR 0001: Watchtower as a Direct Archer Workplace

## Status

Accepted

## Context

`ຫໍຄອຍຍິງທະນູ` (Watchtower) previously fired automatically at enemies without any villager stationed inside, while `ທະຫານທະນູ` (Archer) was only employable at `ຄ້າຍທະນູ/ຄ້າຍທະຫານ` Lv.2 (`WORKPLACES.barracks` has `archer: [0, 3]`). However, Watchtower Lv.1 unlocks at Barracks Lv.1 (and is an early defense quest).

We want Watchtowers to require stationed archers in order to fire. There were two ways to model this:

1. **Watchtower as a direct `archer` workplace** (`WORKPLACES.watchtower = [{ job: 'archer', slots: [1, 2] }]`): players assign villagers directly to a Watchtower using the existing building-assignment UI. They become `ທະຫານທະນູ` stationed on that tower.
2. **Barracks-trained archer garrison transfer**: players must first hire an `archer` at Barracks (requiring Barracks Lv.1 archer slots or delaying Watchtower to Barracks Lv.2), then use a separate garrison action to assign them to a Watchtower.

## Decision

We chose **Option 1: Watchtower as a direct `archer` workplace**.

- `WORKPLACES.watchtower` employs `archer` with `slots: [1, 2]` (1 archer at Lv.1, 2 archers at Lv.2).
- Barracks Lv.2 continues to employ mobile field archers (`slots: [0, 3]`) who patrol, respond to Rally Points, and fight across the map.
- Watchtower archers walk to their Watchtower, climb onto the platform (`garrisonedBuildingId`), and fire from elevated cover using their own attack stats + equipped bow + tower range/damage bonus.
- Watchtowers do not fire unless at least one assigned archer is physically stationed on the tower; when enemies appear (even at night), tower archers rush to their post.

## Consequences

- **Positive**: Fully consistent with `CONTEXT.md`'s rule for `ອາຊີບ` ("a villager's job comes from the building they are assigned to"), reuses the existing Inspector worker-slot UI with zero extra micromanagement, and preserves the Barracks Lv.1 → Watchtower quest progression.
- **Trade-off**: Both Watchtower (Lv.1+) and Barracks (Lv.2) can employ `archer`, with the distinction that Watchtower archers are bound to their tower while Barracks archers are mobile field troops.
