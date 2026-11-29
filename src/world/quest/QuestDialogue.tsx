import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { renderRich, plainLength } from '../ui';
import { sound } from '../../utils/sound';

/*
 * 갈등 퀘스트용 아래쪽 말풍선.
 * - 선택지가 없으면: 이름표 + 대사(타자 효과) + 다음 화살표. 누르면 다음으로
 * - 선택지가 있으면: 같은 말풍선 안에 질문과 카드형 선택지(긴 문장도 두 줄로 편하게)
 */

export interface QuestLine {
  speaker: string;
  tag: string;
  text: string;
  /** 말하는 사람 얼굴 그림(지금은 '나'만) */
  avatar?: string;
}

export interface QuestChoice {
  id: string;
  label: string;
  /** wrong: 틀려서 지운 보기, tried: 이미 해 본 대답 */
  state?: 'wrong' | 'tried' | null;
}

interface Props {
  line: QuestLine;
  lineKey: string;
  choices?: QuestChoice[];
  onNext?: () => void;
  onChoose?: (id: string) => void;
}

export const QuestDialogue: React.FC<Props> = ({ line, lineKey, choices, onNext, onChoose }) => {
  const total = plainLength(line.text);
  const [shown, setShown] = useState(0);
  const timer = useRef(0);
  const done = shown >= total;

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
    }, 22);
    timer.current = id;
    return () => window.clearInterval(id);
  }, [lineKey, total]);

  const advance = useCallback(() => {
    if (!done) {
      window.clearInterval(timer.current);
      setShown(total);
      return;
    }
    if (!choices && onNext) {
      sound.playClick();
      onNext();
    }
  }, [done, total, choices, onNext]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        advance();
        return;
      }
      if (done && choices && onChoose) {
        const k = Number(e.key);
        const c = choices[k - 1];
        if (c && c.state !== 'wrong') onChoose(c.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, done, choices, onChoose]);

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6 sm:pb-5 flex justify-center pointer-events-none">
      <motion.div
        layout
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={choices ? undefined : advance}
        role={choices ? undefined : 'button'}
        tabIndex={choices ? undefined : 0}
        aria-label={choices ? undefined : '대사 넘기기'}
        data-line={lineKey}
        data-done={done ? '1' : '0'}
        className={`relative w-full max-w-[880px] pointer-events-auto select-none rounded-[30px] bg-[#FFFBF2]/[0.97] backdrop-blur-sm shadow-[0_22px_60px_-14px_rgba(60,40,10,0.45)] ring-1 ring-amber-900/5 ${
          choices ? 'px-5 pt-7 pb-4 sm:px-7 sm:pt-8 sm:pb-5' : 'px-6 pt-7 pb-8 sm:px-9 sm:pt-8 sm:pb-9 cursor-pointer'
        }`}
      >
        {line.avatar && (
          <motion.img
            key={'av' + line.speaker + lineKey.split('|')[0]}
            src={line.avatar}
            alt=""
            draggable={false}
            initial={{ scale: 0.5, y: 10, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 460, damping: 20 }}
            className="absolute -top-10 left-5 sm:left-7 w-14 h-14 rounded-full object-cover bg-white shadow-lg"
            style={{ boxShadow: `0 0 0 3px #fff, 0 0 0 6px ${line.tag}, 0 10px 20px -6px rgba(0,0,0,0.35)` }}
          />
        )}
        <motion.span
          key={line.speaker + lineKey.split('|')[0]}
          initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
          animate={{ scale: 1, rotate: -4, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 22 }}
          className={`absolute -top-4 px-4 py-1.5 rounded-full text-white font-black text-[15px] shadow-md whitespace-nowrap ${
            line.avatar ? 'left-[88px] sm:left-[96px]' : 'left-6 sm:left-8'
          }`}
          style={{ background: line.tag }}
        >
          {line.speaker}
        </motion.span>

        <p
          onClick={choices ? advance : undefined}
          className={`font-semibold text-slate-800 tracking-[-0.02em] ${
            choices ? 'text-[17px] sm:text-[19px] leading-[1.55] min-h-[1.6em]' : 'text-[18px] sm:text-[20px] leading-[1.65] min-h-[3.3em]'
          }`}
        >
          {renderRich(line.text, shown)}
          {!done && <span className="inline-block w-[2px] h-[1.05em] align-[-0.15em] ml-0.5 bg-slate-400 animate-pulse" />}
        </p>

        {choices && (
          <AnimatePresence>
            {done && (
              <motion.div
                key={lineKey + 'c'}
                className="mt-3 grid gap-2"
                initial="hide"
                animate="show"
                variants={{ show: { transition: { staggerChildren: 0.07 } }, hide: {} }}
              >
                {choices.map((c, i) => {
                  const wrong = c.state === 'wrong';
                  const tried = c.state === 'tried';
                  return (
                    <motion.button
                      key={c.id}
                      type="button"
                      disabled={wrong}
                      variants={{ hide: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      onClick={() => {
                        if (wrong || !onChoose) return;
                        sound.playClick();
                        onChoose(c.id);
                      }}
                      className={`group w-full min-h-[52px] text-left pl-3 pr-4 py-2.5 rounded-2xl flex items-start gap-3 transition ${
                        wrong
                          ? 'bg-slate-100/80 text-slate-400'
                          : 'bg-white text-slate-800 shadow-[0_6px_18px_-8px_rgba(60,40,10,0.35)] ring-1 ring-amber-900/[0.06] hover:ring-emerald-400 hover:bg-emerald-50 active:scale-[0.99]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-7 h-7 rounded-full text-[13px] font-black flex items-center justify-center shrink-0 ${
                          wrong ? 'bg-slate-200 text-slate-400' : 'bg-emerald-500 text-white group-hover:scale-110 transition-transform'
                        }`}
                      >
                        {wrong ? <X className="w-4 h-4" strokeWidth={3} /> : i + 1}
                      </span>
                      <span className={`flex-1 text-[15px] sm:text-[16px] leading-[1.5] font-semibold ${wrong ? 'line-through' : ''}`}>{c.label}</span>
                      {tried && (
                        <span className="mt-0.5 shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold">
                          <Check className="w-3 h-3" /> 해 봄
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {done && !choices && (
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
