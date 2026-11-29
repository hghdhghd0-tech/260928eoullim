import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Hand, Wind } from 'lucide-react';
import { DialogueChoice, DialogueLine, SPEAKERS, SUIT_COLORS } from './data';
import { sound } from '../utils/sound';
import { PORTRAIT_BY_ID } from './portraits';

/* ---------- [[강조]] 표시를 민트 글자로 ---------- */

export const renderRich = (text: string, upto = Infinity) => {
  const parts: { t: string; em: boolean }[] = [];
  const re = /\[\[(.+?)\]\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ t: text.slice(last, m.index), em: false });
    parts.push({ t: m[1], em: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ t: text.slice(last), em: false });
  let left = upto;
  return parts.map((p, i) => {
    if (left <= 0) return null;
    const shown = p.t.slice(0, left);
    left -= p.t.length;
    return p.em ? (
      <strong key={i} className="text-emerald-600 font-extrabold">
        {shown}
      </strong>
    ) : (
      <span key={i}>{shown}</span>
    );
  });
};

export const plainLength = (text: string) => text.replace(/\[\[|\]\]/g, '').length;

/* ---------- 아래쪽 둥근 말풍선 대화창 ---------- */

interface DialogueBoxProps {
  line: DialogueLine;
  lineKey: string;
  onNext: () => void;
  onChoose: (c: DialogueChoice) => void;
}

export const DialogueBox: React.FC<DialogueBoxProps> = ({ line, lineKey, onNext, onChoose }) => {
  const total = plainLength(line.text);
  const [shown, setShown] = useState(0);
  const done = shown >= total;
  const speaker = SPEAKERS[line.speaker] ?? SPEAKERS.sign;

  const typing = useRef(0);
  useEffect(() => {
    setShown(0);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setShown(total);
      return;
    }
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      setShown(n);
      if (n >= total) window.clearInterval(id);
    }, 26);
    typing.current = id;
    return () => window.clearInterval(id);
  }, [lineKey, total]);

  const advance = useCallback(() => {
    if (!done) {
      // 한 번 누르면 글자가 한꺼번에 다 나오고 타자 효과는 멈춤
      window.clearInterval(typing.current);
      setShown(total);
      return;
    }
    if (!line.choices) {
      sound.playClick();
      onNext();
    }
  }, [done, total, line.choices, onNext]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        advance();
      }
      if (done && line.choices) {
        const k = Number(e.key);
        if (k >= 1 && k <= line.choices.length) onChoose(line.choices[k - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, done, line.choices, onChoose]);

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6 sm:pb-5 flex flex-col items-center pointer-events-none">
      {/* 선택지 */}
      <div className="w-full max-w-[860px] flex justify-end mb-3 min-h-0">
        <AnimatePresence>
          {done && line.choices && (
            <motion.div
              key={lineKey + 'c'}
              className="flex flex-col items-end gap-2 pointer-events-auto"
              initial="hide"
              animate="show"
              exit="hide"
              variants={{ show: { transition: { staggerChildren: 0.06 } }, hide: {} }}
            >
              {line.choices.map((c, i) => (
                <motion.button
                  key={c.label}
                  type="button"
                  variants={{ hide: { opacity: 0, x: 24, scale: 0.96 }, show: { opacity: 1, x: 0, scale: 1 } }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    sound.playClick();
                    onChoose(c);
                  }}
                  className="group min-h-12 pl-4 pr-5 py-2.5 rounded-full bg-[#FFFBF2] text-slate-800 font-bold text-[15px] sm:text-base shadow-lg shadow-amber-900/10 ring-1 ring-amber-900/5 hover:bg-emerald-500 hover:text-white active:scale-95 flex items-center gap-2.5 text-left"
                >
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0 group-hover:bg-white group-hover:text-emerald-600">
                    {i + 1}
                  </span>
                  {c.label}
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 말풍선 */}
      <motion.div
        key="box"
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={advance}
        role="button"
        tabIndex={0}
        aria-label="대사 넘기기"
        className="relative w-full max-w-[860px] pointer-events-auto cursor-pointer select-none rounded-[34px] bg-[#FFFBF2] shadow-[0_18px_50px_-12px_rgba(120,80,20,0.35)] ring-1 ring-amber-900/5 px-6 pt-7 pb-8 sm:px-9 sm:pt-8 sm:pb-9"
      >
        <motion.span
          key={line.speaker}
          initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
          animate={{ scale: 1, rotate: -4, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 22 }}
          className="absolute -top-4 left-6 sm:left-9 px-4 py-1.5 rounded-full text-white font-black text-[15px] shadow-md"
          style={{ background: speaker.tag }}
        >
          {speaker.name}
        </motion.span>
        <p className="text-[18px] sm:text-[21px] leading-[1.65] font-semibold text-slate-800 tracking-[-0.02em] min-h-[3.3em]">
          {renderRich(line.text, shown)}
          {!done && <span className="inline-block w-[2px] h-[1.05em] align-[-0.15em] ml-0.5 bg-slate-400 animate-pulse" />}
        </p>
        {done && !line.choices && (
          <span className="absolute left-1/2 -translate-x-1/2 bottom-2.5 world-bounce">
            <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true">
              <path d="M2 3 Q11 18 20 3 Z" fill="#F59E0B" stroke="#F59E0B" strokeWidth="3" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </motion.div>
    </div>
  );
};

/* ---------- 6초 숨 고르기 ---------- */

export interface BreathState {
  value: number; // 0~1 안내 원 크기
  pressed: boolean;
  anger: number; // 0~1 친구의 화
}

const PHASES = [
  { key: 'in', label: '들이쉬기', sub: '코로 천천히', dur: 3 },
  { key: 'hold', label: '멈춤', sub: '숨을 잠깐 참고', dur: 1 },
  { key: 'out', label: '내쉬기', sub: '입으로 후~', dur: 2 }
] as const;
const CYCLE = 6;
const CYCLES = 2;

interface BreathingPanelProps {
  state: React.MutableRefObject<BreathState>;
  friend: string;
  onDone: () => void;
}

export const BreathingPanel: React.FC<BreathingPanelProps> = ({ state, friend, onDone }) => {
  const [stage, setStage] = useState<'intro' | 'run' | 'done'>('intro');
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [remain, setRemain] = useState(3);
  const [cycle, setCycle] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [temp, setTemp] = useState(90);
  const [guide, setGuide] = useState(0);
  const [mine, setMine] = useState(0);
  const pressedRef = useRef(false);
  const startRef = useRef(0);
  const goodRef = useRef(0);
  const totalRef = useRef(0);
  const touchedRef = useRef(false);
  const mineRef = useRef(0);
  // 숨 고르기가 끝나는 순간 손을 떼다가 '계속하기'를 잘못 누르지 않게 잠깐 잠금
  const [canContinue, setCanContinue] = useState(false);

  const setPress = (v: boolean) => {
    pressedRef.current = v;
    state.current.pressed = v;
    setPressed(v);
    if (v) touchedRef.current = true;
  };

  useEffect(() => {
    state.current.anger = 1;
    state.current.value = 0;
  }, [state]);

  useEffect(() => {
    if (stage !== 'run') return;
    let raf = 0;
    let lastCycle = 0;
    let lastT = performance.now();
    startRef.current = performance.now();
    goodRef.current = 0;
    totalRef.current = 0;
    touchedRef.current = false;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      const t = (now - startRef.current) / 1000;
      const c = Math.floor(t / CYCLE);
      if (c >= CYCLES) {
        state.current.value = 0;
        state.current.anger = 0;
        pressedRef.current = false;
        state.current.pressed = false;
        setPressed(false);
        setStage('done');
        setTemp(30);
        sound.playSuccess();
        return;
      }
      const inCycle = t - c * CYCLE;
      const pi = inCycle < 3 ? 0 : inCycle < 4 ? 1 : 2;
      // 안내 원: 3초 동안 커지고, 1초 유지, 2초 동안 작아짐
      const g = pi === 0 ? Math.sin((inCycle / 3) * (Math.PI / 2)) : pi === 1 ? 1 : Math.cos(((inCycle - 4) / 2) * (Math.PI / 2));
      state.current.value = g;
      setGuide(g);
      // 내 숨: 누르면 커지고 떼면 작아짐
      mineRef.current = THREE_clamp(mineRef.current + (pressedRef.current ? dt / 3 : -dt / 2), 0, 1);
      setMine(mineRef.current);
      const want = pi !== 2;
      if (want === pressedRef.current) goodRef.current += dt;
      totalRef.current += dt;
      // 친구 화 온도: 숨 쉴수록 내려감
      const progress = (c * CYCLE + inCycle) / (CYCLE * CYCLES);
      state.current.anger = Math.max(0, 1 - progress * 1.05);
      setTemp(Math.round(90 - progress * 60));
      setPhaseIdx(pi);
      setRemain(Math.max(1, Math.ceil(PHASES[pi].dur - (pi === 0 ? inCycle : pi === 1 ? inCycle - 3 : inCycle - 4))));
      if (c !== lastCycle) {
        const ratio = totalRef.current > 0 ? goodRef.current / totalRef.current : 0;
        setFeedback(
          !touchedRef.current
            ? '아래 버튼을 꾹 누르며 숨을 들이쉬어 봐요'
            : ratio >= 0.7
            ? '호흡이 딱 맞았어요! 한 번 더'
            : '원이 커질 때 누르고, 작아질 때 떼 봐요'
        );
        sound.playBreatheChime(true);
        goodRef.current = 0;
        totalRef.current = 0;
        lastCycle = c;
        setCycle(c);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage, state]);

  useEffect(() => {
    if (stage !== 'done') return;
    const id = window.setTimeout(() => setCanContinue(true), 900);
    return () => window.clearTimeout(id);
  }, [stage]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === ' ' && stage === 'run') {
        e.preventDefault();
        if (!pressedRef.current) setPress(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') setPress(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const phase = PHASES[phaseIdx];
  const ringColor = phase.key === 'in' ? '#10B981' : phase.key === 'hold' ? '#F59E0B' : '#818CF8';
  const size = 200;

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6 sm:pb-5 flex justify-center pointer-events-none">
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="w-full max-w-[860px] pointer-events-auto rounded-[34px] bg-[#FFFBF2]/95 backdrop-blur shadow-[0_18px_50px_-12px_rgba(120,80,20,0.35)] ring-1 ring-amber-900/5 p-5 sm:p-6"
      >
        <span className="absolute -mt-9 ml-2 px-4 py-1.5 rounded-full bg-emerald-500 text-white font-black text-[15px] shadow-md -rotate-3 inline-flex items-center gap-1.5">
          <Wind className="w-4 h-4" /> 6초 숨 고르기
        </span>

        {stage === 'intro' && (
          <div className="flex flex-col sm:flex-row items-center gap-5 pt-2">
            <div className="flex-1 space-y-2">
              <p className="text-[19px] sm:text-[21px] font-bold text-slate-800 leading-relaxed">
                {friend}와 함께 숨을 골라요. 원이 <strong className="text-emerald-600">커질 때 버튼을 꾹</strong> 누르고, 원이{' '}
                <strong className="text-indigo-500">작아질 때 손을 떼요</strong>.
              </p>
              <p className="text-sm text-slate-500 font-semibold">속으로 세기: 하나, 둘, 셋(들이쉬기) · 넷(멈춤) · 다섯, 여섯(내쉬기) × 2번</p>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playBreatheChime(true);
                setStage('run');
              }}
              className="h-14 px-8 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-lg shadow-lg shadow-emerald-500/30 shrink-0"
            >
              시작하기
            </button>
          </div>
        )}

        {stage !== 'intro' && (
          <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-7 pt-2">
            {/* 안내 원 */}
            <div className="relative shrink-0" style={{ width: size * 0.8, height: size * 0.8 }}>
              <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
                <circle cx="100" cy="100" r="92" fill="none" stroke="#E7E5E4" strokeWidth="2" strokeDasharray="4 6" />
                <circle cx="100" cy="100" r={46 + guide * 46} fill={ringColor} fillOpacity="0.14" stroke={ringColor} strokeWidth="4" />
                <circle cx="100" cy="100" r={30 + mine * 52} fill={ringColor} fillOpacity={pressed ? 0.55 : 0.35} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                {stage === 'done' ? (
                  <>
                    <Check className="w-9 h-9 text-emerald-600" strokeWidth={3} />
                    <span className="font-black text-emerald-700">쿨다운 성공!</span>
                  </>
                ) : (
                  <>
                    <span className="text-[15px] font-black text-slate-800">{phase.label}</span>
                    <span className="text-4xl font-black text-slate-900 tabular-nums leading-none mt-1">{phase.key === 'hold' ? '•' : remain}</span>
                    <span className="text-xs font-bold text-slate-500 mt-1">{phase.sub}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 w-full space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-slate-500">
                  {stage === 'done' ? '2번 모두 끝!' : `${cycle + 1} / ${CYCLES}번째 숨`}
                </span>
                <span className="text-sm font-bold text-slate-500">
                  {friend} 화 온도 <strong className={temp > 60 ? 'text-rose-500' : temp > 40 ? 'text-amber-500' : 'text-emerald-600'}>{temp}°</strong>
                </span>
              </div>
              <div className="h-3 rounded-full bg-slate-200/70 overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  animate={{ width: `${((temp - 20) / 70) * 100}%`, backgroundColor: temp > 60 ? '#F43F5E' : temp > 40 ? '#F59E0B' : '#10B981' }}
                  transition={{ duration: 0.3 }}
                />
              </div>
              <AnimatePresence mode="wait">
                {stage === 'done' ? (
                  <motion.p key="done" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-[17px] font-bold text-slate-700">
                    {friend}의 화 온도가 <strong className="text-emerald-600">90°에서 30°</strong>로 내려갔어요. 6초면 생각하는 뇌가 다시 일해요!
                  </motion.p>
                ) : (
                  <motion.p key={feedback ?? 'tip'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-[15px] font-bold text-slate-600 min-h-[1.5em]">
                    {feedback ?? '원이 커지는 동안 버튼을 꾹 누르고 있어요'}
                  </motion.p>
                )}
              </AnimatePresence>
              {stage === 'done' ? (
                <motion.button
                  type="button"
                  disabled={!canContinue}
                  initial={{ opacity: 0.4, scale: 0.97 }}
                  animate={{ opacity: canContinue ? 1 : 0.4, scale: canContinue ? 1 : 0.97 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  onClick={() => {
                    if (!canContinue) return;
                    sound.playClick();
                    onDone();
                  }}
                  className="w-full h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 disabled:hover:bg-emerald-500 text-white font-black text-lg shadow-lg shadow-emerald-500/30"
                >
                  계속하기
                </motion.button>
              ) : (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                    setPress(true);
                  }}
                  onPointerUp={() => setPress(false)}
                  onPointerCancel={() => setPress(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`w-full h-16 rounded-2xl font-black text-lg flex items-center justify-center gap-2 touch-none select-none transition-colors ${
                    pressed ? 'bg-emerald-600 text-white shadow-inner scale-[0.98]' : 'bg-white text-emerald-700 ring-2 ring-emerald-400 shadow-md'
                  }`}
                >
                  <Hand className="w-5 h-5" />
                  {pressed ? '들이쉬는 중… (손을 떼면 내쉬기)' : '꾹 누르고 숨 들이쉬기'}
                </button>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

const THREE_clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* ---------- 체육복 색 고르기 ---------- */

export const SuitPicker: React.FC<{ name: string; initial: string; onPick: (color: string) => void }> = ({ name, initial, onPick }) => {
  const [sel, setSel] = useState(initial);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-[2px]">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="w-full max-w-md bg-white rounded-[30px] shadow-2xl p-6 sm:p-7 text-center"
      >
        <p className="text-xs font-black tracking-[0.2em] text-emerald-600">READY?</p>
        <h3 className="mt-1 text-2xl font-black text-slate-900">{name}의 체육복 색을 골라요</h3>
        <p className="mt-1 text-sm font-semibold text-slate-500">운동장에서 이 색 트레이닝복을 입고 다녀요</p>
        <div className="mt-5 grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {SUIT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                sound.playClick();
                setSel(c.color);
              }}
              className={`flex flex-col items-center gap-1.5 rounded-2xl py-2.5 ${sel === c.color ? 'bg-emerald-50 ring-2 ring-emerald-500' : 'hover:bg-slate-50'}`}
              aria-pressed={sel === c.color}
            >
              <span
                className={`relative w-14 h-14 rounded-full overflow-hidden bg-slate-100 transition-transform ${sel === c.color ? 'scale-105' : ''}`}
                style={{ boxShadow: `0 0 0 3px ${c.color}, 0 8px 16px -6px rgba(15,23,42,0.4)` }}
              >
                <img src={PORTRAIT_BY_ID[c.id]} alt="" draggable={false} className="w-full h-full object-cover" />
              </span>
              <span className={`text-sm font-bold ${sel === c.color ? 'text-emerald-700' : 'text-slate-600'}`}>{c.name}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playSuccess();
            onPick(sel);
          }}
          className="mt-6 w-full h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-lg shadow-lg shadow-emerald-500/30"
        >
          이 색으로 출발!
        </button>
      </motion.div>
    </div>
  );
};
