import React, { useEffect } from 'react';
import { ScrollText, X } from 'lucide-react';
import { currentQuest, Quest, QUESTS } from '../../data/quests';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';

const CHECK_MS = 500;

/** Marks quests complete and announces each one once. */
const useQuestTracking = () => {
  useEffect(() => {
    // The first pass records what a loaded village already has, without fanfare
    let announce = false;
    const check = () => {
      const state = useGameStore.getState();
      const newly = QUESTS.filter(
        (q) => !state.questsDone.includes(q.id) && q.progress(state) >= q.goal
      );
      if (newly.length > 0) {
        useGameStore.setState({ questsDone: [...state.questsDone, ...newly.map((q) => q.id)] });
        if (announce) {
          newly.forEach((q) =>
            useUIStore.getState().showNotification(`✅ ພາລະກິດສຳເລັດ: ${q.title}`)
          );
        }
      }
      announce = true;
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    return () => window.clearInterval(timer);
  }, []);
};

const Progress: React.FC<{ quest: Quest }> = ({ quest }) => {
  const value = useGameStore((s) => Math.min(quest.goal, Math.floor(quest.progress(s))));
  if (quest.goal === 1) return null;
  return (
    <span className="tabular-nums text-amber-200">
      {' '}
      {value}/{quest.goal}
    </span>
  );
};

/** The next thing to do, always on screen so a new player is never lost. */
const QuestTracker: React.FC = () => {
  const done = useGameStore((s) => s.questsDone);
  const toggleQuests = useUIStore((s) => s.toggleQuests);
  const hidden = useUIStore(
    (s) => s.isJobPanelOpen || s.isQuestOpen || s.selectedBuildType !== null
  );
  const quest = currentQuest(done);
  if (!quest || hidden) return null;

  return (
    <button
      onClick={toggleQuests}
      aria-live="polite"
      className="fixed left-4 top-4 z-10 w-72 text-left bg-slate-950/75 border-l-4 border-amber-400 rounded-r-lg px-3 py-2 text-white cursor-pointer hover:bg-slate-900/90"
    >
      <span className="block text-xs text-amber-300">
        ພາລະກິດ {done.length + 1}/{QUESTS.length}
      </span>
      <span className="block text-sm font-semibold">
        {quest.title}
        <Progress quest={quest} />
      </span>
      <span className="block text-xs text-slate-300">{quest.hint}</span>
    </button>
  );
};

const QuestPanel: React.FC = () => {
  const open = useUIStore((s) => s.isQuestOpen);
  const toggleQuests = useUIStore((s) => s.toggleQuests);
  const done = useGameStore((s) => s.questsDone);
  if (!open) return null;
  const current = currentQuest(done);

  return (
    <aside
      aria-label="ພາລະກິດ"
      className="fixed right-32 top-3 bottom-28 z-20 w-80 flex flex-col bg-slate-950/90 border border-white/15 rounded-xl shadow-2xl text-white"
    >
      <header className="flex items-center justify-between px-3 py-2 border-b-2 border-white/60">
        <ScrollText className="w-5 h-5" />
        <h2 className="text-lg font-light">
          ພາລະກິດ {done.length}/{QUESTS.length}
        </h2>
        <button
          onClick={toggleQuests}
          aria-label="ປິດ"
          className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      {!current && (
        <p className="p-4 text-center text-sm text-emerald-300">ເຮັດພາລະກິດຄົບທັງໝົດແລ້ວ!</p>
      )}

      {/* Finished quests drop off; the numbers keep their place in the whole path */}
      <ol className="overflow-y-auto p-2 space-y-1.5">
        {QUESTS.map((q, i) => ({ q, i }))
          .filter(({ q }) => !done.includes(q.id))
          .map(({ q, i }) => {
          const active = q.id === current?.id;
          return (
            <li
              key={q.id}
              aria-current={active ? 'step' : undefined}
              className={`flex gap-2 p-2 rounded-lg ${
                active ? 'bg-amber-500/20 border border-amber-400' : 'bg-white/5'
              }`}
            >
              <span className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs border border-white/40">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm">
                  {q.title}
                  <Progress quest={q} />
                </span>
                <span className="block text-xs text-slate-300">{q.hint}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
};

export const Quests: React.FC = () => {
  useQuestTracking();
  return (
    <>
      <QuestTracker />
      <QuestPanel />
    </>
  );
};
