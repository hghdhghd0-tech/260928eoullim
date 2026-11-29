import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BookOpen, Heart, MapPin, RotateCcw, Sparkles, Swords } from 'lucide-react';
import confetti from 'canvas-confetti';
import { SCENARIO_QUESTS } from '../data/curriculumData';
import { CompetencyScore, ScenarioChoice, ConflictRecord } from '../types';
import { sound } from '../utils/sound';
import { MIND_READ_BONUS } from '../utils/scoring';
import { supportsWebGL } from '../utils/webgl';
import { portraitFor } from '../world/portraits';
import { QUEST_CAST } from '../world/quest/questCast';
import { QuestDialogue, QuestChoice, QuestLine } from '../world/quest/QuestDialogue';
import type { QuestSpeaker } from '../world/quest/QuestStage';

const QuestStage = lazy(() => import('../world/quest/QuestStage'));

interface Stage3ScenarioRPGProps {
  onComplete: (scoreBonus: Partial<CompetencyScore>, records: ConflictRecord[]) => void;
}

/*
 * 3단계 갈등 퀘스트를 게임처럼: 두 캐릭터가 마주 보고, 아래 말풍선으로 대화하며 대답을 고름.
 * 흐름: 퀘스트 제목 → 상황 → 상대의 말 → 마음 읽기 → 내 대답 고르기 → 내가 한 말 → 그러자… → 해설 카드
 * 점수 규칙은 그대로: 대답은 처음 고른 것만, 마음 읽기는 한 번에 맞히면 공감 +10
 */

type Beat = 'title' | 'situation' | 'opening' | 'mind' | 'mindDone' | 'respond' | 'mine' | 'reaction' | 'result';

const NARRATOR = '#334155';
const MIND = '#10B981';
const PICK = '#F59E0B';
const ME = '#059669';

const BG: Record<string, string> = {
  soccer: 'linear-gradient(180deg, #8FD0F2 0%, #C6E9F8 42%, #E7F5EA 100%)',
  online: 'radial-gradient(120% 90% at 50% 15%, #5B21B6 0%, #1E1B4B 55%, #0B1026 100%)',
  classroom: 'linear-gradient(180deg, #EFE3D1 0%, #F7F0E6 100%)',
  corridor: 'linear-gradient(180deg, #ECE3D5 0%, #F7F2EA 100%)',
  gym: 'linear-gradient(180deg, #E6D7C3 0%, #F5EEE3 100%)',
  chat: 'linear-gradient(180deg, #EFE3D1 0%, #F7F0E6 100%)'
};

// 위쪽 단계 표시: 0 상황, 1 마음 읽기, 2 대답, 3 해설
const STEP_OF: Record<Beat, number> = { title: 0, situation: 0, opening: 0, mind: 1, mindDone: 1, respond: 2, mine: 2, reaction: 3, result: 3 };

const unquote = (s: string) => s.trim().replace(/^["“]/, '').replace(/["”]$/, '');

const readSuit = () => {
  try {
    return localStorage.getItem('eoullim_world_suit') || '#1F2B5E';
  } catch {
    return '#1F2B5E';
  }
};

export const Stage3ScenarioRPG: React.FC<Stage3ScenarioRPGProps> = ({ onComplete }) => {
  const [questIndex, setQuestIndex] = useState<number>(0);
  const [beat, setBeat] = useState<Beat>('title');
  const [selectedChoice, setSelectedChoice] = useState<ScenarioChoice | null>(null);
  // 점수와 기록은 처음 고른 답으로 정함. 다른 답은 다시 골라 해설만 비교해 볼 수 있음
  const [firstChoice, setFirstChoice] = useState<ScenarioChoice | null>(null);
  const [tried, setTried] = useState<string[]>([]);
  const [conflictRecords, setConflictRecords] = useState<ConflictRecord[]>([]);
  // 친구 마음 읽기: 맞힌 보기 번호와 틀려서 지운 보기들. 한 번에 맞히면 공감 점수
  const [mindPick, setMindPick] = useState<number | null>(null);
  const [mindWrong, setMindWrong] = useState<number[]>([]);
  const [empathyPop, setEmpathyPop] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [suit] = useState(readSuit);
  const [accumulatedScores, setAccumulatedScores] = useState<CompetencyScore>({
    empathy: 0,
    communication: 0,
    self_regulation: 0,
    self_esteem: 0,
    conflict_resolution: 0
  });

  const quest = SCENARIO_QUESTS[questIndex];
  const cast = QUEST_CAST[quest.id] ?? QUEST_CAST.quest_soccer;
  const isLastQuest = questIndex === SCENARIO_QUESTS.length - 1;
  const questTitle = quest.title.replace(/^퀘스트\s*\d+\s*:\s*/, '');

  // 제목 카드는 잠깐 보여 주고 자동으로 넘어감
  useEffect(() => {
    if (beat !== 'title') return;
    const t = window.setTimeout(() => setBeat('situation'), 2400);
    return () => window.clearTimeout(t);
  }, [beat, questIndex]);

  const handleMindRead = (idx: number) => {
    const opt = quest.mindRead.options[idx];
    if (!opt || mindPick !== null || mindWrong.includes(idx)) return;
    if (opt.isCorrect) {
      setMindPick(idx);
      sound.playSuccess();
      if (mindWrong.length === 0) setEmpathyPop((n) => n + 1);
      setBeat('mindDone');
    } else {
      setMindWrong((prev) => [...prev, idx]);
      sound.playError();
    }
  };

  const handleSelectChoice = (id: string) => {
    const choice = quest.choices.find((c) => c.id === id);
    if (!choice) return;
    setSelectedChoice(choice);
    if (!firstChoice) setFirstChoice(choice);
    setTried((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setBeat('mine');
  };

  const showReaction = () => {
    if (!selectedChoice) return;
    setBeat('reaction');
    setPulse((n) => n + 1);
    if (selectedChoice.isBest) {
      sound.playSuccess();
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.55 }, colors: ['#10B981', '#34D399', '#FBBF24', '#F472B6'] });
    } else {
      sound.playError();
    }
  };

  const handleNextQuest = () => {
    if (!selectedChoice || !firstChoice) return;
    sound.playClick();

    const currentRecord: ConflictRecord = {
      questId: quest.id,
      questTitle: quest.title,
      category: quest.category,
      selectedChoiceText: firstChoice.text,
      isBest: firstChoice.isBest,
      explanation: firstChoice.explanation
    };

    // 점수는 퀘스트마다 처음 고른 선택지 1개만 반영 (여러 번 눌러 점수가 불어나지 않도록)
    const nextScores = { ...accumulatedScores };
    Object.entries(firstChoice.scoreBonus).forEach(([key, val]) => {
      if (val !== undefined) {
        nextScores[key as keyof CompetencyScore] = Math.max(0, (nextScores[key as keyof CompetencyScore] || 0) + val);
      }
    });
    if (mindWrong.length === 0) {
      nextScores.empathy += MIND_READ_BONUS;
    }
    setAccumulatedScores(nextScores);

    const updatedRecords = [...conflictRecords, currentRecord];
    setConflictRecords(updatedRecords);
    setSelectedChoice(null);
    setFirstChoice(null);
    setTried([]);
    setMindPick(null);
    setMindWrong([]);

    if (!isLastQuest) {
      setQuestIndex((prev) => prev + 1);
      setBeat('title');
    } else {
      sound.playLevelUp();
      confetti({ particleCount: 90, spread: 80 });
      onComplete(nextScores, updatedRecords);
    }
  };

  const tryAnother = () => {
    sound.playClick();
    setSelectedChoice(null);
    setBeat('respond');
  };

  /* ---------- 지금 말풍선에 나올 대사 ---------- */

  const dialogue = useMemo((): { line: QuestLine; choices?: QuestChoice[]; next?: () => void } | null => {
    switch (beat) {
      case 'situation':
        return { line: { speaker: '상황', tag: NARRATOR, text: quest.situation }, next: () => setBeat('opening') };
      case 'opening':
        return {
          line: { speaker: quest.opponentName, tag: cast.tag, text: unquote(quest.opponentInitialSpeech) },
          next: () => setBeat('mind')
        };
      case 'mind':
        return {
          line: {
            speaker: '마음 읽기',
            tag: MIND,
            text:
              mindWrong.length > 0
                ? '한 번 더 생각해 봐요. 말투가 아니라 [[그 말을 하게 만든 속마음]]을 찾아보세요.'
                : quest.mindRead.question
          },
          choices: quest.mindRead.options.map((o, i) => ({ id: String(i), label: o.text, state: mindWrong.includes(i) ? 'wrong' : null }))
        };
      case 'mindDone':
        return {
          line: { speaker: mindWrong.length === 0 ? '마음 읽기 성공!' : '마음을 찾았어요', tag: MIND, text: quest.mindRead.insight },
          next: () => setBeat('respond')
        };
      case 'respond':
        return {
          line: {
            speaker: '나의 선택',
            tag: PICK,
            text:
              tried.length === 0
                ? '나라면 어떻게 할까? [[나도 지키고 관계도 지키는]] 방법을 골라 보세요.'
                : '다른 대답도 골라 해설을 비교해 보세요. 점수는 [[처음 고른 대답]]으로 정해져요.'
          },
          choices: quest.choices.map((c) => ({ id: c.id, label: c.text, state: tried.includes(c.id) ? 'tried' : null }))
        };
      case 'mine':
        return selectedChoice ? { line: { speaker: '나', tag: ME, text: selectedChoice.text, avatar: portraitFor(suit) }, next: showReaction } : null;
      case 'reaction':
        return selectedChoice
          ? { line: { speaker: '그러자…', tag: selectedChoice.isBest ? '#0D9488' : '#E11D48', text: selectedChoice.reaction }, next: () => setBeat('result') }
          : null;
      default:
        return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, questIndex, mindWrong, tried, selectedChoice]);

  const speaker: QuestSpeaker = (() => {
    switch (beat) {
      case 'opening':
        return cast.opponent ? 'opponent' : 'me';
      case 'mind':
      case 'mindDone':
        return cast.mindTarget;
      case 'mine':
        return 'me';
      case 'reaction':
        return cast.friend ? 'friend' : 'opponent';
      default:
        return 'both';
    }
  })();
  const showResult = (beat === 'reaction' || beat === 'result') && selectedChoice ? { best: selectedChoice.isBest } : null;
  const lineKey = `${questIndex}-${beat}-${mindWrong.length}-${tried.length}`;

  return (
    <div className="max-w-5xl w-full mx-auto space-y-3 -mt-2 md:-mt-5">
      {/* 머리말: 무대가 한 화면에 다 들어오도록 한 줄로 */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold shrink-0">
            <Swords className="w-3.5 h-3.5" /> 전개 2 · 15분
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
            이런 상황, <span className="text-emerald-600">나는 어떻게</span> 말할까?
          </h2>
        </div>
        <ol className="hidden md:flex items-center gap-1 text-xs font-bold text-slate-400">
          {['상황 듣기', '마음 읽기', '대답 고르기', '해설 보기'].map((label, i) => {
            const active = STEP_OF[beat] === i;
            const passed = STEP_OF[beat] > i;
            return (
              <li key={label} className="flex items-center gap-1">
                {i > 0 && <span className={`w-3 h-[2px] rounded-full ${passed || active ? 'bg-emerald-300' : 'bg-slate-200'}`} />}
                <span
                  className={`px-2.5 py-1 rounded-full transition ${
                    active ? 'bg-slate-900 text-white shadow-sm' : passed ? 'text-emerald-600' : ''
                  }`}
                >
                  {i + 1}. {label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* 대화 무대 */}
      <div
        data-beat={beat}
        className="relative w-full overflow-hidden rounded-[28px] shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/[0.05] select-none"
        style={{ background: BG[cast.set], height: 'clamp(500px, calc(100svh - 236px), 860px)' }}
      >
        {supportsWebGL ? (
          <Suspense fallback={<StageLoading />}>
            <QuestStage questId={quest.id} suit={suit} speaker={speaker} result={showResult} pulse={pulse} />
          </Suspense>
        ) : (
          <FlatStage avatar={quest.opponentAvatar} />
        )}

        {/* 위쪽 표시 */}
        <div className="absolute left-3 top-3 sm:left-4 sm:top-4 z-20 flex items-center gap-2 max-w-[70%]">
          <span className="px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-black tracking-wider shadow-md backdrop-blur">
            QUEST {questIndex + 1}/{SCENARIO_QUESTS.length}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/85 backdrop-blur text-slate-700 text-xs font-bold shadow-md truncate">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">{cast.place}</span>
          </span>
        </div>
        <div className="absolute right-3 top-3 sm:right-4 sm:top-4 z-20 flex items-center gap-1.5 bg-white/85 backdrop-blur rounded-full shadow-md px-2.5 py-1.5">
          {SCENARIO_QUESTS.map((q, idx) => (
            <span
              key={q.id}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black transition ${
                idx < questIndex ? 'bg-emerald-100 text-emerald-700' : idx === questIndex ? 'bg-emerald-500 text-white ring-4 ring-emerald-500/20' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {idx + 1}
            </span>
          ))}
        </div>

        {/* 단톡방 퀘스트: 휴대폰 화면 */}
        {quest.id === 'quest_photo' && beat !== 'title' && beat !== 'situation' && (
          <PhoneChat line={unquote(quest.opponentInitialSpeech)} deleted={!!(showResult && showResult.best)} />
        )}

        {/* 마음 읽기 보너스 */}
        <AnimatePresence>
          {empathyPop > 0 && beat === 'mindDone' && (
            <motion.div
              key={`pop-${empathyPop}`}
              initial={{ opacity: 0, y: 20, scale: 0.7 }}
              animate={{ opacity: [0, 1, 1, 0], y: [20, 0, -10, -40], scale: [0.7, 1.1, 1, 1] }}
              transition={{ duration: 1.9, times: [0, 0.15, 0.7, 1] }}
              className="absolute left-1/2 top-[22%] -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-emerald-500 text-white font-black text-lg shadow-xl shadow-emerald-500/40 flex items-center gap-1.5"
            >
              <Heart className="w-5 h-5" fill="currentColor" /> 공감 +{MIND_READ_BONUS}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 퀘스트 제목 카드 */}
        <AnimatePresence>
          {beat === 'title' && (
            <motion.button
              type="button"
              key={`title-${questIndex}`}
              onClick={() => setBeat('situation')}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px]"
              aria-label="퀘스트 시작"
            >
              <motion.div
                initial={{ y: 26, scale: 0.92, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 22, delay: 0.05 }}
                className="text-center px-6"
              >
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-900 text-xs font-black tracking-[0.2em] shadow-lg">
                  <Sparkles className="w-3.5 h-3.5" /> QUEST {questIndex + 1}
                </div>
                <h3 className="mt-3 text-3xl sm:text-[42px] leading-tight font-black text-white tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]">
                  {questTitle}
                </h3>
                <div className="mt-3 flex items-center justify-center gap-2 text-white/85 text-sm font-bold">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 ring-1 ring-white/25">{quest.category}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 ring-1 ring-white/25">교과 연계 {quest.subjectTag}</span>
                </div>
                <motion.div
                  className="mx-auto mt-5 h-1 rounded-full bg-white/25 overflow-hidden w-40"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  <motion.div className="h-full bg-amber-400" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 2.3, ease: 'linear' }} />
                </motion.div>
              </motion.div>
            </motion.button>
          )}
        </AnimatePresence>

        {/* 아래 말풍선 */}
        {dialogue && (
          <QuestDialogue
            line={dialogue.line}
            lineKey={lineKey}
            choices={dialogue.choices}
            onNext={dialogue.next}
            onChoose={beat === 'mind' ? (id) => handleMindRead(Number(id)) : beat === 'respond' ? handleSelectChoice : undefined}
          />
        )}

        {/* 해설 카드 */}
        <AnimatePresence>
          {beat === 'result' && selectedChoice && (
            <motion.div
              key={`result-${selectedChoice.id}`}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ type: 'spring', stiffness: 340, damping: 30 }}
              className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6 sm:pb-5 flex justify-center"
            >
              <div className="relative w-full max-w-[880px] rounded-[30px] bg-[#FFFBF2]/[0.97] backdrop-blur-sm shadow-[0_22px_60px_-14px_rgba(60,40,10,0.45)] ring-1 ring-amber-900/5 px-5 pt-8 pb-5 sm:px-8">
                <motion.span
                  initial={{ scale: 1.8, rotate: -18, opacity: 0 }}
                  animate={{ scale: 1, rotate: -6, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.1 }}
                  className={`absolute -top-5 left-6 px-4 py-1.5 rounded-xl text-white font-black text-base shadow-lg ${
                    selectedChoice.isBest ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-amber-500 shadow-amber-500/30'
                  }`}
                >
                  {selectedChoice.isBest ? '지혜로운 선택!' : '다시 생각해 볼까요?'}
                </motion.span>
                <span className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-white text-slate-700 text-xs font-bold shadow ring-1 ring-slate-900/5">
                  {selectedChoice.opponentState}
                </span>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-amber-700 tracking-wider">왜 그럴까요?</p>
                    <p className="mt-0.5 text-[16px] sm:text-[17px] leading-relaxed font-semibold text-slate-800">{selectedChoice.explanation}</p>
                  </div>
                </div>
                {firstChoice && !firstChoice.isBest && (
                  <p className="mt-3 text-[13px] text-slate-500 bg-white/70 rounded-xl px-3 py-2">
                    점수는 <strong className="text-slate-800">처음 고른 대답</strong>으로 정해져요. 다른 대답도 골라 해설을 비교해 보세요.
                  </p>
                )}
                <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                  {tried.length < quest.choices.length && (
                    <button
                      type="button"
                      onClick={tryAnother}
                      className="h-12 px-5 rounded-2xl bg-white text-slate-700 font-bold shadow ring-1 ring-slate-900/[0.06] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" /> 다른 대답도 해 보기
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNextQuest}
                    className="h-12 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black shadow-lg shadow-emerald-500/30 inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    {isLastQuest ? '모든 퀘스트 완료! 다음 스테이지로' : '다음 퀘스트로'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="text-center text-xs text-slate-400">말풍선을 누르면 다음 대사로 넘어가요. 대답 카드는 눌러서 골라요.</p>
    </div>
  );
};

/* ---------- 불러오는 동안 ---------- */

const StageLoading: React.FC = () => (
  <div className="absolute inset-0 flex items-center justify-center">
    <span className="px-4 py-2 rounded-full bg-white/80 text-slate-600 text-sm font-bold shadow">장면 준비 중…</span>
  </div>
);

/* ---------- 3D가 안 되는 기기: 그림 대신 큰 이모지 ---------- */

const FlatStage: React.FC<{ avatar: string }> = ({ avatar }) => (
  <div className="absolute inset-x-0 top-[14%] flex items-end justify-center gap-16">
    <div className="flex flex-col items-center gap-2">
      <span className="w-28 h-28 rounded-[32px] bg-white/80 shadow-lg flex items-center justify-center text-6xl">🙂</span>
      <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-sm font-black">나</span>
    </div>
    <div className="flex flex-col items-center gap-2">
      <span className="w-28 h-28 rounded-[32px] bg-white/80 shadow-lg flex items-center justify-center text-6xl">{avatar}</span>
      <span className="px-3 py-1 rounded-full bg-slate-700 text-white text-sm font-black">상대</span>
    </div>
  </div>
);

/* ---------- 단톡방 휴대폰 화면 ---------- */

const PhoneChat: React.FC<{ line: string; deleted: boolean }> = ({ line, deleted }) => (
  <motion.div
    initial={{ opacity: 0, x: 30, rotate: 6 }}
    animate={{ opacity: 1, x: 0, rotate: 3 }}
    transition={{ type: 'spring', stiffness: 260, damping: 22 }}
    className="absolute right-4 top-[60px] z-20 w-[200px] sm:w-[220px] rounded-[30px] bg-slate-900 p-2 shadow-2xl shadow-slate-900/40 pointer-events-none"
  >
    <div className="rounded-[24px] bg-[#B8CCE0] overflow-hidden">
      <div className="px-3 py-2 bg-white/70 text-[11px] font-black text-slate-800 flex justify-between">
        <span>1학년 3반 단톡방</span>
        <span className="text-slate-500">28</span>
      </div>
      <div className="p-2.5 space-y-1.5 text-[11px] font-semibold">
        <div className="w-[70%] rounded-xl bg-white p-1.5">
          <div className={`h-12 rounded-lg flex items-center justify-center text-[10px] font-bold ${deleted ? 'bg-slate-100 text-slate-400' : 'bg-slate-300 text-slate-600 blur-[0.5px]'}`}>
            {deleted ? '삭제된 사진입니다' : '📷 넘어지는 사진'}
          </div>
        </div>
        <div className="w-fit max-w-[85%] rounded-xl bg-white px-2 py-1 text-slate-700">ㅋㅋㅋㅋㅋ</div>
        <div className="w-fit max-w-[85%] rounded-xl bg-white px-2 py-1 text-slate-700">표정 봐 ㅋㅋㅋ</div>
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="w-fit max-w-[92%] rounded-xl bg-white px-2 py-1 text-slate-800 ring-2 ring-rose-300"
        >
          {line}
        </motion.div>
        {deleted && <div className="w-fit ml-auto max-w-[85%] rounded-xl bg-amber-200 px-2 py-1 text-slate-800">미안, 지울게</div>}
      </div>
    </div>
  </motion.div>
);
