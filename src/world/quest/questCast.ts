import { SPEAKERS } from '../data';
import type { Expression, Look } from '../data';

/*
 * 갈등 퀘스트(3단계)를 대화 장면으로 보여 줄 때의 무대·배역.
 * 퀘스트 내용(상황·대사·선택지·해설)은 data/curriculumData.ts의 SCENARIO_QUESTS를 그대로 씀.
 * 좌표: x 오른쪽, z 카메라 쪽. 나는 왼쪽, 상대는 오른쪽에서 마주 봄
 */

export type QuestSetId = 'soccer' | 'online' | 'classroom' | 'corridor' | 'gym' | 'chat';
export type CastPose = 'stand' | 'sit';

export interface CastMember {
  look: Look;
  x: number;
  z: number;
  /** 바라보는 방향(라디안, 0이면 카메라 쪽) */
  rot: number;
  pose?: CastPose;
  expr: Expression;
}

export interface QuestCast {
  set: QuestSetId;
  place: string;
  /** 대화창 이름표 색 */
  tag: string;
  me: { x: number; z: number; rot: number; prop?: Look['prop']; expr?: Expression };
  opponent: CastMember | null;
  /** 상대 말고 마음을 읽어 줄 친구(태윤, 민준) */
  friend: (CastMember & { name: string }) | null;
  extras: (CastMember & { laughing?: boolean })[];
  /** 고른 대답에 따라 바뀌는 표정 */
  after: (best: boolean) => { opponent?: Expression; friend?: Expression; me: Expression; opponentPutsAway?: boolean };
  /** 카메라가 바라보는 중심 */
  focus: [number, number];
  /** 마음 읽기 대상(상대, 나, 친구) */
  mindTarget: 'opponent' | 'me' | 'friend';
  /** 교실 칠판 글씨 */
  board?: [string, string];
  /** 교실 책상 배치(없으면 기본 배치) */
  desks?: { x: number; z: number; rot?: number; stuff?: boolean }[];
  /** 탁마관 매트 깔기 */
  mat?: boolean;
}

const kid = (suit: string, hairStyle: Look['hairStyle'], extra: Partial<Look> = {}): Look => ({
  suit,
  skin: '#FFD9BC',
  hair: '#1A1A22',
  hairStyle,
  ...extra
});

const L = Math.PI / 2; // 오른쪽(+x)을 봄
const R = -Math.PI / 2; // 왼쪽(-x)을 봄

export const QUEST_CAST: Record<string, QuestCast> = {
  quest_soccer: {
    set: 'soccer',
    place: '점심시간 · 영천중 운동장',
    tag: '#B91C1C',
    me: { x: -0.95, z: 0.35, rot: L - 0.45 },
    opponent: { look: kid('#B91C1C', 'short'), x: 0.95, z: 0.1, rot: R + 0.4, expr: 'angry' },
    friend: null,
    extras: [
      { look: kid('#B91C1C', 'side'), x: 3.6, z: -3.2, rot: R + 0.6, expr: 'worried' },
      { look: kid('#1E8A4E', 'buzz'), x: -3.4, z: -3.8, rot: L - 0.3, expr: 'happy' },
      { look: kid('#1E8A4E', 'short'), x: -4.6, z: -3.0, rot: L - 0.2, expr: 'happy' }
    ],
    after: (best) => (best ? { opponent: 'calm', me: 'happy' } : { opponent: 'angry', me: 'worried' }),
    focus: [0, 0],
    mindTarget: 'opponent'
  },
  quest_gaming: {
    set: 'online',
    place: '방과 후 · 온라인 게임 음성 채팅',
    tag: '#6D28D9',
    me: { x: -1.05, z: 0.35, rot: L - 0.5, prop: 'headset' },
    opponent: { look: kid('#4C1D95', 'side', { prop: 'headset' }), x: 1.05, z: 0.1, rot: R + 0.45, expr: 'angry' },
    friend: null,
    extras: [
      { look: kid('#0E7490', 'buzz', { prop: 'headset' }), x: 3.3, z: -2.4, rot: R + 0.7, expr: 'worried' },
      { look: kid('#9D174D', 'short', { prop: 'headset' }), x: -3.2, z: -2.6, rot: L - 0.6, expr: 'neutral' }
    ],
    after: (best) => (best ? { opponent: 'worried', me: 'calm' } : { opponent: 'angry', me: 'worried' }),
    focus: [0, 0],
    mindTarget: 'opponent'
  },
  quest_groupwork: {
    set: 'classroom',
    place: '과학 시간 · 1학년 교실',
    tag: '#15803D',
    me: { x: -0.85, z: 0.55, rot: L - 0.35 },
    opponent: { look: kid('#15803D', 'side', { prop: 'phone' }), x: 1.05, z: 0.05, rot: R + 0.55, pose: 'sit', expr: 'neutral' },
    friend: null,
    extras: [{ look: kid('#7A8394', 'short'), x: -3.3, z: -2.6, rot: 0.4, pose: 'sit', expr: 'neutral' }],
    // 좋은 대답을 들으면 진호가 폰을 주머니에 넣음
    after: (best) => (best ? { opponent: 'calm', me: 'happy', opponentPutsAway: true } : { opponent: 'angry', me: 'worried' }),
    focus: [0.05, -0.1],
    mindTarget: 'opponent'
  },
  quest_corridor: {
    set: 'corridor',
    place: '쉬는 시간 · 1학년 복도',
    tag: '#C2410C',
    me: { x: -0.95, z: 0.35, rot: L - 0.45 },
    opponent: { look: kid('#C2410C', 'buzz'), x: 0.95, z: 0.1, rot: R + 0.4, expr: 'happy' },
    friend: null,
    extras: [
      { look: kid('#2C5BD0', 'side'), x: 3.4, z: -1.9, rot: R + 0.9, expr: 'worried' },
      { look: kid('#7A8394', 'short'), x: 4.3, z: -2.3, rot: R + 0.7, expr: 'neutral' }
    ],
    after: (best) => (best ? { opponent: 'worried', me: 'calm' } : { opponent: 'angry', me: 'worried' }),
    focus: [0, 0],
    mindTarget: 'me'
  },
  quest_teampick: {
    set: 'gym',
    place: '체육 시간 · 탁마관',
    tag: '#D97706',
    me: { x: -1.25, z: 0.5, rot: L - 0.35 },
    opponent: { look: kid('#D97706', 'short', { prop: 'ball' }), x: 0.35, z: 0.05, rot: R + 0.35, expr: 'happy' },
    friend: { name: '태윤', look: kid('#7A8394', 'side'), x: 2.55, z: -0.9, rot: R + 0.75, expr: 'worried' },
    extras: [
      { look: kid('#D97706', 'buzz'), x: -0.9, z: -1.7, rot: 0.3, expr: 'happy' },
      { look: kid('#D97706', 'side'), x: 0.3, z: -2.1, rot: 0.1, expr: 'neutral' },
      { look: kid('#B91C1C', 'short'), x: 4.4, z: -3.4, rot: -0.5, expr: 'neutral' },
      { look: kid('#B91C1C', 'buzz'), x: 5.3, z: -2.8, rot: -0.6, expr: 'neutral' }
    ],
    after: (best) => (best ? { opponent: 'calm', friend: 'happy', me: 'happy' } : { opponent: 'happy', friend: 'worried', me: 'worried' }),
    focus: [0.55, -0.25],
    mindTarget: 'friend'
  },
  quest_photo: {
    set: 'chat',
    place: '쉬는 시간 · 반 단톡방',
    tag: '#0F766E',
    me: { x: -0.75, z: 0.55, rot: 0.35, prop: 'phone' },
    opponent: null,
    friend: { name: '민준', look: kid('#0F766E', 'short', { prop: 'phone' }), x: 1.55, z: -0.75, rot: R + 0.5, pose: 'sit', expr: 'worried' },
    extras: [
      { look: kid('#B45309', 'buzz', { prop: 'phone' }), x: -2.9, z: -2.3, rot: 0.5, expr: 'happy', laughing: true },
      { look: kid('#4338CA', 'side', { prop: 'phone' }), x: -1.9, z: -2.9, rot: 0.2, expr: 'happy', laughing: true }
    ],
    after: (best) => (best ? { friend: 'happy', me: 'happy' } : { friend: 'worried', me: 'worried' }),
    focus: [0.35, -0.2],
    mindTarget: 'friend'
  },

  /* ---------- 2단계 감정조절(6초 쿨다운) 장면 ---------- */

  // 탁마관 매트: 김진균 선생님과 6초 숨 고르기
  cool_gym: {
    set: 'gym',
    place: '체육 시간 · 탁마관 매트',
    tag: SPEAKERS.coach.tag,
    mat: true,
    me: { x: -0.85, z: 0.45, rot: L - 0.45 },
    opponent: { look: SPEAKERS.coach.look!, x: 0.95, z: 0.15, rot: R + 0.4, expr: 'happy' },
    friend: null,
    extras: [
      { look: SPEAKERS.doyun.look!, x: 3.5, z: -2.3, rot: R + 0.9, pose: 'sit', expr: 'calm' },
      { look: kid('#1E8A4E', 'buzz'), x: -3.7, z: -2.7, rot: L - 0.2, expr: 'happy' }
    ],
    after: (best) => ({ opponent: 'happy', me: best ? 'happy' : 'calm' }),
    focus: [0, 0],
    mindTarget: 'me'
  },
  // 감정 퀴즈 1: 나만 빼고 주말에 논 걸 알았을 때
  cool_q1: {
    set: 'classroom',
    place: '월요일 아침 · 1학년 교실',
    tag: '#64748B',
    board: ['월요일 1교시', '주말 잘 보냈나요?'],
    desks: [
      { x: -3.0, z: -1.7, rot: 0.4, stuff: true },
      { x: -1.6, z: -2.4 }
    ],
    me: { x: -0.75, z: 0.45, rot: 0.55, prop: 'phone', expr: 'worried' },
    opponent: null,
    friend: null,
    extras: [
      { look: kid('#B45309', 'buzz'), x: 1.25, z: -1.35, rot: 0.75, expr: 'happy', laughing: true },
      { look: kid('#0E7490', 'side'), x: 2.65, z: -1.45, rot: -0.75, expr: 'happy', laughing: true },
      { look: kid('#9D174D', 'short'), x: 1.95, z: -2.2, rot: 0, expr: 'happy', laughing: true }
    ],
    after: () => ({ me: 'calm' }),
    focus: [0.35, -0.3],
    mindTarget: 'me'
  },
  // 감정 퀴즈 2: 발표하다 목소리가 갈라졌을 때
  cool_q2: {
    set: 'classroom',
    place: '수업 시간 · 1학년 교실',
    tag: '#64748B',
    board: ['모둠 발표', '우리 동네 자랑하기'],
    desks: [
      { x: -2.02, z: -0.43, rot: 1.95 },
      { x: 2.02, z: -0.43, rot: -1.95, stuff: true },
      { x: -2.78, z: -1.54, rot: 1.47 },
      { x: 2.88, z: -1.46, rot: -1.5 }
    ],
    me: { x: 0, z: -1.25, rot: 0, expr: 'worried' },
    opponent: null,
    friend: null,
    extras: [
      { look: kid('#B91C1C', 'short'), x: -2.6, z: -0.2, rot: 1.95, pose: 'sit', expr: 'happy', laughing: true },
      { look: kid('#15803D', 'buzz'), x: 2.6, z: -0.2, rot: -1.95, pose: 'sit', expr: 'happy', laughing: true },
      { look: kid('#4338CA', 'side'), x: -3.4, z: -1.6, rot: 1.47, pose: 'sit', expr: 'happy', laughing: true },
      { look: kid('#C2410C', 'short'), x: 3.5, z: -1.5, rot: -1.5, pose: 'sit', expr: 'happy', laughing: true }
    ],
    after: () => ({ me: 'calm' }),
    focus: [0, -0.35],
    mindTarget: 'me'
  },
  // 감정 퀴즈 3: 친구가 새 축구화를 자랑할 때
  cool_q3: {
    set: 'soccer',
    place: '점심시간 · 영천중 운동장',
    tag: '#64748B',
    me: { x: -0.95, z: 0.35, rot: L - 0.45, expr: 'angry' },
    opponent: { look: kid('#0E7490', 'short', { prop: 'ball' }), x: 0.95, z: 0.1, rot: R + 0.4, expr: 'happy' },
    friend: null,
    extras: [
      { look: kid('#B91C1C', 'buzz'), x: 3.5, z: -3.0, rot: R + 0.6, expr: 'happy' },
      { look: kid('#1E8A4E', 'side'), x: -3.6, z: -3.4, rot: L - 0.3, expr: 'neutral' }
    ],
    after: () => ({ me: 'calm', opponent: 'happy' }),
    focus: [0, 0],
    mindTarget: 'me'
  }
};
