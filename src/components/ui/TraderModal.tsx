import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { RESOURCE_LAO, useRiverTraderStore } from '../../data/riverTrader';
import { EQUIPMENT_CONFIG, gearCapacity, hasGearStore, totalGearCount } from '../../data/equipment';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { useMobileLayout } from '../../hooks/useMobile';

/** Floating River Trader alert pill + barter modal when the boat is docked at the South pier. */
export const TraderModal: React.FC = () => {
  const status = useRiverTraderStore((s) => s.status);
  const offers = useRiverTraderStore((s) => s.offers);
  const modalOpen = useRiverTraderStore((s) => s.modalOpen);
  const openModal = useRiverTraderStore((s) => s.openModal);
  const closeModal = useRiverTraderStore((s) => s.closeModal);
  const executeTrade = useRiverTraderStore((s) => s.executeTrade);

  const resources = useGameStore((s) => s.resources);
  const buildings = useGameStore((s) => s.buildings);
  const gear = useGameStore((s) => s.gear);
  const hasDrawerOpen = useUIStore(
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
      s.selectedBuildType !== null
  );
  const { isCompact } = useMobileLayout();

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [modalOpen, closeModal]);

  if (status !== 'DOCKED') return null;

  const gearCap = gearCapacity(buildings);
  const gearUsed = totalGearCount(gear);
  const canStoreGear = hasGearStore(buildings) && gearUsed < gearCap;

  return (
    <>
      {/* Compact floating button: bottom-left above speed bar on desktop; top-right below chips on mobile */}
      {!modalOpen && !(isCompact && hasDrawerOpen) && (
        <button
          onClick={openModal}
          className={`fixed z-30 flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm shadow-xl border-2 border-amber-200 cursor-pointer transition animate-bounce ${
            isCompact ? '' : 'bottom-20 left-4'
          }`}
          style={
            isCompact
              ? {
                  top: 'calc(5.2rem + var(--safe-top))',
                  right: 'max(0.5rem, var(--safe-right))',
                }
              : undefined
          }
        >
          <span>⛵</span>
          <span>{isCompact ? 'ເຮືອພໍ່ຄ້າ' : 'ເຮືອພໍ່ຄ້າຈອດທ່າ • ແລກປ່ຽນ'}</span>
        </button>
      )}

      {/* Barter Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ເຮືອພໍ່ຄ້າທາງນ້ຳ"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md max-h-[88dvh] flex flex-col rounded-2xl bg-slate-900 border border-amber-500/50 shadow-2xl overflow-hidden text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-amber-900/60 to-slate-900 border-b border-slate-700/80">
              <div>
                <h2 className="text-base font-bold text-amber-300">⛵ ເຮືອພໍ່ຄ້າທາງນ້ຳ</h2>
                <p className="text-xs text-slate-300">
                  ແລກປ່ຽນຊັບພະຍາກອນໂດຍກົງ (ເຮືອຈະຈອດຢູ່ທ່າ 1 ມື້, ຢຸດແລ່ນໃນລະດູໜາວ)
                </p>
              </div>
              <button
                onClick={closeModal}
                aria-label="ປິດ"
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 flex flex-col gap-2.5 overflow-y-auto">
              {offers.map((offer) => {
                const giveInfo = RESOURCE_LAO[offer.giveResource];
                const have = Math.floor(resources[offer.giveResource] ?? 0);
                const enough = have >= offer.giveAmount;
                const needsGearRoom = Boolean(offer.receiveEquipment) && !canStoreGear;
                const canBuy = offer.stock > 0 && enough && !needsGearRoom;

                const receiveText = offer.receiveEquipment
                  ? `⚔️ ${EQUIPMENT_CONFIG[offer.receiveEquipment].nameLao}`
                  : `${RESOURCE_LAO[offer.receiveResource!].icon} ${offer.receiveAmount} ${RESOURCE_LAO[offer.receiveResource!].name}`;

                return (
                  <div
                    key={offer.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/80 border border-slate-700/70"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">
                        ຈ່າຍ: <span className={enough ? 'text-slate-100 font-semibold' : 'text-rose-400 font-semibold'}>
                          {giveInfo.icon} {offer.giveAmount} {giveInfo.name}
                        </span>{' '}
                        <span className="text-slate-500">(ມີ {have})</span>
                      </div>
                      <div className="text-sm font-bold text-emerald-300 mt-0.5">
                        ຮັບ: {receiveText}
                      </div>
                      {needsGearRoom && (
                        <div className="text-[11px] text-amber-400">ສາງເກັບເຄື່ອງເຕັມ</div>
                      )}
                    </div>

                    <button
                      disabled={!canBuy}
                      onClick={() => executeTrade(offer.id)}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        canBuy
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                          : 'bg-slate-700 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {offer.stock <= 0 ? 'ໝົດແລ້ວ' : `ແລກ (${offer.stock})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
