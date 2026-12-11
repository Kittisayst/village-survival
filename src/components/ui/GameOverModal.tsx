import React from 'react';
import { Trophy, Skull, RotateCcw, Infinity as InfinityIcon } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { clearSave } from '../../engine/SaveSystem';

export const GameOverModal: React.FC = () => {
  const gameStatus = useGameStore((s) => s.gameStatus);
  if (gameStatus !== 'gameover' && gameStatus !== 'victory') return null;
  return <GameOverModalContent gameStatus={gameStatus} />;
};

const GameOverModalContent: React.FC<{ gameStatus: 'gameover' | 'victory' }> = ({ gameStatus }) => {
  const gameOverReason = useGameStore((s) => s.gameOverReason);
  const year = useGameStore((s) => s.year);
  const day = useGameStore((s) => s.day);
  const villagers = useGameStore((s) => s.villagers);
  const enemiesKilled = useGameStore((s) => s.enemiesKilled);
  const altarCharged = useGameStore((s) => s.altarCharged);
  const initNewGame = useGameStore((s) => s.initNewGame);
  const continueEndlessMode = useGameStore((s) => s.continueEndlessMode);

  const isVictory = gameStatus === 'victory';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'ໄຊຊະນະ' : 'ຈົບເກມ'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-3xl p-5 sm:p-6 shadow-2xl text-center">
        <div
          className={`w-16 h-16 mx-auto mb-4 rounded-2xl flex items-center justify-center ${
            isVictory
              ? 'bg-amber-500/20 border border-amber-400 text-amber-300'
              : 'bg-rose-500/20 border border-rose-500 text-rose-400'
          }`}
        >
          {isVictory ? <Trophy className="w-9 h-9" /> : <Skull className="w-9 h-9" />}
        </div>

        <h2
          className={`text-2xl font-extrabold mb-2 ${
            isVictory ? 'text-amber-300' : 'text-rose-400'
          }`}
        >
          {isVictory ? '🎉 ໄຊຊະນະ! ໝູ່ບ້ານຢູ່ລອດປອດໄພ!' : '💀 ເກມຈົບລົງແລ້ວ (Game Over)'}
        </h2>

        <p className="text-sm text-slate-300 mb-5 leading-relaxed">
          {isVictory
            ? altarCharged
              ? 'ທ່ານບັນຈຸ 💎 ຫີນສັກສິດຄົບ 3 ກ້ອນລົງ ⛩️ ທາດສັກສິດບູຮານ ແລະ ປາບຫົວໜ້າໂຈນປ່າໄດ້ສຳເລັດ!'
              : 'ທ່ານນຳພາໝູ່ບ້ານຜ່ານພົ້ນ 3 ປີ, ອັບເກດສາງກາງເປັນ Lv.3 ແລະ ປາບຫົວໜ້າໂຈນປ່າໄດ້ສຳເລັດ!'
            : gameOverReason || 'ໝູ່ບ້ານຂອງທ່ານບໍ່ສາມາດຕ້ານທານໄພຄຸກຄາມໄດ້.'}
        </p>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2.5 bg-slate-800/70 p-3.5 rounded-2xl mb-6 text-xs">
          <div>
            <div className="text-slate-400">ໄລຍະເວລາ</div>
            <div className="font-bold text-sm text-slate-100 mt-0.5">
              ປີທີ {year} • ມື້ {day}
            </div>
          </div>
          <div>
            <div className="text-slate-400">ປະຊາກອນເຫຼືອ</div>
            <div className="font-bold text-sm text-emerald-300 mt-0.5">
              {villagers.length} ຄົນ
            </div>
          </div>
          <div>
            <div className="text-slate-400">ສັດຕູທີ່ປາບໄດ້</div>
            <div className="font-bold text-sm text-amber-300 mt-0.5">
              {enemiesKilled} ໂຕ
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          {isVictory && (
            <button
              autoFocus
              onClick={continueEndlessMode}
              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
            >
              <InfinityIcon className="w-4 h-4" />
              ຫຼິ້ນຕໍ່ໂໝດ Endless Mode
            </button>
          )}

          <button
            autoFocus={!isVictory}
            onClick={() => {
              clearSave();
              initNewGame();
            }}
            className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            ເລີ່ມເກມໃໝ່
          </button>
        </div>
      </div>
    </div>
  );
};
