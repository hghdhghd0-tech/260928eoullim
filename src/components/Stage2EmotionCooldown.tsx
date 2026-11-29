import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BookOpen, Check, Heart, MapPin, ShieldAlert, Sparkles, Wind } from 'lucide-react';
import confetti from 'canvas-confetti';
import { sound } from '../utils/sound';
import { supportsWebGL } from '../utils/webgl';
import { SPEAKERS } from '../world/data';
import { portraitFor } from '../world/portraits';
import { QUEST_CAST } from '../world/quest/questCast';
import { QuestDialogue, QuestChoice, QuestLine } from '../world/quest/QuestDialogue';
import type { QuestSpeaker } from '../world/quest/QuestStage';

const QuestStage = lazy(() => import('../world/quest/QuestStage'));

interface Stage2EmotionCooldownProps {
  // 입체 운동장 탁마관 매트에서 도윤이와 6초 호흡 2회를 이미 마쳤으면 true
  preBreathed?: boolean;
  onComplete: (scoreGain: number) => void;
  onOpenJournal?: () => void;
}

const EMOTION_VOCAB_QUIZZES = [
  {
    id: 1,
    situation: '나만 빼고 반 친구들이 주말에 모여서 논 걸 월요일에 알았을 때 ("아, 진짜 너무하네")',
    options: [
      { text: '소외감과 서운함 (나도 같이 어울리고 싶었는데 외로움)', isCorrect: true },
      { text: '적개심 (친구들에게 앙갚음하고 싶은 마음)', isCorrect: false },
      { text: '무관심 (아무 감정도 없음)', isCorrect: false }
    ],
    hint: '치미는 화 밑에는 "나도 친구들과 함께하고 싶었는데 빠졌다"는 서운함이 숨어 있습니다. 화를 내기 전에 그 마음을 먼저 알아차려 보세요.'
  },
  {
    id: 2,
    situation: '수업 시간에 발표하다가 목소리가 갈라져서 교실이 웃음바다가 됐을 때 ("아, 진짜 창피해")',
    options: [
      { text: '부끄러움과 무안함 (실수해서 민망하고 당황스러움)', isCorrect: true },
      { text: '반 친구들을 향한 미움', isCorrect: false },
      { text: '희열과 쾌감', isCorrect: false }
    ],
    hint: '실수했을 때 욱하는 것은 부끄러운 마음을 들키고 싶지 않아서 나오는 반응입니다. 부끄러움은 누구나 느끼는 자연스러운 감정이에요.'
  },
  {
    id: 3,
    situation: '친구가 내가 갖고 싶던 축구화를 신고 와서 자랑할 때 ("아, 왜 저래")',
    options: [
      { text: '부러움과 질투 (나도 갖고 싶은데 못 가져서 생기는 샘)', isCorrect: true },
      { text: '정의감 (부정한 행위를 단죄하고 싶은 마음)', isCorrect: false },
      { text: '안도감 (친구 덕분에 행복함)', isCorrect: false }
    ],
    hint: '상대의 자랑이 거슬리는 이유는 내 안의 부러움 때문입니다. "나도 갖고 싶었어"라고 인정하면 마음이 훨씬 가벼워집니다.'
  }
];

const QUIZ_CAST = ['cool_q1', 'cool_q2', 'cool_q3'];
const BREATH_SCORE = 30;
const QUIZ_SCORE = 10;

/*
 * 2단계 감정조절을 대화로: 탁마관 매트에서 김진균 선생님과 6초 숨 고르기 → 장면마다 "아 화나!" 속 진짜 감정 찾기 3개
 * 점수 규칙은 그대로: 호흡 +30, 퀴즈는 처음에 맞힌 문제마다 +10
 */

type Beat =
  | 'title'
  | 'intro1'
  | 'intro2'
  | 'pre'
  | 'breathIntro'
  | 'breathing'
  | 'breathDone'
  | 'quizIntro'
  | 'qSit'
  | 'qMine'
  | 'qAsk'
  | 'qHint'
  | 'wrap'
  | 'result';

type BreathPhase = 'idle' | 'inhale' | 'hold' | 'exhale';
interface BreathState {
  phase: BreathPhase;
  sec: number;
  count: number;
}

const COACH = SPEAKERS.coach;
const NARRATOR = '#334155';
const ME = '#059669';
const ASK = '#F59E0B';
const HINT = '#10B981';

// 위쪽 단계 표시: 0 숨 고르기, 1 진짜 감정 찾기, 2 정리
const STEP_OF: Record<Beat, number> = {
  title: 0,
  intro1: 0,
  intro2: 0,
  pre: 0,
  breathIntro: 0,
  breathing: 0,
  breathDone: 0,
  quizIntro: 1,
  qSit: 1,
  qMine: 1,
  qAsk: 1,
  qHint: 1,
  wrap: 2,
  result: 2
};

const BG: Record<string, string> = {
  gym: 'linear-gradient(180deg, #E6D7C3 0%, #F5EEE3 100%)',
  classroom: 'linear-gradient(180deg, #EFE3D1 0%, #F7F0E6 100%)',
  soccer: 'linear-gradient(180deg, #8FD0F2 0%, #C6E9F8 42%, #E7F5EA 100%)'
};

// '…알았을 때 ("아, 진짜 너무하네")' → 상황과 내가 한 말로 나눔
const splitSituation = (s: string) => {
  const m = s.match(/^(.*?)\s*\(\s*["“](.*)["”]\s*\)\s*$/);
  return m ? { scene: m[1], said: m[2] } : { scene: s, said: '' };
};

const readSuit = () => {
  try {
    return localStorage.getItem('eoullim_world_suit') || '#1F2B5E';
  } catch {
    return '#1F2B5E';
  }
};

// 3초 들이쉬기(코) → 1초 멈춤 → 2초 내쉬기(입) = 6초, 2번
const stepBreath = (b: BreathState): BreathState => {
  if (b.sec > 1) return { ...b, sec: b.sec - 1 };
  if (b.phase === 'inhale') return { ...b, phase: 'hold', sec: 1 };
  if (b.phase === 'hold') return { ...b, phase: 'exhale', sec: 2 };
  const count = b.count + 1;
  return count >= 2 ? { phase: 'idle', sec: 0, count } : { phase: 'inhale', sec: 3, count };
};

export const Stage2EmotionCooldown: React.FC<Stage2EmotionCooldownProps> = ({ preBreathed = false, onComplete, onOpenJournal }) => {
  const [beat, setBeat] = useState<Beat>('title');
  const [breath, setBreath] = useState<BreathState>({ phase: 'idle', sec: 0, count: preBreathed ? 2 : 0 });
  const [breathingDone, setBreathingDone] = useState<boolean>(preBreathed);

  const [quizIndex, setQuizIndex] = useState<number>(0);
  // 틀린 보기는 지워 두고 다시 고를 수 있게 함. 점수는 처음에 맞혔을 때만
  const [wrongPicks, setWrongPicks] = useState<number[]>([]);
  const [quizScore, setQuizScore] = useState<number>(0);
  // 점수 알림: 어느 장면에서 띄운 것인지(at) 함께 기억해 다음 장면에 남지 않게 함
  const [pop, setPop] = useState<{ key: number; text: string; at: string } | null>(null);
  const [pulse, setPulse] = useState(0);
  const [suit] = useState(readSuit);

  const quiz = EMOTION_VOCAB_QUIZZES[quizIndex];
  const parts = splitSituation(quiz.situation);
  const inQuiz = beat === 'qSit' || beat === 'qMine' || beat === 'qAsk' || beat === 'qHint';
  const castId = inQuiz ? QUIZ_CAST[quizIndex] : 'cool_gym';
  const cast = QUEST_CAST[castId];

  // 제목 카드는 잠깐 보여 주고 자동으로 넘어감
  useEffect(() => {
    if (beat !== 'title') return;
    const t = window.setTimeout(() => setBeat('intro1'), 2400);
    return () => window.clearTimeout(t);
  }, [beat]);

  // 숨 고르기 타이머(1초마다 한 칸)
  useEffect(() => {
    if (breath.phase === 'idle') return;
    const id = window.setTimeout(() => {
      const next = stepBreath(breath);
      if (breath.phase === 'hold' && next.phase === 'exhale') sound.playBreatheChime(false);
      if (breath.phase === 'exhale' && next.phase === 'inhale') sound.playBreatheChime(true);
      if (next.phase === 'idle') {
        setBreathingDone(true);
        sound.playSuccess();
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
        setPulse((n) => n + 1);
        setPop({ key: Date.now(), text: `감정조절 +${BREATH_SCORE}`, at: 'breathDone' });
        setBeat('breathDone');
      }
      setBreath(next);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [breath]);

  const startBreathing = () => {
    sound.playClick();
    sound.playBreatheChime(true);
    setBreath({ phase: 'inhale', sec: 3, count: 0 });
  };

  const handleAnswer = (idx: number) => {
    const opt = quiz.options[idx];
    if (!opt || wrongPicks.includes(idx)) return;
    if (opt.isCorrect) {
      sound.playSuccess();
      if (wrongPicks.length === 0) {
        setQuizScore((prev) => prev + QUIZ_SCORE);
        setPop({ key: Date.now(), text: `감정조절 +${QUIZ_SCORE}`, at: `qHint-${quizIndex}` });
      }
      setBeat('qHint');
    } else {
      setWrongPicks((prev) => [...prev, idx]);
      sound.playError();
    }
  };

  const nextQuiz = () => {
    setWrongPicks([]);
    if (quizIndex < EMOTION_VOCAB_QUIZZES.length - 1) {
      setQuizIndex((i) => i + 1);
      setBeat('qSit');
    } else {
      sound.playLevelUp();
      confetti({ particleCount: 70, spread: 70 });
      setBeat('wrap');
    }
  };

  const handleFinishStage = () => {
    if (!breathingDone) return;
    sound.playSuccess();
    onComplete(quizScore + BREATH_SCORE);
  };

  /* ---------- 지금 말풍선에 나올 대사 ---------- */

  const coach = (text: string): QuestLine => ({ speaker: COACH.name, tag: COACH.tag, text });

  const dialogue = useMemo((): { line: QuestLine; choices?: QuestChoice[]; next?: () => void; choose?: (id: string) => void } | null => {
    switch (beat) {
      case 'intro1':
        return {
          line: coach('어서 와! 여기는 [[탁마관]] 매트야. 화가 치밀 때 [[6초만 기다리는 법]]을 같이 연습해 보자.'),
          next: () => setBeat('intro2')
        };
      case 'intro2':
        return {
          line: coach('화가 나면 감정을 맡은 뇌([[편도체]])가 생각보다 먼저 반응해. 딱 [[6초만 숨을 고르면]] 생각하는 뇌([[전두엽]])가 다시 작동하지!'),
          next: () => setBeat(preBreathed ? 'pre' : 'breathIntro')
        };
      case 'pre':
        return {
          line: coach('아까 [[탁마관 매트]]에서 도윤이와 6초 숨 고르기 2번을 벌써 마쳤구나! 한 번 더 연습해 볼래?'),
          choices: [
            { id: 'again', label: '한 번 더 숨 고르기 할래요' },
            { id: 'skip', label: '바로 진짜 감정 찾기로 갈래요' }
          ],
          choose: (id) => setBeat(id === 'again' ? 'breathIntro' : 'quizIntro')
        };
      case 'breathIntro':
        return {
          line: coach('코로 [[3초 들이쉬고]], [[1초 멈추고]], 입으로 [[2초 내쉬기]]. 이렇게 [[2번]] 해 보자.'),
          next: () => setBeat('breathing')
        };
      case 'breathDone':
        return {
          line: coach('편도체 쿨다운 완료! 실제로 화날 때는 속으로 [[1, 2, 3]](들이쉼) [[4]](멈춤) [[5, 6]](내쉼)을 세어 봐.'),
          next: () => setBeat('quizIntro')
        };
      case 'quizIntro':
        return {
          line: coach('이번엔 [["아 화나!" 속 진짜 감정]]을 찾아보자. 화 밑에는 다른 마음이 숨어 있거든. 상황이 [[3개]] 나와.'),
          next: () => setBeat('qSit')
        };
      case 'qSit':
        return {
          line: { speaker: `상황 ${quizIndex + 1}/${EMOTION_VOCAB_QUIZZES.length}`, tag: NARRATOR, text: `${parts.scene}…` },
          next: () => setBeat(parts.said ? 'qMine' : 'qAsk')
        };
      case 'qMine':
        return { line: { speaker: '나', tag: ME, text: parts.said, avatar: portraitFor(suit) }, next: () => setBeat('qAsk') };
      case 'qAsk':
        return {
          line: {
            speaker: '진짜 감정 찾기',
            tag: ASK,
            text:
              wrongPicks.length > 0
                ? '아쉬워요! 그 감정 밑에 숨은 마음은 무엇일까요? [[다른 보기를 다시 골라 보세요.]]'
                : '이때 내 마음속에 숨은 [[진짜 감정]]은 무엇일까요?'
          },
          choices: quiz.options.map((o, i) => ({ id: String(i), label: o.text, state: wrongPicks.includes(i) ? 'wrong' : null })),
          choose: (id) => handleAnswer(Number(id))
        };
      case 'qHint':
        return {
          line: {
            speaker: '💡 감정 해설',
            tag: HINT,
            text: quiz.hint + (wrongPicks.length > 0 ? ' 다시 생각해서 찾았어요! 점수는 처음에 맞혔을 때만 올라가요.' : '')
          },
          next: nextQuiz
        };
      case 'wrap':
        return {
          line: coach('"짜증나, 화나" 대신 내 진짜 마음([[서운함, 당황스러움, 부끄러움, 부러움]])을 알아차리는 것이 [[감정조절의 첫걸음]]이야.'),
          next: () => setBeat('result')
        };
      default:
        return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, quizIndex, wrongPicks, preBreathed]);

  const speaker: QuestSpeaker = (() => {
    switch (beat) {
      case 'breathing':
      case 'qMine':
      case 'qAsk':
        return 'me';
      case 'intro1':
      case 'intro2':
      case 'pre':
      case 'breathIntro':
      case 'quizIntro':
        return 'opponent';
      default:
        return 'both';
    }
  })();
  const stageResult = beat === 'breathDone' || beat === 'wrap' || beat === 'result' || beat === 'qHint' ? { best: true } : null;
  const breathValue = breath.phase === 'inhale' || breath.phase === 'hold' ? 1 : 0;
  const lineKey = `${beat}-${quizIndex}-${wrongPicks.length}`;

  return (
    <div className="max-w-5xl w-full mx-auto space-y-3 -mt-2 md:-mt-5">
      {/* 머리말: 무대가 한 화면에 다 들어오도록 한 줄로 */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold shrink-0">
            <ShieldAlert className="w-3.5 h-3.5" /> 전개 1 · 10분
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
            화가 치밀 때, <span className="text-emerald-600">6초만 기다려 보세요</span>
          </h2>
        </div>
        <ol className="hidden md:flex items-center gap-1 text-xs font-bold text-slate-400">
          {['숨 고르기', '진짜 감정 찾기', '정리'].map((label, i) => {
            const active = STEP_OF[beat] === i;
            const passed = STEP_OF[beat] > i;
            return (
              <li key={label} className="flex items-center gap-1">
                {i > 0 && <span className={`w-3 h-[2px] rounded-full ${passed || active ? 'bg-emerald-300' : 'bg-slate-200'}`} />}
                <span className={`px-2.5 py-1 rounded-full transition ${active ? 'bg-slate-900 text-white shadow-sm' : passed ? 'text-emerald-600' : ''}`}>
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
        style={{ background: BG[cast.set] ?? BG.gym, height: 'clamp(500px, calc(100svh - 236px), 860px)' }}
      >
        {supportsWebGL ? (
          <Suspense fallback={<StageLoading />}>
            <QuestStage questId={castId} suit={suit} speaker={speaker} result={stageResult} pulse={pulse} breath={breathValue} />
          </Suspense>
        ) : (
          <FlatStage quiz={inQuiz} />
        )}

        {/* 위쪽 표시 */}
        <div className="absolute left-3 top-3 sm:left-4 sm:top-4 z-20 flex items-center gap-2 max-w-[62%]">
          <span className="px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-black tracking-wider shadow-md backdrop-blur">STAGE 2</span>
          <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/85 backdrop-blur text-slate-700 text-xs font-bold shadow-md truncate">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">{cast.place}</span>
          </span>
        </div>
        <div className="absolute right-3 top-3 sm:right-4 sm:top-4 z-20 flex items-center gap-2 bg-white/85 backdrop-blur rounded-full shadow-md pl-3 pr-2 py-1.5 text-xs font-bold text-slate-600">
          <Wind className="w-3.5 h-3.5 text-emerald-600" />
          <span className={breathingDone ? 'text-emerald-700' : ''}>숨 {Math.min(breath.count, 2)}/2</span>
          <span className="w-px h-4 bg-slate-200" />
          {EMOTION_VOCAB_QUIZZES.map((q, i) => {
            const done = i < quizIndex || (i === quizIndex && (beat === 'qHint' || beat === 'wrap' || beat === 'result'));
            const now = i === quizIndex && inQuiz && !done;
            return (
              <span
                key={q.id}
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black transition ${
                  done ? 'bg-emerald-100 text-emerald-700' : now ? 'bg-emerald-500 text-white ring-4 ring-emerald-500/20' : 'bg-slate-100 text-slate-400'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : i + 1}
              </span>
            );
          })}
        </div>

        {/* 점수 알림 */}
        <AnimatePresence>
          {pop && pop.at === (beat === 'qHint' ? `qHint-${quizIndex}` : beat) && (
            <motion.div
              key={pop.key}
              initial={{ opacity: 0, y: 20, scale: 0.7 }}
              animate={{ opacity: [0, 1, 1, 0], y: [20, 0, -10, -40], scale: [0.7, 1.1, 1, 1] }}
              transition={{ duration: 1.9, times: [0, 0.15, 0.7, 1] }}
              className="absolute left-1/2 top-[22%] -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-full bg-emerald-500 text-white font-black text-lg shadow-xl shadow-emerald-500/40 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Heart className="w-5 h-5" fill="currentColor" /> {pop.text}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 제목 카드 */}
        <AnimatePresence>
          {beat === 'title' && (
            <motion.button
              type="button"
              key="title"
              onClick={() => setBeat('intro1')}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px]"
              aria-label="2단계 시작"
            >
              <motion.div
                initial={{ y: 26, scale: 0.92, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 22, delay: 0.05 }}
                className="text-center px-6"
              >
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-900 text-xs font-black tracking-[0.2em] shadow-lg">
                  <Sparkles className="w-3.5 h-3.5" /> STAGE 2
                </div>
                <h3 className="mt-3 text-3xl sm:text-[42px] leading-tight font-black text-white tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]">
                  6초 쿨다운
                </h3>
                <div className="mt-3 flex items-center justify-center gap-2 text-white/85 text-sm font-bold">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 ring-1 ring-white/25">숨 고르기 2번</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 ring-1 ring-white/25">진짜 감정 찾기 3개</span>
                </div>
                <motion.div className="mx-auto mt-5 h-1 rounded-full bg-white/25 overflow-hidden w-40">
                  <motion.div className="h-full bg-amber-400" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 2.3, ease: 'linear' }} />
                </motion.div>
              </motion.div>
            </motion.button>
          )}
        </AnimatePresence>

        {/* 아래 말풍선 */}
        {dialogue && (
          <QuestDialogue line={dialogue.line} lineKey={lineKey} choices={dialogue.choices} onNext={dialogue.next} onChoose={dialogue.choose} />
        )}

        {/* 숨 고르기 패널 */}
        {beat === 'breathing' && <BreathPanel breath={breath} onStart={startBreathing} />}

        {/* 마무리 카드 */}
        <AnimatePresence>
          {beat === 'result' && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 340, damping: 30 }}
              className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6 sm:pb-5 flex justify-center"
            >
              <div className="relative w-full max-w-[880px] rounded-[30px] bg-[#FFFBF2]/[0.97] backdrop-blur-sm shadow-[0_22px_60px_-14px_rgba(60,40,10,0.45)] ring-1 ring-amber-900/5 px-5 pt-8 pb-5 sm:px-8">
                <motion.span
                  initial={{ scale: 1.8, rotate: -18, opacity: 0 }}
                  animate={{ scale: 1, rotate: -6, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.1 }}
                  className="absolute -top-5 left-6 px-4 py-1.5 rounded-xl bg-emerald-500 text-white font-black text-base shadow-lg shadow-emerald-500/30"
                >
                  STAGE 2 CLEAR!
                </motion.span>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-bold text-slate-500">감정조절 역량</span>
                    <span className="text-4xl font-black text-emerald-600 tracking-tight">+{quizScore + BREATH_SCORE}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">숨 고르기 +{BREATH_SCORE}</span>
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700">진짜 감정 찾기 +{quizScore}</span>
                  </div>
                </div>
                <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
                  {onOpenJournal && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onOpenJournal();
                      }}
                      className="h-12 px-5 rounded-2xl bg-white text-slate-700 font-bold shadow ring-1 ring-slate-900/[0.06] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-4 h-4 text-emerald-600" /> 느낀 점 성찰 일지에 1줄 쓰기
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleFinishStage}
                    className="h-12 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black shadow-lg shadow-emerald-500/30 inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    스테이지 2 클리어! 갈등 퀘스트로 <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="text-center text-xs text-slate-400">말풍선을 누르면 다음 대사로 넘어가요. 보기 카드는 눌러서 골라요.</p>
    </div>
  );
};

/* ---------- 숨 고르기 패널: 원이 커지면 들이쉬고, 작아지면 내쉬기 ---------- */

const PHASE_UI: Record<BreathPhase, { label: string; color: string; scale: number }> = {
  idle: { label: '준비', color: '#94A3B8', scale: 0.85 },
  inhale: { label: '들이쉬기 (코)', color: '#10B981', scale: 1.15 },
  hold: { label: '잠깐 멈춤', color: '#F59E0B', scale: 1.15 },
  exhale: { label: '내쉬기 (입)', color: '#0D9488', scale: 0.8 }
};

const BreathPanel: React.FC<{ breath: BreathState; onStart: () => void }> = ({ breath, onStart }) => {
  const ui = PHASE_UI[breath.phase];
  const running = breath.phase !== 'idle';
  // 6초 중 지금까지 지난 시간(진행 막대)
  const elapsed = !running ? 0 : breath.phase === 'inhale' ? 3 - breath.sec : breath.phase === 'hold' ? 3 : 4 + (2 - breath.sec);
  const total = Math.min(2, breath.count) * 6 + elapsed;
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6 sm:pb-5 flex justify-center"
    >
      <div className="relative w-full max-w-[880px] rounded-[30px] bg-[#FFFBF2]/[0.97] backdrop-blur-sm shadow-[0_22px_60px_-14px_rgba(60,40,10,0.45)] ring-1 ring-amber-900/5 px-5 pt-7 pb-5 sm:px-8">
        <span className="absolute -top-4 left-6 sm:left-8 px-4 py-1.5 rounded-full text-white font-black text-[15px] shadow-md bg-emerald-600 -rotate-[4deg] inline-flex items-center gap-1.5">
          <Wind className="w-4 h-4" /> 6초 숨 고르기
        </span>
        <div className="flex items-center gap-5 sm:gap-7">
          <div className="relative w-[112px] h-[112px] sm:w-[128px] sm:h-[128px] shrink-0 flex items-center justify-center">
            <motion.span
              className="absolute inset-0 rounded-full"
              animate={{ scale: ui.scale, backgroundColor: ui.color + '33' }}
              transition={{ duration: breath.phase === 'inhale' ? 3 : breath.phase === 'exhale' ? 2 : 0.6, ease: 'easeInOut' }}
            />
            <motion.span
              className="relative w-[78%] h-[78%] rounded-full flex flex-col items-center justify-center text-white shadow-lg"
              animate={{ scale: ui.scale * 0.92, backgroundColor: ui.color }}
              transition={{ duration: breath.phase === 'inhale' ? 3 : breath.phase === 'exhale' ? 2 : 0.6, ease: 'easeInOut' }}
            >
              <span className="text-[12px] font-bold text-white/90 leading-tight">{ui.label}</span>
              <span className="text-3xl font-black leading-none mt-0.5">{running ? (breath.phase === 'hold' ? '멈춤' : `${breath.sec}`) : '6초'}</span>
            </motion.span>
          </div>
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-center justify-between text-sm font-bold text-slate-600">
              <span>
                {Math.min(breath.count + (running ? 1 : 0), 2)} / 2번째 숨
              </span>
              <span className="text-slate-400 font-semibold">3초 들이쉼 · 1초 멈춤 · 2초 내쉼</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
              <motion.div className="h-full rounded-full bg-emerald-500" animate={{ width: `${(total / 12) * 100}%` }} transition={{ duration: 0.9, ease: 'linear' }} />
            </div>
            <button
              type="button"
              onClick={onStart}
              disabled={running}
              className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-50 disabled:text-emerald-700 text-white font-black text-[17px] shadow-lg shadow-emerald-600/25 disabled:shadow-none inline-flex items-center justify-center gap-2 transition active:scale-[0.99]"
            >
              {running ? '원을 보면서 숨에 집중해요…' : '▶ 6초 숨 고르기 시작'}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/* ---------- 불러오는 동안 ---------- */

const StageLoading: React.FC = () => (
  <div className="absolute inset-0 flex items-center justify-center">
    <span className="px-4 py-2 rounded-full bg-white/80 text-slate-600 text-sm font-bold shadow">장면 준비 중…</span>
  </div>
);

/* ---------- 3D가 안 되는 기기: 그림 대신 큰 이모지 ---------- */

const FlatStage: React.FC<{ quiz: boolean }> = ({ quiz }) => (
  <div className="absolute inset-x-0 top-[14%] flex items-end justify-center gap-16">
    <div className="flex flex-col items-center gap-2">
      <span className="w-28 h-28 rounded-[32px] bg-white/80 shadow-lg flex items-center justify-center text-6xl">{quiz ? '😣' : '🙂'}</span>
      <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-sm font-black">나</span>
    </div>
    {!quiz && (
      <div className="flex flex-col items-center gap-2">
        <span className="w-28 h-28 rounded-[32px] bg-white/80 shadow-lg flex items-center justify-center text-6xl">🧢</span>
        <span className="px-3 py-1 rounded-full bg-amber-500 text-white text-sm font-black">김진균 선생님</span>
      </div>
    )}
  </div>
);
