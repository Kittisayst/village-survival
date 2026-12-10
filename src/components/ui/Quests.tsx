import React, { useEffect } from 'react';
import { ChevronDown, ChevronUp, ScrollText, X } from 'lucide-react';
import { pausesTime } from '../../data/guide';
import { currentQuest, Quest, questsForMap } from '../../data/quests';
import { GuideDirector } from './GuideDirector';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { useMobileLayout } from '../../hooks/useMobile';
import { useDrawerClass } from './panelStyles';

const CHECK_MS = 500;

/** Marks quests complete and announces each one once. */
const useQuestTracking = () => {
  useEffect(() => {
    // The first pass records what a loaded village already has, without fanfare
    let announce = false;
    const check = () => {
      const state = useGameStore.getState();
      const newly = questsForMap(state.mapId).filter(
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
  const mapId = useGameStore((s) => s.mapId);
  const paused = useGameStore((s) => s.gameSpeed === 0);
  const toggleQuests = useUIStore((s) => s.toggleQuests);
  const guide = useUIStore((s) => s.guide);
  const acknowledged = useUIStore((s) => s.acknowledgedQuest);
  const acknowledge = useUIStore((s) => s.acknowledgeQuest);
  const setGuideEnabled = useUIStore((s) => s.setGuideEnabled);
  const collapsed = useUIStore((s) => s.questTrackerCollapsed);
  const toggleCollapsed = useUIStore((s) => s.toggleQuestTracker);
  const { isCompact } = useMobileLayout();
  const hidden = useUIStore(
    (s) =>
      s.isJobPanelOpen ||
      s.isQuestOpen ||
      (isCompact &&
        (s.isBuildOpen ||
          s.isBuildingsPanelOpen ||
          s.isVoicesOpen ||
          s.isChronicleOpen ||
          s.selectedBuildType !== null ||
          s.selectedBuildingId !== null ||
          s.selectedVillagerId !== null ||
          s.selectedEnemyId !== null ||
          s.selectedNatureId !== null))
  );
  const activeQuests = questsForMap(mapId);
  const doneCount = activeQuests.filter((q) => done.includes(q.id)).length;
  const quest = currentQuest(done, mapId);
  if (!quest || hidden) return null;

  const steps = guide?.questId === quest.id ? guide : null;
  const guided = !!steps && pausesTime(quest.id);
  const mustRead = guided && !steps.action && steps.needsAck && acknowledged !== quest.id;

  // Compact corner pill when the player hides the quest card (auto-expands only for blocking tutorial ack)
  if (collapsed && !mustRead) {
    return (
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-label={`ສະແດງພາລະກິດ (${doneCount + 1}/${activeQuests.length})`}
        title="ສະແດງພາລະກິດ"
        className={
          isCompact
            ? 'fixed left-2 top-[calc(5.5rem+var(--safe-top))] z-10 min-h-10 px-3 py-2 rounded-full bg-slate-950/85 backdrop-blur-md border border-amber-400/55 shadow-lg flex items-center gap-1.5 text-xs text-amber-200 cursor-pointer hover:bg-slate-900 active:scale-95 transition'
            : 'fixed left-4 top-4 z-10 min-h-10 px-3.5 py-2 rounded-full bg-slate-950/85 backdrop-blur-md border border-amber-400/55 shadow-lg flex items-center gap-2 text-xs text-amber-200 cursor-pointer hover:bg-slate-900 active:scale-95 transition'
        }
      >
        <ScrollText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="font-semibold tabular-nums">
          {doneCount + 1}/{activeQuests.length}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" />
      </button>
    );
  }

  return (
    <section
      aria-live="polite"
      className={
        isCompact
          ? 'fixed left-2 top-[calc(5.5rem+var(--safe-top))] z-10 w-[min(16.5rem,74vw)] bg-slate-950/88 backdrop-blur-md border border-white/12 border-l-4 border-l-amber-400 rounded-r-xl px-2.5 py-2 text-white space-y-2 shadow-xl'
          : 'fixed left-4 top-4 z-10 w-72 bg-slate-950/88 backdrop-blur-md border border-white/12 border-l-4 border-l-amber-400 rounded-r-xl px-3 py-2 text-white space-y-2 shadow-xl'
      }
    >
      <div className="flex items-start gap-1.5">
        <button onClick={toggleQuests} className="flex-1 min-w-0 text-left cursor-pointer">
          <span className="block text-xs text-amber-300">
            ພາລະກິດ {doneCount + 1}/{activeQuests.length}
            {guided && paused && ' • ⏸ ເວລາຢຸດລໍທ່ານ'}
          </span>
          <span className="block text-sm font-semibold">
            {quest.title}
            <Progress quest={quest} />
          </span>
          {!steps && <span className="block text-xs text-slate-300">{quest.hint}</span>}
        </button>

        {!mustRead && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="ເຊື່ອງພາລະກິດ"
            title="ເຊື່ອງພາລະກິດ"
            className="w-10 h-10 -mt-1 -mr-1 shrink-0 flex items-center justify-center rounded-xl bg-white/8 text-slate-300 hover:text-white hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        )}
      </div>

      {steps && (
        <ol className="space-y-1">
          {steps.steps.map((text, i) => (
            <li
              key={text}
              aria-current={i === steps.current ? 'step' : undefined}
              className={`flex gap-2 text-xs ${
                i === steps.current
                  ? 'text-amber-100 font-semibold'
                  : i < steps.current
                  ? 'text-slate-500 line-through'
                  : 'text-slate-400'
              }`}
            >
              <span className="tabular-nums">{i + 1}.</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      )}

      {mustRead && (
        <button
          onClick={() => acknowledge(quest.id)}
          className="guide-glow mt-1 w-full min-h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-900 text-sm font-bold cursor-pointer"
        >
          ເຂົ້າໃຈແລ້ວ
        </button>
      )}

      {guided && (
        <button
          onClick={() => setGuideEnabled(false)}
          className="block ml-auto pt-0.5 text-xs text-slate-400 underline hover:text-white cursor-pointer"
        >
          ຂ້າມການແນະນຳ
        </button>
      )}
    </section>
  );
};

const QuestPanel: React.FC = () => {
  const open = useUIStore((s) => s.isQuestOpen);
  const toggleQuests = useUIStore((s) => s.toggleQuests);
  const done = useGameStore((s) => s.questsDone);
  const mapId = useGameStore((s) => s.mapId);
  const drawerClass = useDrawerClass();
  if (!open) return null;
  const activeQuests = questsForMap(mapId);
  const doneCount = activeQuests.filter((q) => done.includes(q.id)).length;
  const current = currentQuest(done, mapId);

  return (
    <aside
      aria-label="ພາລະກິດ"
      className={`${drawerClass} flex flex-col bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-white overflow-hidden`}
    >
      <header className="flex items-center justify-between px-3 py-2 border-b-2 border-white/60">
        <ScrollText className="w-5 h-5" />
        <h2 className="text-lg font-light">
          ພາລະກິດ {doneCount}/{activeQuests.length}
        </h2>
        <button
          onClick={toggleQuests}
          aria-label="ປິດ"
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {!current && (
        <p className="p-4 text-center text-sm text-emerald-300">ເຮັດພາລະກິດຄົບທັງໝົດແລ້ວ!</p>
      )}

      {/* Finished quests drop off; the numbers keep their place in the whole path */}
      <ol className="overflow-y-auto p-2 space-y-1.5">
        {activeQuests
          .map((q, i) => ({ q, i }))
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
      <GuideDirector />
      <QuestTracker />
      <QuestPanel />
    </>
  );
};
