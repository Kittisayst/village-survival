import React, { useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { clearSave, getSaveStatus, loadGame } from '../../engine/SaveSystem';

/** Shown on opening the game when a save exists. A fresh game is already running underneath. */
export const StartMenu: React.FC = () => {
  const [status, setStatus] = useState(getSaveStatus);
  const [confirming, setConfirming] = useState(false);

  if (status === 'none') return null;

  const startOver = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    clearSave();
    setStatus('none');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl text-center">
        <h2 className="text-xl font-extrabold text-amber-300 mb-2">Village Survival 3D</h2>
        <p className="text-sm text-slate-300 mb-5">
          {status === 'ready'
            ? 'ມີໝູ່ບ້ານທີ່ບັນທຶກໄວ້.'
            : 'ອ່ານ save ທີ່ບັນທຶກໄວ້ບໍ່ໄດ້ (ເສຍຫາຍ ຫຼື ຄົນລະເວີຊັນ).'}
        </p>

        <div className="flex flex-col gap-3">
          {status === 'ready' && (
            <button
              onClick={() => setStatus(loadGame() ? 'none' : 'unreadable')}
              className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              ຫຼິ້ນຕໍ່
            </button>
          )}
          <button
            onClick={startOver}
            className={`py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ${
              confirming
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            {confirming ? 'ຢືນຢັນ: ລຶບ save ແລ້ວເລີ່ມໃໝ່' : 'ເລີ່ມໃໝ່'}
          </button>
        </div>
      </div>
    </div>
  );
};
