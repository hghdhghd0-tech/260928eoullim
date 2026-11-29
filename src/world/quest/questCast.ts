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
  me: { x: number; z: number; rot: number; prop?: Look['prop'] };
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
  }
};
