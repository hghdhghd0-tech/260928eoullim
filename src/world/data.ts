/*
 * 입체 운동장·체육관 탐험 화면의 데이터
 * - 장면 두 개(운동장 field, 체육관 gym)와 그 사이 문
 * - 스테이지마다 만나는 친구·선생님(NPC)과 대사
 * 좌표 단위는 3D 공간의 1m 정도. x는 오른쪽, z는 화면 앞쪽(카메라 쪽)
 */

export type SceneId = 'field' | 'gym';
export type Expression = 'neutral' | 'happy' | 'angry' | 'worried' | 'calm';
export type Pose = 'stand' | 'sit';
export type HairStyle = 'short' | 'spiky' | 'side' | 'buzz' | 'cap';

export interface Look {
  suit: string; // 트레이닝복 색
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  teacher?: boolean;
  prop?: 'ball' | 'towel' | 'paddle' | 'whistle' | 'phone' | 'headset' | 'racket';
}

export interface Speaker {
  name: string;
  tag: string; // 대화창 이름표 색
  look?: Look;
}

// 학생이 고르는 체육복 색(참고 그림: 파랑·남색·초록·자주·회색 트레이닝복)
export const SUIT_COLORS: { id: string; name: string; color: string }[] = [
  { id: 'navy', name: '남색', color: '#1F2B5E' },
  { id: 'blue', name: '파랑', color: '#2C5BD0' },
  { id: 'green', name: '초록', color: '#1E8A4E' },
  { id: 'maroon', name: '자주', color: '#8C2D59' },
  { id: 'grey', name: '회색', color: '#7A8394' }
];

// 고른 색의 '다섯 친구' 그림 속 친구와 비슷한 머리(색·모양)로
const PLAYER_HAIR: Record<string, { hair: string; hairStyle: HairStyle }> = {
  '#1F2B5E': { hair: '#15151B', hairStyle: 'spiky' },
  '#2C5BD0': { hair: '#15151B', hairStyle: 'short' },
  '#1E8A4E': { hair: '#15151B', hairStyle: 'short' },
  '#8C2D59': { hair: '#5E3431', hairStyle: 'side' },
  '#7A8394': { hair: '#5C4232', hairStyle: 'side' }
};
export const PLAYER_LOOK = (suit: string): Look => ({ suit, skin: '#FFD9BC', ...(PLAYER_HAIR[suit] ?? PLAYER_HAIR['#1F2B5E']) });

export const SPEAKERS: Record<string, Speaker> = {
  coach: {
    name: '김진균 선생님',
    tag: '#F59E0B',
    look: { suit: '#2A2F38', skin: '#F4CCA6', hair: '#1F2937', hairStyle: 'cap', teacher: true, prop: 'whistle' }
  },
  doyun: {
    name: '도윤',
    tag: '#BE185D',
    look: { suit: '#8C2D59', skin: '#FFDAB9', hair: '#5E3431', hairStyle: 'side', prop: 'towel' }
  },
  siwoo: {
    name: '시우',
    tag: '#4F46E5',
    look: { suit: '#2C5BD0', skin: '#F8D2AE', hair: '#141416', hairStyle: 'short', prop: 'ball' }
  },
  junseo: {
    name: '준서',
    tag: '#15803D',
    look: { suit: '#1E8A4E', skin: '#FFDCC0', hair: '#18181B', hairStyle: 'spiky' }
  },
  taemin: {
    name: '태민',
    tag: '#475569',
    look: { suit: '#7A8394', skin: '#F9D4B2', hair: '#5C4232', hairStyle: 'buzz' }
  },
  gunwoo: {
    name: '건우',
    tag: '#0F766E',
    look: { suit: '#1F2B5E', skin: '#F3C9A3', hair: '#111114', hairStyle: 'short', prop: 'ball' }
  },
  yuchan: {
    name: '유찬',
    tag: '#7C3AED',
    look: { suit: '#5B3E96', skin: '#FFD7B5', hair: '#292524', hairStyle: 'side', prop: 'paddle' }
  },
  minho: {
    name: '민호',
    tag: '#E11D48',
    look: { suit: '#B42335', skin: '#FBD3B0', hair: '#17171C', hairStyle: 'spiky', prop: 'racket' }
  },
  sign: { name: '안내판', tag: '#64748B' },
  me: { name: '나', tag: '#10B981' }
};

/* ---------- 장면 배치 ---------- */

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface SceneLayout {
  id: SceneId;
  title: string;
  bounds: Box;
  boxes: Box[];
  circles: Circle[];
  spawn: [number, number];
  door: { x: number; z: number; r: number; label: string; to: SceneId; arrive: [number, number] };
  // 체육관 무대처럼 올라설 수 있는 곳
  raised?: { box: Box; height: number }[];
}

// 트랙 아래 잔디밭 배드민턴 코트(쉬는 시간 이벤트). 네트는 x = netX에 z 방향으로 걸림
export const COURT = { netX: 0.4, cz: 9.4, half: 4.0, halfW: 1.1, netH: 1.55 };

// 탁마관 탁구대(쉬는 시간 탁구 이벤트). 긴 쪽이 x 방향. L 길이, W 너비, H 높이(실제 규격 2.74 × 1.525 × 0.76m)
export const TT = { x: 7.0, z: 4.2, L: 2.74, W: 1.52, H: 0.76, netH: 0.155 };
export const TT2 = { x: 7.0, z: -0.9 }; // 옆 탁구대(나란히, 탁구 화면을 가리지 않게 조금 떨어뜨림)

// 운동장 나무 위치(충돌 판정도 같이 씀). 영천중학교 항공사진처럼 도로 쪽(앞)과 오른쪽에 나무 줄
export const FIELD_TREES: { x: number; z: number; s: number; kind: 'round' | 'pine' | 'autumn' | 'yellow' }[] = [
  { x: -19.0, z: -4.8, s: 1.15, kind: 'pine' },
  { x: -18.8, z: 10.8, s: 1.0, kind: 'round' },
  { x: -13.6, z: 12.4, s: 0.9, kind: 'autumn' },
  { x: -4.6, z: 12.3, s: 1.0, kind: 'round' },
  { x: 0.4, z: 12.5, s: 0.85, kind: 'autumn' },
  { x: 5.4, z: 12.3, s: 1.05, kind: 'round' },
  { x: 9.8, z: 12.5, s: 0.8, kind: 'yellow' },
  { x: 19.0, z: 6.2, s: 0.95, kind: 'round' },
  { x: 19.1, z: 1.0, s: 0.85, kind: 'autumn' },
  { x: 19.0, z: -4.2, s: 0.9, kind: 'round' },
  { x: -8.4, z: -8.2, s: 0.75, kind: 'pine' },
  { x: 19.0, z: -8.6, s: 0.8, kind: 'yellow' }
];

export const FIELD: SceneLayout = {
  id: 'field',
  title: '영천중 운동장',
  bounds: { minX: -19.3, maxX: 19.3, minZ: -13.2, maxZ: 12.9 },
  boxes: [
    { minX: -8.2, maxX: 19.6, minZ: -14, maxZ: -10.4 }, // 본관
    { minX: -19.6, maxX: -9.3, minZ: -14, maxZ: -6.35 }, // 체육관 건물
    { minX: -7.2, maxX: 18.2, minZ: -10.4, maxZ: -8.05 }, // 차양 스탠드
    { minX: -8.6, maxX: -7.5, minZ: -0.5, maxZ: 2.1 }, // 왼쪽 골대
    { minX: 14.5, maxX: 15.6, minZ: -0.5, maxZ: 2.1 }, // 오른쪽 골대
    { minX: 16.4, maxX: 18.9, minZ: 9.4, maxZ: 11.7 }, // 배움터 지킴이실
    { minX: -11.0, maxX: -7.6, minZ: 9.0, maxZ: 13 }, // 수석 전시대
    { minX: COURT.netX - 0.08, maxX: COURT.netX + 0.08, minZ: COURT.cz - COURT.halfW - 0.15, maxZ: COURT.cz + COURT.halfW + 0.15 } // 배드민턴 네트
  ],
  circles: [
    ...FIELD_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.55 * t.s + 0.1 })),
    { x: -15.25, z: -3.3, r: 0.45 }, // 농구대
    { x: -15.25, z: 7.9, r: 0.45 },
    { x: 12.4, z: 12.9, r: 0.6 }, // 정문 기둥
    { x: 15.8, z: 12.9, r: 0.6 }
  ],
  spawn: [12.2, 10.0],
  door: { x: -12.2, z: -5.95, r: 0.85, label: '탁마관', to: 'gym', arrive: [-11.4, 7] }
};

export const GYM: SceneLayout = {
  id: 'gym',
  title: '탁마관',
  bounds: { minX: -13.3, maxX: 13.3, minZ: -8.55, maxZ: 8.7 },
  boxes: [
    { minX: TT.x - TT.L / 2 - 0.05, maxX: TT.x + TT.L / 2 + 0.05, minZ: TT.z - TT.W / 2 - 0.05, maxZ: TT.z + TT.W / 2 + 0.05 }, // 탁구대 1
    { minX: TT2.x - TT.L / 2 - 0.05, maxX: TT2.x + TT.L / 2 + 0.05, minZ: TT2.z - TT.W / 2 - 0.05, maxZ: TT2.z + TT.W / 2 + 0.05 }, // 탁구대 2
    { minX: 11.6, maxX: 13.4, minZ: 6.6, maxZ: 8.4 }, // 공 바구니
    { minX: -13.4, maxX: -12.2, minZ: -8.6, maxZ: -6.6 } // 매트 더미
  ],
  circles: [
    { x: -12.85, z: 1.6, r: 0.8 }, // 왼쪽 농구대
    { x: 12.85, z: 1.6, r: 0.8 }, // 오른쪽 농구대
    { x: 13.4, z: -6, r: 0.3 }, // 관람석 기둥
    { x: 13.4, z: -1, r: 0.3 },
    { x: 13.4, z: 4, r: 0.3 }
  ],
  spawn: [-11.4, 7],
  door: { x: -12.95, z: 7, r: 0.8, label: '운동장', to: 'field', arrive: [-12.2, -4.5] },
  raised: [
    { box: { minX: -7, maxX: 7, minZ: -8.6, maxZ: -5.6 }, height: 1.1 },
    { box: { minX: -10.06, maxX: -5.54, minZ: 2.24, maxZ: 6.36 }, height: 0.12 }
  ]
};

export const SCENES: Record<SceneId, SceneLayout> = { field: FIELD, gym: GYM };

/* ---------- 스테이지 스테이션 ---------- */

export interface NpcPlacement {
  id: string; // SPEAKERS 키
  scene: SceneId;
  x: number;
  z: number;
  facing: number; // y축 회전(라디안), 0이면 카메라 쪽(+z)을 봄
  pose?: Pose | 'bench';
}

export interface Station {
  stage: number; // 0~4 (App의 STAGE_ORDER 인덱스)
  title: string;
  place: string; // 다음 할 일 안내에 쓰는 장소 이름
  scene: SceneId;
  x: number;
  z: number;
  npcs: string[];
  badge: string;
  skill: string;
  todo: string;
}

export const STATIONS: Station[] = [
  {
    stage: 0,
    title: '마음 체크인',
    place: '정문 앞',
    scene: 'field',
    x: 9.4,
    z: 7.4,
    npcs: ['coach'],
    badge: '마음 체크 배지',
    skill: '자기존중감',
    todo: '정문 앞 김진균 선생님과 인사하기'
  },
  {
    stage: 1,
    title: '6초 쿨다운 존',
    place: '탁마관 매트',
    scene: 'gym',
    x: -7.6,
    z: 4.3,
    npcs: ['doyun'],
    badge: '쿨다운 배지',
    skill: '감정조절',
    todo: '탁마관 매트의 도윤이와 숨 고르기'
  },
  {
    stage: 2,
    title: '갈등 해결 경기장',
    place: '운동장 가운데',
    scene: 'field',
    x: 3.5,
    z: 0.8,
    npcs: ['siwoo', 'junseo'],
    badge: '갈등 해결 배지',
    skill: '공감·갈등해결',
    todo: '운동장 가운데 시우·준서 화해 돕기'
  },
  {
    stage: 3,
    title: '존중 카드 공방',
    place: '차양 스탠드',
    scene: 'field',
    x: 6,
    z: -8.25,
    npcs: ['taemin'],
    badge: '존중 대화 배지',
    skill: '의사소통',
    todo: '스탠드에 앉은 태민이 고민 들어 주기'
  },
  {
    stage: 4,
    title: '어울림 시상대',
    place: '탁마관 무대',
    scene: 'gym',
    x: 0,
    z: -6.3,
    npcs: ['coach'],
    badge: '',
    skill: '',
    todo: '탁마관 무대 시상식에 가기'
  }
];

// 지금 진행 단계(current)에 따라 NPC가 서 있는 곳
export const npcPlacements = (current: number): NpcPlacement[] => {
  const final = current >= 4;
  const list: NpcPlacement[] = [
    final
      ? { id: 'coach', scene: 'gym', x: 1.7, z: -6.7, facing: 0 }
      : { id: 'coach', scene: 'field', x: 9.4, z: 7.4, facing: 0.7 },
    final
      ? { id: 'doyun', scene: 'gym', x: -3.4, z: -2.9, facing: 0.5 }
      : { id: 'doyun', scene: 'gym', x: -7.6, z: 4.3, facing: 0.2, pose: 'sit' },
    final
      ? { id: 'siwoo', scene: 'gym', x: -1.3, z: -2.4, facing: 0.2 }
      : { id: 'siwoo', scene: 'field', x: 2.3, z: 0.8, facing: Math.PI / 2 },
    final
      ? { id: 'junseo', scene: 'gym', x: 1.3, z: -2.4, facing: -0.2 }
      : { id: 'junseo', scene: 'field', x: 4.7, z: 0.8, facing: -Math.PI / 2 },
    final
      ? { id: 'taemin', scene: 'gym', x: 3.4, z: -2.9, facing: -0.5 }
      : { id: 'taemin', scene: 'field', x: 6, z: -8.25, facing: 0, pose: 'bench' },
    { id: 'gunwoo', scene: 'field', x: -14.4, z: 3.2, facing: 0.5 },
    // 탁구대 끝에서 라켓 위로 공을 톡톡 튀기며 같이 칠 친구를 기다림(선택 이벤트)
    { id: 'yuchan', scene: 'gym', x: TT.x + TT.L / 2 + 0.62, z: TT.z + 0.55, facing: -0.95 },
    // 배드민턴 코트 옆에서 혼자 셔틀콕을 튀기며 같이 칠 친구를 기다림(선택 이벤트)
    { id: 'minho', scene: 'field', x: 3.3, z: 10.95, facing: 0.35 }
  ];
  return list;
};

/* ---------- 대사 ---------- */

export type DialogueAction =
  | { type: 'next'; to?: string }
  | { type: 'close' }
  | { type: 'enter'; stage: number }
  | { type: 'breathe' }
  | { type: 'guide' } // 길 안내 화살표를 크게 깜빡여 보여 주기(학생이 직접 걸어감)
  | { type: 'badminton' } // 민호와 배드민턴 미니게임 시작
  | { type: 'pingpong' }; // 유찬이와 탁구 미니게임 시작

export interface DialogueChoice {
  label: string;
  action: DialogueAction;
}

export interface DialogueLine {
  id?: string;
  speaker: string; // SPEAKERS 키
  text: string; // [[강조]] 표시 가능
  expr?: Expression;
  choices?: DialogueChoice[];
  then?: DialogueAction; // 선택지가 없을 때 다음 동작(기본: 다음 줄)
}

export type StationState = 'locked' | 'current' | 'cleared';

interface DialogueContext {
  name: string;
  current: number; // 지금 열려 있는 가장 높은 스테이지
  badges: number;
  breathDone: boolean;
}

const close: DialogueAction = { type: 'close' };
const enter = (stage: number): DialogueAction => ({ type: 'enter', stage });
const goto = (to: string): DialogueAction => ({ type: 'next', to });

export const TUTORIAL = (ctx: DialogueContext): DialogueLine[] => [
  { speaker: 'coach', expr: 'happy', text: `${ctx.name}, [[영천중 운동장]]에 온 걸 환영해! 체육 맡은 [[김진균 선생님]]이야. 마음 체크인도 잘했어.` },
  {
    speaker: 'coach',
    expr: 'happy',
    text: '가고 싶은 곳을 [[톡 누르면]] 그쪽으로 걸어가. 왼쪽 아래 [[스틱]]을 누른 채 끌어도 돼. 머리 위에 [[느낌표(!)]]가 뜬 친구가 도움이 필요한 친구야.'
  },
  {
    speaker: 'coach',
    expr: 'neutral',
    text: '오늘 목표는 친구들의 고민을 함께 풀고 [[배지 4개]]를 모으는 거야. 다 모으면 [[탁마관]] 무대에서 시상식이 열려!'
  },
  {
    speaker: 'coach',
    expr: 'worried',
    text: '첫 번째 친구 도윤이는 [[탁마관 매트]]에 앉아 있어. 축구를 하다가 잔뜩 화가 났대. 발밑의 [[노란 화살표]]를 따라가 볼래?',
    choices: [
      { label: '네, 가 볼게요!', action: { type: 'guide' } },
      { label: '운동장부터 둘러볼래요', action: close }
    ]
  }
];

const nextTodo = (current: number) => STATIONS[Math.min(current, 4)];

export const stationDialogue = (stage: number, state: StationState, ctx: DialogueContext): DialogueLine[] => {
  switch (stage) {
    case 0: {
      const t = nextTodo(ctx.current);
      return [
        {
          speaker: 'coach',
          expr: 'happy',
          text: '마음 날씨는 하루에도 몇 번씩 바뀌어. 처음이랑 기분이 달라졌다면 [[다시 체크]]해도 괜찮아.',
          choices: [
            { label: '다음엔 어디로 가요?', action: goto('hint') },
            { label: '마음 체크인 다시 하기', action: enter(0) },
            { label: '괜찮아요!', action: close }
          ]
        },
        {
          id: 'hint',
          speaker: 'coach',
          expr: 'neutral',
          text:
            ctx.current >= 4
              ? '배지 네 개를 다 모았구나! [[탁마관 무대]]로 가 봐. 다들 기다리고 있어.'
              : `[[${t.place}]]로 가 봐. ${t.todo.replace(/^.*?의 |^.*? /, '')}! 발밑의 [[노란 화살표]]가 가는 길을 알려 줄 거야.`,
          choices: [{ label: '화살표 따라 가 볼게요!', action: { type: 'guide' } }]
        }
      ];
    }
    case 1: {
      if (state === 'cleared') {
        return [
          {
            speaker: 'doyun',
            expr: 'happy',
            text: '아까 진짜 고마웠어! 화날 땐 속으로 [[하나, 둘, 셋]] 세는 거 안 잊을게.',
            choices: [
              { label: '한 번 더 숨 고르기', action: { type: 'breathe' } },
              { label: '쿨다운 존 다시 하기', action: enter(1) },
              { label: '응, 또 보자!', action: close }
            ]
          }
        ];
      }
      if (ctx.breathDone) {
        return [
          {
            speaker: 'doyun',
            expr: 'calm',
            text: '아까 숨 고르기 덕분에 많이 나아졌어. 이제 [[감정에 이름 붙이기]]도 같이 해 볼래?',
            choices: [
              { label: '좋아, 쿨다운 존 입장!', action: enter(1) },
              { label: '숨 한 번 더 고르기', action: { type: 'breathe' } },
              { label: '조금 이따 할게', action: close }
            ]
          }
        ];
      }
      return [
        { speaker: 'doyun', expr: 'angry', text: '아, 진짜 짜증 나! 축구 하다가 [[나 때문에]] 우리 팀이 졌어.' },
        {
          speaker: 'doyun',
          expr: 'angry',
          text: '가슴이 막 뜨겁고, 아무한테나 소리 지를 것 같아.',
          choices: [
            { label: '같이 6초 숨 고르기 해 볼래?', action: goto('try') },
            { label: '이따 다시 올게', action: close }
          ]
        },
        { id: 'try', speaker: 'doyun', expr: 'worried', text: '숨 쉬는 걸로 화가 풀린다고? ...알았어, 한번 해 볼게.' },
        {
          speaker: 'doyun',
          expr: 'worried',
          text: '네가 먼저 해 봐. 내가 [[따라 할게]].',
          then: { type: 'breathe' }
        }
      ];
    }
    case 2: {
      if (state === 'locked') {
        return [
          { speaker: 'siwoo', expr: 'angry', text: '지금 우리 둘이 얘기 중이야. 좀 이따 와 줄래?' },
          {
            speaker: 'junseo',
            expr: 'worried',
            text: '(작은 목소리로) 먼저 [[탁마관에 있는 도윤이]]부터 도와줘. 걔가 더 급해 보였어.',
            then: close
          }
        ];
      }
      if (state === 'cleared') {
        return [
          { speaker: 'siwoo', expr: 'happy', text: '덕분에 다시 같은 팀이 됐어! 화났을 땐 먼저 [[상대 마음]]부터 읽어 보기!' },
          {
            speaker: 'junseo',
            expr: 'happy',
            text: '다음 경기엔 패스 많이 할게. 고마워!',
            choices: [
              { label: '갈등 해결 경기장 다시 하기', action: enter(2) },
              { label: '응, 파이팅!', action: close }
            ]
          }
        ];
      }
      return [
        { speaker: 'siwoo', expr: 'angry', text: '야, 네가 패스만 했어도 [[이겼잖아]]!' },
        {
          speaker: 'junseo',
          expr: 'angry',
          text: '너도 아까 공 혼자 몰고 갔거든?',
          choices: [
            { label: '둘 다 잠깐! 무슨 일이야?', action: goto('stop') },
            { label: '(못 본 척 지나간다)', action: goto('pass') }
          ]
        },
        {
          id: 'pass',
          speaker: 'junseo',
          expr: 'worried',
          text: '...저기, 그냥 가지 말고 [[조금만 도와주면]] 안 될까?',
          choices: [
            { label: '알았어, 무슨 일인데?', action: goto('stop') },
            { label: '미안, 이따 올게', action: close }
          ]
        },
        { id: 'stop', speaker: 'siwoo', expr: 'worried', text: '...미안. 큰 소리 내서. 지고 나니까 너무 [[분해서]] 그랬어.' },
        {
          speaker: 'junseo',
          expr: 'calm',
          text: '경기하다 보면 이런 일 진짜 많잖아. 이럴 때 [[어떻게 말해야]] 안 싸우는지 같이 연습해 볼래?',
          choices: [
            { label: '좋아, 갈등 해결 경기장 입장!', action: enter(2) },
            { label: '조금 이따 할게', action: close }
          ]
        }
      ];
    }
    case 3: {
      if (state === 'locked') {
        return [
          {
            speaker: 'taemin',
            expr: 'worried',
            text: '나도 고민이 하나 있는데... 지금 돕고 있는 친구 일부터 끝내고 와 줄래? [[여기서 기다릴게]].',
            then: close
          }
        ];
      }
      if (state === 'cleared') {
        return [
          {
            speaker: 'taemin',
            expr: 'happy',
            text: '카드처럼 말했더니 친구가 바로 "미안, 몰랐어" 하더라. [[진짜 고마워]]!',
            choices: [
              { label: '존중 카드 공방 다시 하기', action: enter(3) },
              { label: '잘됐다!', action: close }
            ]
          }
        ];
      }
      return [
        { speaker: 'taemin', expr: 'worried', text: '친구한테 [[서운한 게]] 있는데, 말하면 싸움 날까 봐 그냥 참고 있어.' },
        {
          speaker: 'taemin',
          expr: 'worried',
          text: '"너는 맨날 왜 그래?" 이렇게 말하면 분명 싸우겠지? 다른 방법 없을까?',
          choices: [
            { label: '나-전달법으로 말해 보자', action: goto('how') },
            { label: '그냥 참는 게 낫지 않아?', action: goto('hold') }
          ]
        },
        {
          id: 'hold',
          speaker: 'taemin',
          expr: 'worried',
          text: '계속 참았더니 그 친구랑 말하기도 싫어졌어. [[참기만 하는 것]]도 답은 아닌 것 같아.',
          choices: [{ label: '그럼 나-전달법으로 말해 보자', action: goto('how') }]
        },
        {
          id: 'how',
          speaker: 'taemin',
          expr: 'calm',
          text: '[[있었던 일, 내 마음, 부탁]]을 차례로 말하면 된다고? 카드로 같이 맞춰 줘!',
          choices: [
            { label: '좋아, 존중 카드 공방 입장!', action: enter(3) },
            { label: '조금 이따 할게', action: close }
          ]
        }
      ];
    }
    default: {
      if (state === 'locked') {
        return [
          {
            speaker: 'sign',
            text: `어울림 시상식 준비 중! [[배지 4개]]를 모으면 무대에 올라갈 수 있어요. (지금 ${ctx.badges}/4)`,
            then: close
          }
        ];
      }
      return [
        { speaker: 'coach', expr: 'happy', text: `${ctx.name}, 배지 네 개를 다 모았구나! 친구들이 모두 [[너를 기다리고]] 있었어.` },
        {
          speaker: 'coach',
          expr: 'happy',
          text: '오늘 너는 화난 친구와 [[숨을 골랐고]], 다투던 친구들의 [[마음을 읽었고]], 서운한 마음을 [[존중하는 말]]로 전하게 도왔어.'
        },
        {
          speaker: 'coach',
          expr: 'happy',
          text: '이제 무대에 올라 너만의 [[어울림 약속]]을 남겨 볼까?',
          choices: [
            { label: '시상대에 올라가기', action: enter(4) },
            { label: '조금 더 둘러볼게요', action: close }
          ]
        }
      ];
    }
  }
};

// 스테이지와 상관없이 말을 걸 수 있는 친구, 시상식 날 모인 친구들의 대사
export const extraDialogue = (id: string, current: number): DialogueLine[] => {
  if (current >= 4 && ['doyun', 'siwoo', 'junseo', 'taemin'].includes(id)) {
    const lines: Record<string, string> = {
      doyun: '시상식 보러 왔지! 화날 때 숨 고르는 거, 나 이제 잘해.',
      siwoo: '우리 둘이 같이 응원하러 왔어. 얼른 [[무대]]로 올라가!',
      junseo: '오늘 도와줘서 고마웠어. 시상식 [[멋지게]] 해!',
      taemin: '나-전달법 카드, 나 이제 혼자서도 할 수 있어. [[축하해]]!'
    };
    return [{ speaker: id, expr: 'happy', text: lines[id], then: close }];
  }
  if (id === 'gunwoo') {
    return [
      { speaker: 'gunwoo', expr: 'happy', text: '슛 연습 중! 들어가면 하이파이브, 안 들어가도 [[하이파이브]]. 그게 우리 규칙이야.' },
      { speaker: 'gunwoo', expr: 'calm', text: '실수한 친구한테 "괜찮아, 다음에 넣자!" 한마디면 [[분위기가 확]] 살아.', then: close }
    ];
  }
  return [];
};

/* ---------- 배드민턴 이벤트(선택) ---------- */

// 수업 진행과 상관없이 심심할 때 들르는 친구. 이기기보다 '같이 오래 주고받기'가 목표
export const badmintonIntro = (best: number): DialogueLine[] => [
  best > 0
    ? { speaker: 'minho', expr: 'happy', text: `또 왔구나! 지난번 우리 최고 랠리는 [[${best}번]]이었어. 오늘은 더 길게 이어 볼까?` }
    : { speaker: 'minho', expr: 'happy', text: '혼자 셔틀콕 튀기기 심심했는데 잘 왔다! 나랑 [[배드민턴]] 칠래?' },
  {
    speaker: 'minho',
    expr: 'calm',
    text: '이기는 것보다 [[오래 주고받기]]가 목표야. 내가 받기 좋게 보내 줄게. 놓쳐도 괜찮아!',
    choices: [
      { label: '좋아, 같이 치자!', action: { type: 'badminton' } },
      { label: '다음에 할게', action: close }
    ]
  }
];

export const badmintonOutro = (best: number, today: number): DialogueLine[] => [
  today > 0
    ? { speaker: 'minho', expr: 'happy', text: `재밌었다! 오늘 최고 랠리 [[${today}번]]. 실수해도 "괜찮아!" 하니까 [[다시 신나게]] 칠 수 있었지?` }
    : { speaker: 'minho', expr: 'happy', text: '같이 쳐 줘서 고마워! 처음엔 다 어려워. 다음엔 [[한 번 더]] 이어 보자.' },
  {
    speaker: 'minho',
    expr: 'calm',
    text: best >= 10 ? '상대가 받기 좋게 보내 주면 랠리가 길어져. [[대화도 똑같아]]!' : '언제든 또 와. 혼자보다 [[같이]] 치는 게 훨씬 재밌으니까!',
    then: close
  }
];

/* ---------- 탁구 이벤트(선택) ---------- */

// 탁마관 탁구대의 유찬이와 5점 먼저 내기 한 판. 이기든 지든 서로 마음을 읽고 말로 나누는 연습
export type MatchResult = 'win' | 'lose';

export const pingpongIntro = (last: MatchResult | null): DialogueLine[] => [
  last === 'win'
    ? { speaker: 'yuchan', expr: 'happy', text: '왔구나! 지난번엔 [[네가 이겼지]]? 이번엔 나도 열심히 해 볼게.' }
    : last === 'lose'
      ? { speaker: 'yuchan', expr: 'happy', text: '또 왔네! 지난번엔 내가 이겼지만, 오늘은 [[누가 이길지]] 몰라!' }
      : { speaker: 'yuchan', expr: 'happy', text: '탁구는 혼자서는 못 해. 이기든 지든 [[같이 쳐 주는 친구]]가 있어야 재밌지!' },
  {
    speaker: 'yuchan',
    expr: 'calm',
    text: '[[5점]] 먼저 내는 한 판, 어때? 공이 오는 쪽으로 [[좌우로 움직여서]] 치면 돼. 한 점 끝날 때마다 서로 [[한마디씩]] 하기!',
    choices: [
      { label: '좋아, 한 판 하자!', action: { type: 'pingpong' } },
      { label: '다음에 할게', action: close }
    ]
  }
];

const rematch: DialogueChoice[] = [
  { label: '한 판 더 하자!', action: { type: 'pingpong' } },
  { label: '오늘은 여기까지', action: close }
];

// 경기 뒤 대화: 이겼을 때는 진 친구 마음 알아주기, 졌을 때는 내 마음 말하기·이긴 친구 축하하기
export const pingpongOutro = (result: MatchResult | null, me: number, fr: number, kindWords: number): DialogueLine[] => {
  const thanks = kindWords > 0 ? ' 경기 중에 한마디씩 해 줘서 [[힘이 났어]].' : '';
  if (result === 'win') {
    return [
      {
        id: 'w',
        speaker: 'yuchan',
        expr: 'worried',
        text: `와… [[${me} : ${fr}]]로 졌다. 이기고 싶었는데 솔직히 좀 [[속상하다]].`,
        choices: [
          { label: '아깝게 졌잖아! 마지막 랠리 진짜 잘 쳤어', action: goto('w_ok1') },
          { label: '다음엔 네가 이길 수도 있어. 한 판 더 할래?', action: goto('w_ok2') },
          { label: '역시 내가 이길 줄 알았어!', action: goto('w_no') }
        ]
      },
      {
        id: 'w_no',
        speaker: 'yuchan',
        expr: 'worried',
        text: '음… 이긴 건 축하해. 그런데 그 말을 들으니까 [[더 속상해]]. 진 사람 마음도 한 번 생각해 줄래?',
        choices: [{ label: '아, 미안. 다시 말해 볼게', action: goto('w') }]
      },
      { id: 'w_ok1', speaker: 'yuchan', expr: 'happy', text: '그렇게 말해 주니까 속상한 마음이 [[스르르 풀린다]]. 고마워!', then: goto('w_end') },
      { id: 'w_ok2', speaker: 'yuchan', expr: 'happy', text: '좋아! 그 말 들으니까 [[다시 힘이 나]]. 다음엔 나도 쉽게 안 질 거야!', then: goto('w_end') },
      {
        id: 'w_end',
        speaker: 'yuchan',
        expr: 'calm',
        text: `이겼을 때 진 친구 마음을 알아주면, [[다음 판도 같이]] 칠 수 있어.${thanks}`,
        choices: rematch
      }
    ];
  }
  if (result === 'lose') {
    return [
      {
        id: 'l',
        speaker: 'yuchan',
        expr: 'calm',
        text: `[[${fr} : ${me}]], 내가 이겼다! 그런데… 너 [[괜찮아]]? 지금 기분이 어때?`,
        choices: [
          { label: '솔직히 좀 속상해. 그래도 재밌었어', action: goto('l_feel') },
          { label: '축하해! 너 공 진짜 잘 치더라', action: goto('l_yay') },
          { label: '에이, 재미없어. 다시는 안 해!', action: goto('l_no') }
        ]
      },
      {
        id: 'l_no',
        speaker: 'yuchan',
        expr: 'worried',
        text: '앗… 많이 속상했구나. 화내는 것보다 [["속상해"라고 말해 주면]] 내가 네 마음을 더 잘 알 수 있어.',
        choices: [{ label: '응… 사실 좀 속상했어', action: goto('l_feel') }]
      },
      {
        id: 'l_feel',
        speaker: 'yuchan',
        expr: 'calm',
        text: '말해 줘서 고마워. 나도 지면 엄청 속상해. 그래도 너 [[마지막 랠리]]는 진짜 잘 받았어!',
        then: goto('l_end')
      },
      { id: 'l_yay', speaker: 'yuchan', expr: 'happy', text: '고마워! 지고도 축하해 주는 거, 그게 [[진짜 멋진 거]]야.', then: goto('l_end') },
      {
        id: 'l_end',
        speaker: 'yuchan',
        expr: 'happy',
        text: `이기든 지든 [[서로 마음을 알아주면]] 또 같이 치고 싶어져.${thanks}`,
        choices: rematch
      }
    ];
  }
  // 한 판을 다 치기 전에 그만둔 경우
  return [
    {
      speaker: 'yuchan',
      expr: 'happy',
      text: me + fr > 0 ? `벌써 가? 오늘은 [[${me} : ${fr}]]까지 쳤네. 다음엔 끝까지 쳐 보자!` : '괜찮아, 언제든 또 와. 탁구대는 [[늘 여기]] 있으니까!',
      then: close
    }
  ];
};

// 한 점이 끝날 때 고르는 한마디. good: 마음을 알아주거나 내 마음을 말하는 말, bad: 상대 마음을 다치게 하는 말
export interface PointTalk {
  feel: string; // 유찬이 마음(이모지 + 이름)
  say: string; // 유찬이 말풍선
  expr: Expression;
  chips: { label: string; good: boolean; reply: string; replyExpr: Expression }[];
  hint: string; // 나쁜 말을 골랐을 때 다시 생각해 보게 하는 안내
}

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// 내가 점수를 냈을 때(유찬이가 놓침): 아쉬워하는 친구에게 건네는 말
export const pointWonTalk = (meScore: number, frScore: number, rally: number): PointTalk => {
  const behind = meScore - frScore >= 2;
  const long = rally >= 6;
  return {
    feel: behind ? '😞 속상함' : '😣 아쉬움',
    say: behind ? '으… 자꾸 놓치네.' : long ? '아, 그걸 놓치다니!' : pick(['아… 아깝다!', '앗, 놓쳤다!']),
    expr: 'worried',
    chips: [
      { label: long ? '방금 랠리 진짜 길었다!' : '아깝다! 거의 받았어', good: true, reply: pick(['그치? 다음엔 꼭 받는다!', '고마워! 힘 난다']), replyExpr: 'happy' },
      { label: '괜찮아, 다음 거 받자!', good: true, reply: '응, 고마워. 다시 집중!', replyExpr: 'happy' },
      { label: pick(['또 놓쳤네~ 내가 너무 잘하나?', '내 공은 못 받지?']), good: false, reply: '…그렇게 말하면 더 속상해.', replyExpr: 'worried' }
    ],
    hint: '유찬이 마음은 어땠을까요? 다시 말해 봐요'
  };
};

// 유찬이가 점수를 냈을 때(내가 놓침): 기뻐하는 친구를 축하하거나 내 마음을 말로 하기
export const pointLostTalk = (): PointTalk => ({
  feel: '😆 기쁨',
  say: pick(['앗싸, 들어갔다!', '좋았어!', '오, 이번 건 잘 쳤다!']),
  expr: 'happy',
  chips: [
    { label: '나이스 샷!', good: true, reply: '고마워! 너도 아까 공 좋았어.', replyExpr: 'happy' },
    { label: '아, 속상해! 다음엔 받을게', good: true, reply: '그 마음 알아. 나도 아까 그랬어. 다음 거 가자!', replyExpr: 'calm' },
    { label: '에이, 운이 좋았네', good: false, reply: '음… 나 진짜 열심히 친 건데.', replyExpr: 'worried' }
  ],
  hint: '친구가 잘한 것도 인정해 볼까요? 다시 말해 봐요'
});

export const AFTER_BREATH: DialogueLine[] = [
  { speaker: 'doyun', expr: 'calm', text: '어? 진짜 좀 가라앉았다. 가슴이 아까보다 [[덜 뜨거워]].' },
  { speaker: 'doyun', expr: 'calm', text: '생각해 보니까 화가 난 것보다... 내가 공을 놓쳐서 [[속상했던]] 거 같아.' },
  {
    speaker: 'doyun',
    expr: 'happy',
    text: '마음에 이름을 붙이니까 덜 답답하네. 너도 [[감정에 이름 붙이기]] 해 볼래?',
    choices: [
      { label: '좋아, 쿨다운 존 입장!', action: enter(1) },
      { label: '조금 이따 할게', action: close }
    ]
  }
];

export const AFTER_BREATH_AGAIN: DialogueLine[] = [
  { speaker: 'doyun', expr: 'happy', text: '역시 숨 고르기 최고야. 또 화나면 [[같이 하자]]!', then: close }
];
