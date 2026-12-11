import React, { useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Minimize2, Swords } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { GRID_HEIGHT, GRID_WIDTH } from '../../engine/GridManager';
import { getInnerRiverSpan } from '../../data/maps';
import { isVillageCenter } from '../../data/buildingsConfig';
import { focusCameraAt, getLiveCameraTarget } from '../../engine/gameFeel';
import { useMobileLayout } from '../../hooks/useMobile';

const MAP_W = GRID_WIDTH * 2; // 208 px (exact 2:1 aspect matching 104x50 world)
const MAP_H = GRID_HEIGHT * 2; // 100 px

const SEASON_BG = {
  spring: '#365824',
  summer: '#2f521e',
  autumn: '#6d4e24',
  winter: '#9fb2c6',
} as const;

/**
 * Interactive RTS Minimap + pulsing "Jump to Raid" shortcut.
 * - Desktop: open by default at bottom-right (collapsible).
 * - Mobile: collapsed by default into a compact 🗺️ button with blinking red threat dot.
 */
export const Minimap: React.FC = () => {
  const { isCompact } = useMobileLayout();
  const [expanded, setExpanded] = useState<boolean>(() => !isCompact);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);

  const enemyCount = useGameStore((s) => s.enemies.length);
  const hasOverlay = useUIStore(
    (s) =>
      s.isBuildOpen ||
      s.isQuestOpen ||
      s.isJobPanelOpen ||
      s.isBuildingsPanelOpen ||
      s.isVoicesOpen ||
      s.isChronicleOpen ||
      s.selectedBuildingId !== null ||
      s.selectedVillagerId !== null ||
      s.selectedNatureId !== null ||
      s.selectedEnemyId !== null ||
      s.selectedBuildType !== null ||
      s.roadBrush !== null ||
      s.menu !== null
  );

  // Sync default open/collapsed state if viewport crosses compact breakpoint
  useEffect(() => {
    setExpanded(!isCompact);
  }, [isCompact]);

  // Repaint the lightweight 208x100 minimap canvas at 4 Hz while expanded
  useEffect(() => {
    if (!expanded || hasOverlay) return;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = useGameStore.getState();
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.01);

      // 1. Seasonal meadow ground
      ctx.fillStyle = SEASON_BG[s.season];
      ctx.fillRect(0, 0, MAP_W, MAP_H);

      // 2. South main river rim + twin_banks dividing river
      ctx.fillStyle = s.season === 'winter' ? '#6b8eb3' : '#1d6fa5';
      ctx.fillRect(0, MAP_H - 4, MAP_W, 4);
      if (s.mapId === 'twin_banks') {
        for (let gz = 0; gz < GRID_HEIGHT; gz++) {
          const [minX, maxX] = getInnerRiverSpan(gz);
          ctx.fillRect(minX * 2, gz * 2, (maxX - minX + 1) * 2, 2);
        }
      }

      // 3. Nature nodes (subtle forest & mineral deposits)
      for (const n of s.natureNodes) {
        if (n.type === 'tree') {
          ctx.fillStyle = s.season === 'winter' ? 'rgba(226,232,240,0.45)' : 'rgba(20,58,24,0.6)';
          ctx.fillRect(n.gridX * 2, n.gridZ * 2, 2, 2);
        } else if (n.infinite) {
          ctx.fillStyle =
            n.type === 'iron_ore' ? '#38bdf8' : n.type === 'coal_ore' ? '#1e293b' : '#cbd5e1';
          const [nw, nd] = n.size ?? [2, 2];
          ctx.fillRect(n.gridX * 2, n.gridZ * 2, nw * 2, nd * 2);
        }
      }

      // 4. Roads
      ctx.fillStyle = 'rgba(214, 196, 165, 0.72)';
      for (const key of Object.keys(s.roads)) {
        const comma = key.indexOf(',');
        const gx = Number(key.slice(0, comma));
        const gz = Number(key.slice(comma + 1));
        ctx.fillRect(gx * 2, gz * 2, 2, 2);
      }

      // 5. Buildings
      for (const b of s.buildings) {
        if (isVillageCenter(b)) ctx.fillStyle = '#fbbf24';
        else if (b.type === 'bridge') ctx.fillStyle = '#d97706';
        else if (b.type === 'wall' || b.type === 'gate') ctx.fillStyle = '#94a3b8';
        else if (!b.isConstructed) ctx.fillStyle = '#7dd3fc';
        else ctx.fillStyle = '#fde68a';
        ctx.fillRect(b.gridX * 2, b.gridZ * 2, Math.max(2, b.size[0] * 2), Math.max(2, b.size[1] * 2));
      }

      // 6. Rally points A & B
      const drawFlag = (pt: [number, number] | null, color: string) => {
        if (!pt) return;
        const px = (pt[0] + GRID_WIDTH / 2) * 2;
        const py = (pt[1] + GRID_HEIGHT / 2) * 2;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.stroke();
      };
      drawFlag(s.rallyPoint, '#f43f5e');
      drawFlag(s.rallyPointB, '#38bdf8');

      // 7. Villagers
      ctx.fillStyle = '#34d399';
      for (const v of s.villagers) {
        if (v.onExpeditionId) continue;
        const px = (v.x + GRID_WIDTH / 2) * 2;
        const py = (v.z + GRID_HEIGHT / 2) * 2;
        ctx.fillRect(px - 1, py - 1, 2.2, 2.2);
      }

      // 8. Enemies (pulsing crimson alert dots)
      for (const e of s.enemies) {
        const px = (e.x + GRID_WIDTH / 2) * 2;
        const py = (e.z + GRID_HEIGHT / 2) * 2;
        ctx.fillStyle = `rgba(244, 63, 94, ${0.4 + pulse * 0.5})`;
        ctx.beginPath();
        ctx.arc(px, py, e.isBoss ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fecdd3';
        ctx.fillRect(px - 1, py - 1, 2.4, 2.4);
      }

      // 9. Live camera viewport frame
      const [camX, camZ] = getLiveCameraTarget();
      const cx = (camX + GRID_WIDTH / 2) * 2;
      const cy = (camZ + GRID_HEIGHT / 2) * 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(cx - 18, cy - 11, 36, 22);
    };

    draw();
    const id = window.setInterval(draw, 250);
    return () => window.clearInterval(id);
  }, [expanded, hasOverlay]);

  if (hasOverlay) return null;

  const glideToClientPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const worldX = (nx - 0.5) * GRID_WIDTH;
    const worldZ = (ny - 0.5) * GRID_HEIGHT;
    focusCameraAt(worldX, worldZ);
  };

  const jumpToNearestEnemy = () => {
    const enemies = useGameStore.getState().enemies;
    if (enemies.length === 0) return;
    const target = enemies.find((e) => e.isBoss) ?? enemies[0];
    focusCameraAt(target.x, target.z);
  };

  return (
    <div
      className="fixed z-20 flex flex-col items-end gap-1.5 pointer-events-none"
      style={{
        right: isCompact ? 'max(0.5rem, var(--safe-right))' : '1rem',
        bottom: isCompact ? 'calc(4.4rem + var(--safe-bottom))' : '5.25rem',
      }}
    >
      {/* Pulsing Raid Jump Button whenever enemies are on the map */}
      {enemyCount > 0 && (
        <button
          type="button"
          onClick={jumpToNearestEnemy}
          className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-600/95 hover:bg-rose-500 text-white text-xs font-bold shadow-xl border border-rose-300/70 cursor-pointer animate-pulse active:scale-95 transition"
        >
          <Swords className="w-3.5 h-3.5" />
          <span>ສັດຕູ {enemyCount} • ໄປຈຸດປະທະ</span>
        </button>
      )}

      {expanded ? (
        <div className="pointer-events-auto rounded-xl bg-slate-950/90 backdrop-blur-md border border-white/20 p-1.5 shadow-2xl">
          <div className="flex items-center justify-between gap-2 px-1 pb-1 text-[10px] text-slate-300">
            <span className="font-semibold flex items-center gap-1">
              <MapIcon className="w-3 h-3 text-amber-300" />
              <span>ແຜນທີ່ນ້ອຍ</span>
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="ຫຍໍ້ແຜນທີ່"
              title="ຫຍໍ້ແຜນທີ່"
              className="p-0.5 rounded hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={MAP_W}
            height={MAP_H}
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = true;
              glideToClientPoint(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              glideToClientPoint(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerLeave={() => {
              draggingRef.current = false;
            }}
            className="block w-[188px] sm:w-[208px] h-[90px] sm:h-[100px] rounded-lg border border-white/15 cursor-crosshair touch-none"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="ເປີດແຜນທີ່ນ້ອຍ"
          title="ເປີດແຜນທີ່ນ້ອຍ"
          className="pointer-events-auto relative w-11 h-11 rounded-xl bg-slate-950/88 hover:bg-slate-800 border border-white/25 text-amber-200 flex items-center justify-center shadow-xl cursor-pointer active:scale-95 transition"
        >
          <MapIcon className="w-5 h-5" />
          {enemyCount > 0 && (
            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-500 border border-white animate-ping" />
          )}
        </button>
      )}
    </div>
  );
};
