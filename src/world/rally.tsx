import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, X } from 'lucide-react';

/*
 * 쉬는 시간 랠리 놀이(배드민턴·탁구)가 함께 쓰는 것
 * - 진행 단계, 놀이 → 화면으로 보내는 사건, 화면 상태
 * - 점수판·치기 버튼·처음 안내·친구에게 건네는 한마디 버튼(RallyHud)
 */

export type RallyPhase = 'intro' | 'serve' | 'play' | 'dead';

// 놓친 까닭(탁구): 멀리 있었음 / 치기를 안 누름 / 타이밍이 어긋남 / 친구가 그냥 실수
export type MissReason = 'far' | 'noswing' | 'timing' | 'slip';

export type RallyEvent =
  | { type: 'hit'; by: 'me' | 'friend'; rally: number; smash: boolean }
  | { type: 'miss'; by: 'me' | 'friend'; rally: number; smash: boolean; reason?: MissReason; score?: { me: number; fr: number } }
  | { type: 'phase'; phase: RallyPhase }
  | { type: 'ready'; ready: boolean };

export const MILESTONES = [10, 20, 30, 50];

export interface RallyUI {
  phase: RallyPhase;
  rally: number;
  best: number;
  ready: boolean;
  // low: 화면 아래쪽에 띄움(친구 말풍선과 겹치지 않게)
  toast: { text: string; key: number; big: boolean; low?: boolean } | null;
  // 공이 멈춘 동안 아래 안내 대신 보여 줄 말(놓친 이유, 다시 말해 보기 등)
  hint?: React.ReactNode;
  // 한 점이 끝날 때 친구에게 건넬 한마디(탁구)와 그 위 안내(친구 마음)
  chips: string[] | null;
  chipsTitle?: React.ReactNode;
  // 점수 내기(탁구): 있으면 점수판이 '나 3 : 2 친구'로 바뀜
  score?: { me: number; fr: number; to: number; friend: string };
}

export const newRallyUI = (best: number): RallyUI => ({ phase: 'intro', rally: 0, best, ready: false, toast: null, chips: null });

type Tone = 'slate' | 'amber' | 'emerald';
const TONE: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-600',
  amber: 'bg-amber-100 text-amber-600',
  emerald: 'bg-emerald-100 text-emerald-600'
};

export interface RallyHudConfig {
  badge: string; // 안내 카드 위 작은 글씨
  title: string;
  icon: React.ReactNode; // 점수판·안내 카드 아이콘
  swingIcon: React.ReactNode;
  steps: { icon: React.ReactNode; tone: Tone; text: React.ReactNode }[];
  goal: React.ReactNode;
  keys: string;
  serveHint: React.ReactNode;
  playHint: React.ReactNode;
  chipsHint?: React.ReactNode;
}

export const RallyHud: React.FC<{
  ui: RallyUI;
  config: RallyHudConfig;
  onSwing: () => void;
  onStart: () => void;
  onExit: () => void;
  onChip?: (i: number) => void;
}> = ({ ui, config, onSwing, onStart, onExit, onChip }) => {
  const next = MILESTONES.find((m) => m > ui.rally) ?? null;
  const chips = ui.phase === 'dead' && ui.chips && onChip ? ui.chips : null;
  return (
    <div className="absolute inset-0 z-20 pointer-events-none">
      {/* 점수판(탁구): 나 : 친구 */}
      {ui.score && (
        <div className="absolute left-1/2 -translate-x-1/2 top-3 sm:top-4 flex items-center gap-3 bg-slate-900/85 backdrop-blur text-white rounded-full pl-4 pr-4 py-1.5 shadow-lg">
          <span className="w-6 h-6 text-amber-300 flex items-center justify-center">{config.icon}</span>
          <span className="flex items-center gap-2">
            <span className="text-[11px] font-black text-emerald-300">나</span>
            <motion.span
              key={`m${ui.score.me}`}
              initial={{ scale: 1.7, color: '#6EE7B7' }}
              animate={{ scale: 1, color: '#FFFFFF' }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="text-3xl font-black tabular-nums leading-none"
            >
              {ui.score.me}
            </motion.span>
            <span className="text-xl font-black text-white/40 leading-none">:</span>
            <motion.span
              key={`f${ui.score.fr}`}
              initial={{ scale: 1.7, color: '#C4B5FD' }}
              animate={{ scale: 1, color: '#FFFFFF' }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="text-3xl font-black tabular-nums leading-none"
            >
              {ui.score.fr}
            </motion.span>
            <span className="text-[11px] font-black text-violet-300">{ui.score.friend}</span>
          </span>
          <span className="w-px h-6 bg-white/20" />
          <span className="leading-tight text-left">
            <span className="block text-[10px] font-bold text-white/60">{ui.score.to}점 먼저</span>
            <span className="block text-sm font-black tabular-nums">랠리 {ui.rally}</span>
          </span>
        </div>
      )}

      {/* 랠리 점수판 */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 top-3 sm:top-4 flex items-center gap-3 bg-slate-900/85 backdrop-blur text-white rounded-full pl-4 pr-5 py-1.5 shadow-lg ${
          ui.score ? 'hidden' : ''
        }`}
      >
        <span className="w-6 h-6 text-amber-300 flex items-center justify-center">{config.icon}</span>
        <span className="text-[11px] font-black text-amber-300 tracking-wider">랠리</span>
        <motion.span
          key={ui.rally}
          initial={{ scale: 1.6, color: '#FDE68A' }}
          animate={{ scale: 1, color: '#FFFFFF' }}
          transition={{ type: 'spring', stiffness: 500, damping: 18 }}
          className="text-3xl font-black tabular-nums min-w-[1.4em] text-center leading-none"
        >
          {ui.rally}
        </motion.span>
        <span className="w-px h-6 bg-white/20" />
        <span className="leading-tight text-left">
          <span className="block text-[10px] font-bold text-white/60">최고 기록</span>
          <span className="block text-sm font-black tabular-nums">{ui.best}번</span>
        </span>
        {next && (
          <span className="hidden sm:block leading-tight text-left">
            <span className="block text-[10px] font-bold text-white/60">다음 목표</span>
            <span className="block text-sm font-black tabular-nums text-emerald-300">{next}번</span>
          </span>
        )}
      </div>

      {/* 그만하기 */}
      <button
        data-hud
        type="button"
        onClick={onExit}
        className="pointer-events-auto absolute right-3 top-3 sm:right-4 sm:top-4 h-11 pl-3 pr-4 rounded-full bg-white/90 backdrop-blur shadow-md text-slate-700 font-bold text-sm flex items-center gap-1.5 hover:bg-white"
      >
        <X className="w-4 h-4" /> 그만하기
      </button>

      {/* 가운데 알림 */}
      <AnimatePresence>
        {ui.toast && (
          <motion.div
            key={ui.toast.key}
            initial={{ opacity: 0, scale: 0.6, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 20 }}
            className={`absolute left-1/2 -translate-x-1/2 text-center whitespace-nowrap ${ui.toast.low ? 'bottom-[76px]' : 'top-[72px] sm:top-[78px]'}`}
          >
            <span
              className={`inline-block px-6 py-2.5 rounded-2xl font-black shadow-xl ${
                ui.toast.big ? 'text-3xl sm:text-4xl bg-amber-400 text-slate-900' : 'text-xl bg-white/95 text-slate-800'
              }`}
            >
              {ui.toast.text}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 한 점이 끝날 때: 친구 마음을 읽고 건넬 한마디 고르기 */}
      <AnimatePresence>
        {chips && (
          <motion.div
            key={chips.join('|')}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="absolute left-1/2 -translate-x-1/2 bottom-[68px] w-[min(640px,calc(100%-300px))] min-w-[300px] flex flex-wrap justify-center items-center gap-2"
          >
            {ui.chipsTitle && (
              <span className="w-full text-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/80 text-white text-[13px] font-bold shadow">{ui.chipsTitle}</span>
              </span>
            )}
            {chips.map((c, i) => (
              <button
                data-hud
                key={c}
                type="button"
                onClick={() => onChip?.(i)}
                className="pointer-events-auto min-h-12 py-1.5 pl-2 pr-4 rounded-full bg-white text-slate-800 font-bold text-[15px] shadow-lg shadow-slate-900/15 flex items-center gap-2 hover:bg-emerald-50 active:scale-95 transition-transform text-left"
              >
                <span className="w-8 h-8 shrink-0 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <MessageCircle className="w-4 h-4" />
                </span>
                {c}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 아래 안내 */}
      {ui.phase !== 'intro' && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-5 px-4 py-2 rounded-full bg-white/90 backdrop-blur shadow-md text-sm font-bold text-slate-600 whitespace-nowrap">
          {ui.phase === 'serve' ? config.serveHint : ui.phase === 'dead' ? ui.hint || (chips && config.chipsHint) || '다시 서브 준비 중…' : config.playHint}
        </div>
      )}

      {/* 치기 버튼 */}
      {ui.phase !== 'intro' && (
        <button
          data-hud
          type="button"
          aria-label="치기"
          onPointerDown={(e) => {
            e.preventDefault();
            onSwing();
          }}
          className={`pointer-events-auto absolute right-4 bottom-4 sm:right-6 sm:bottom-6 w-[104px] h-[104px] sm:w-[116px] sm:h-[116px] rounded-full text-white font-black flex flex-col items-center justify-center gap-0.5 select-none touch-none active:scale-90 transition-transform ${
            ui.ready ? 'bg-emerald-500' : 'bg-emerald-600/90'
          }`}
          style={{
            boxShadow: ui.ready
              ? '0 0 0 7px rgba(251,191,36,0.85), 0 0 34px 8px rgba(251,191,36,0.55), 0 12px 24px -6px rgba(6,95,70,0.5)'
              : '0 0 0 4px rgba(255,255,255,0.7), 0 12px 24px -8px rgba(15,23,42,0.45)'
          }}
        >
          <span className="w-9 h-9 flex items-center justify-center">{config.swingIcon}</span>
          <span className="text-lg leading-none">{ui.ready && ui.phase === 'play' ? '지금!' : '치기!'}</span>
        </button>
      )}

      {/* 처음 안내 */}
      <AnimatePresence>
        {ui.phase === 'intro' && (
          <motion.div
            key="intro"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-900/25 p-4"
            data-hud
          >
            <motion.div
              initial={{ scale: 0.9, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              className="w-full max-w-[420px] bg-white rounded-[28px] shadow-2xl p-6 sm:p-7"
            >
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-500 flex items-center justify-center">
                  <span className="w-7 h-7 flex items-center justify-center">{config.icon}</span>
                </span>
                <span>
                  <span className="block text-[12px] font-black tracking-widest text-emerald-600">{config.badge}</span>
                  <span className="block text-xl font-black text-slate-900">{config.title}</span>
                </span>
              </div>
              <ul className="mt-5 space-y-3 text-[15px] font-semibold text-slate-700">
                {config.steps.map((s, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${TONE[s.tone]}`}>{s.icon}</span>
                    <span>{s.text}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 leading-relaxed">{config.goal}</p>
              <button
                type="button"
                onClick={onStart}
                className="mt-5 w-full h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-lg font-black shadow-lg shadow-emerald-600/25"
              >
                시작!
              </button>
              <p className="mt-3 text-center text-xs font-semibold text-slate-400">{config.keys}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
