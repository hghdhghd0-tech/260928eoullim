import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'motion/react';
import { Heart, Wind, Handshake, MessageCircle, Trophy, Maximize2, Minimize2, Map as MapIcon, Navigation2, MessageSquare, Play, Hand, MousePointerClick } from 'lucide-react';
import { StudentProfile } from '../types';
import { sound } from '../utils/sound';
import { displayName } from '../components/Navbar';
import { LabelLayer, LabelProjector, useLabelRegistry, type LabelItem, type LabelRegistry } from './labels';
import { Character, makeMotion, Motion } from './Character';
import {
  AFTER_BREATH,
  AFTER_BREATH_AGAIN,
  badmintonIntro,
  badmintonOutro,
  DialogueAction,
  DialogueChoice,
  DialogueLine,
  Expression,
  extraDialogue,
  FIELD_TREES,
  type MatchResult,
  NpcPlacement,
  npcPlacements,
  pingpongIntro,
  pingpongOutro,
  PLAYER_LOOK,
  pointLostTalk,
  pointWonTalk,
  type PointTalk,
  SceneId,
  SceneLayout,
  SCENES,
  SPEAKERS,
  STATIONS,
  stationDialogue,
  StationState,
  SUIT_COLORS,
  TUTORIAL
} from './data';
import { FieldScene } from './scenes/FieldScene';
import { GymScene } from './scenes/GymScene';
import { TapMarker } from './props';
import { buildGrid, findPath, Grid } from './path';
import { BreathingPanel, BreathState, DialogueBox, SuitPicker } from './ui';
import { portraitFor } from './portraits';
import { BadmintonHud, BadmintonRig, newGame, ShuttleIcon, type BActor, type BGame } from './badminton';
import { MATCH_TO, newPingPong, PaddleIcon, PingPongHud, PingPongRig, type PGame } from './pingpong';
import { MILESTONES, newRallyUI, type RallyEvent, type RallyUI } from './rally';

/*
 * 입체 운동장·체육관 탐험 화면
 * - 톡 누르면 그곳으로 걸어가고, 왼쪽 아래 가상 스틱(또는 화면 아무 데나 누른 채 끌기)으로 움직임(키보드 방향키도 됨)
 * - 친구에게 다가가면 아래쪽 둥근 말풍선으로 대화, 대화 끝에 스테이지 입장
 * - 체육관 매트에서 도윤이와 6초 숨 고르기
 * - 다음 목적지는 발밑 노란 화살표·위쪽 나침반·빛기둥으로 안내(자동으로 데려가지 않음)
 * - 트랙 아래 잔디밭에서 민호와 배드민턴 랠리(쉬는 시간 이벤트, 점수와 상관없음)
 * - 탁마관 탁구대에서 유찬이와 탁구 한 판(5점). 한 점마다·경기 뒤에 서로 마음을 읽고 말하기(점수와 상관없음)
 */

const BADGE_ICONS = [Heart, Wind, Handshake, MessageCircle];
const POS_KEY = 'eoullim_world_pos';
const SUIT_KEY = 'eoullim_world_suit';
const TUTORIAL_KEY = 'eoullim_world_tutorial';
const BADMINTON_KEY = 'eoullim_badminton_best';
const PINGPONG_KEY = 'eoullim_pingpong_last';
const PLAYER_R = 0.34;
const MAX_SPEED = 5.4;

type MiniKind = 'badminton' | 'pingpong';
type Mode = 'explore' | 'dialogue' | 'breathing' | 'fade' | 'banner' | MiniKind;
// 쉬는 시간 놀이(배드민턴·탁구) 중인지
const isMini = (m: Mode): m is MiniKind => m === 'badminton' || m === 'pingpong';
const MINI_FRIEND: Record<MiniKind, string> = { badminton: 'minho', pingpong: 'yuchan' };

interface WorldState {
  scene: SceneId;
  pos: THREE.Vector3;
  vel: THREE.Vector2;
  rot: number;
  target: { x: number; z: number } | null;
  path: { x: number; z: number }[] | null;
  pathKey: string;
  pendingTalk: string | null;
  joy: { active: boolean; x: number; y: number };
  keys: Set<string>;
  mode: Mode;
  talkWith: { x: number; y: number; z: number } | null;
  pan: { x: number; z: number; until: number } | null;
  stuck: number;
  sit: { x: number; z: number } | null;
  snapCam: boolean;
  cheerUntil: Record<string, number>;
  near: string | null;
  doorLock: number;
  tap: { x: number; z: number; y: number; t: number };
  clock: number;
  // 배드민턴·탁구: 내 스윙 시각·방향, 놀이 중 친구 자리, 친구가 지금 보고 있는 방향
  meSwing: number;
  meSwingSide: number;
  actors: Record<string, BActor | undefined>;
  npcRot: Record<string, number>;
}

const safeGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    // ignore
  }
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angleLerp = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

// 받침이 있으면 '과', 없으면 '와'
const withJosa = (name: string) => {
  const last = name.charCodeAt(name.length - 1);
  const has = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
  return `${name}${has ? '과' : '와'}`;
};

const groundY = (layout: SceneLayout, x: number, z: number) => {
  let y = 0;
  layout.raised?.forEach((r) => {
    if (x >= r.box.minX && x <= r.box.maxX && z >= r.box.minZ && z <= r.box.maxZ) y = Math.max(y, r.height);
  });
  return y;
};

// 벽·기구·친구에 부딪히면 밀어내서 미끄러지듯 지나가게
const resolve = (p: { x: number; z: number }, layout: SceneLayout, extra: { x: number; z: number; r: number }[]) => {
  for (let it = 0; it < 2; it++) {
    const b = layout.bounds;
    p.x = clamp(p.x, b.minX, b.maxX);
    p.z = clamp(p.z, b.minZ, b.maxZ);
    for (const box of layout.boxes) {
      const minX = box.minX - PLAYER_R;
      const maxX = box.maxX + PLAYER_R;
      const minZ = box.minZ - PLAYER_R;
      const maxZ = box.maxZ + PLAYER_R;
      if (p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ) {
        const dl = p.x - minX;
        const dr = maxX - p.x;
        const dt = p.z - minZ;
        const db = maxZ - p.z;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) p.x = minX;
        else if (m === dr) p.x = maxX;
        else if (m === dt) p.z = minZ;
        else p.z = maxZ;
      }
    }
    for (const c of [...layout.circles, ...extra]) {
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + PLAYER_R;
      if (d < min) {
        if (d < 1e-4) {
          p.z = c.z + min;
        } else {
          p.x = c.x + (dx / d) * min;
          p.z = c.z + (dz / d) * min;
        }
      }
    }
  }
  return p;
};

// 친구가 앉아 있거나 두 명이 함께 있으면 대화 기준점을 따로 둠
const talkAnchor = (id: string, current: number, list: NpcPlacement[]) => {
  if (id === 'sign') return { x: -2.4, z: -4.9, scene: 'gym' as SceneId };
  if ((id === 'siwoo' || id === 'junseo') && current < 4) return { x: STATIONS[2].x, z: STATIONS[2].z, scene: 'field' as SceneId };
  const n = list.find((p) => p.id === id);
  return n ? { x: n.x, z: n.z, scene: n.scene } : null;
};

const approachPoint = (anchor: { x: number; z: number }, from: { x: number; z: number }, dist = 1.45) => {
  const th = clamp(Math.atan2(from.x - anchor.x, from.z - anchor.z), -1.0, 1.0);
  return { x: anchor.x + Math.sin(th) * dist, z: anchor.z + Math.cos(th) * dist };
};

const stationOfNpc = (id: string, current: number): number | null => {
  if (current >= 4) return id === 'coach' ? 4 : null;
  if (id === 'coach') return 0;
  if (id === 'doyun') return 1;
  if (id === 'siwoo' || id === 'junseo') return 2;
  if (id === 'taemin') return 3;
  return null;
};

interface Props {
  student: StudentProfile;
  maxStageIndex: number;
  justClearedIndex: number | null;
  breathDone: boolean;
  onEnterStage: (idx: number) => void;
  onCelebrationDone: () => void;
  onBreathDone: () => void;
  onUse2D: () => void;
}

interface DialogueState {
  lines: DialogueLine[];
  idx: number;
  npcId: string;
  key: number;
}

export default function PlaygroundWorld({
  student,
  maxStageIndex,
  justClearedIndex,
  breathDone,
  onEnterStage,
  onCelebrationDone,
  onBreathDone,
  onUse2D
}: Props) {
  const current = Math.min(maxStageIndex, 4);
  const final = current >= 4;
  const name = displayName(student) || `${student.studentNumber}번`;
  const placements = useMemo(() => npcPlacements(current), [current]);
  const labels = useLabelRegistry();

  const initialCleared = useRef(justClearedIndex);
  const saved = useMemo(() => {
    try {
      const raw = safeGet(POS_KEY);
      return raw ? (JSON.parse(raw) as { scene: SceneId; x: number; z: number; rot: number }) : null;
    } catch {
      return null;
    }
  }, []);
  const startScene: SceneId = saved?.scene ?? 'field';
  const startPos = saved ? [saved.x, saved.z] : SCENES.field.spawn;

  const world = useRef<WorldState>({
    scene: startScene,
    pos: new THREE.Vector3(startPos[0], groundY(SCENES[startScene], startPos[0], startPos[1]), startPos[1]),
    vel: new THREE.Vector2(),
    rot: saved?.rot ?? Math.PI * 0.85,
    target: null,
    path: null,
    pathKey: '',
    pendingTalk: null,
    joy: { active: false, x: 0, y: 0 },
    keys: new Set(),
    mode: initialCleared.current != null ? 'banner' : 'explore',
    talkWith: null,
    pan: null,
    stuck: 0,
    sit: null,
    snapCam: true,
    cheerUntil: {},
    near: null,
    doorLock: 0,
    tap: { x: 0, z: 0, y: 0, t: -10 },
    clock: 0,
    meSwing: -10,
    meSwingSide: 1,
    actors: {},
    npcRot: {}
  });

  const [scene, setScene] = useState<SceneId>(startScene);
  const [mode, setModeState] = useState<Mode>(world.current.mode);
  const setMode = useCallback((m: Mode) => {
    world.current.mode = m;
    setModeState(m);
  }, []);
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [banner, setBanner] = useState<number | null>(initialCleared.current);
  const [suit, setSuit] = useState<string | null>(() => safeGet(SUIT_KEY));
  const [pickingSuit, setPickingSuit] = useState(false);
  const [fade, setFade] = useState(false);
  const [placeToast, setPlaceToast] = useState<string | null>(null);
  const [joyUI, setJoyUI] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [full, setFull] = useState(false);
  const [showHint, setShowHint] = useState(true);
  // 길 안내: 나침반(위쪽 띠) DOM을 3D 루프에서 직접 갱신, 안내 받은 직후 화살표를 크게 깜빡임
  const compassIcon = useRef<HTMLSpanElement>(null);
  const compassText = useRef<HTMLSpanElement>(null);
  const guideFlash = useRef(0);
  // 쉬는 시간 놀이: 배드민턴(game), 탁구(pgame)
  const game = useRef<BGame>(newGame(0));
  const pgame = useRef<PGame>(newPingPong(0));
  const miniKind = useRef<MiniKind>('badminton');
  const [bUI, setBUI] = useState<RallyUI>(newRallyUI(0));
  const [bubble, setBubble] = useState<{ text: string; key: number; feel?: string } | null>(null);
  const [meBubble, setMeBubble] = useState<{ text: string; key: number } | null>(null);
  const [friendExpr, setFriendExpr] = useState<Expression | null>(null);
  const todayBest = useRef(0);
  // 탁구: 지금 고르는 한마디, 따뜻한 한마디 수, 놀이 안 예약 타이머
  const pointTalk = useRef<PointTalk | null>(null);
  const chipList = useRef<PointTalk['chips']>([]);
  const kindWords = useRef(0);
  const missCount = useRef(0);
  const talkTimers = useRef<number[]>([]);
  const later = useCallback((ms: number, fn: () => void) => {
    talkTimers.current.push(window.setTimeout(fn, ms));
  }, []);
  const clearLater = useCallback(() => {
    talkTimers.current.forEach((id) => window.clearTimeout(id));
    talkTimers.current = [];
  }, []);
  // 시험용 빌드(--mode test)에서만 자동 시험을 위해 놀이 상태를 열어 둠(배포 빌드에서는 빠짐)
  useEffect(() => {
    if (import.meta.env.MODE === 'test') {
      const win = window as unknown as { __bgame?: typeof game; __pgame?: typeof pgame };
      win.__bgame = game;
      win.__pgame = pgame;
    }
  }, []);
  const breath = useRef<BreathState>({ value: 0, pressed: false, anger: 1 });
  const containerRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);

  const ctx = { name, current, badges: Math.min(current, 4), breathDone };

  const stationState = (stage: number): StationState => (stage < current ? 'cleared' : stage === current ? 'current' : 'locked');

  /* ---------- 대화 ---------- */

  const openDialogue = useCallback(
    (lines: DialogueLine[], npcId: string) => {
      if (!lines.length) return;
      const w = world.current;
      const anchor = talkAnchor(npcId, current, placements);
      if (anchor && anchor.scene === w.scene) {
        w.talkWith = { x: anchor.x, y: groundY(SCENES[w.scene], anchor.x, anchor.z), z: anchor.z };
        w.rot = Math.atan2(anchor.x - w.pos.x, anchor.z - w.pos.z);
      } else {
        w.talkWith = null;
      }
      w.target = null;
      w.pendingTalk = null;
      w.vel.set(0, 0);
      setDialogue({ lines, idx: 0, npcId, key: Date.now() });
      setMode('dialogue');
      setShowHint(false);
    },
    [current, placements, setMode]
  );

  const talkTo = useCallback(
    (npcId: string) => {
      sound.playClick();
      if (npcId === 'sign') {
        openDialogue(stationDialogue(4, 'locked', ctx), 'sign');
        return;
      }
      if (npcId === 'minho') {
        openDialogue(badmintonIntro(Number(safeGet(BADMINTON_KEY)) || 0), 'minho');
        return;
      }
      if (npcId === 'yuchan') {
        const last = safeGet(PINGPONG_KEY);
        openDialogue(pingpongIntro(last === 'win' || last === 'lose' ? last : null), 'yuchan');
        return;
      }
      const st = stationOfNpc(npcId, current);
      if (st === null) {
        openDialogue(extraDialogue(npcId, current), npcId);
        return;
      }
      openDialogue(stationDialogue(st, stationState(st), ctx), npcId);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, breathDone, name, openDialogue]
  );

  const closeDialogue = useCallback(() => {
    setDialogue(null);
    world.current.talkWith = null;
    setMode('explore');
  }, [setMode]);

  const enterStage = useCallback(
    (stage: number) => {
      const w = world.current;
      safeSet(POS_KEY, JSON.stringify({ scene: w.scene, x: w.pos.x, z: w.pos.z, rot: w.rot }));
      sound.playSuccess();
      setFade(true);
      setMode('fade');
      window.setTimeout(() => onEnterStage(stage), 320);
    },
    [onEnterStage, setMode]
  );

  const startBreathing = useCallback(() => {
    const w = world.current;
    const doyun = placements.find((p) => p.id === 'doyun');
    if (!doyun || doyun.scene !== w.scene) return;
    setDialogue(null);
    breath.current = { value: 0, pressed: false, anger: 1 };
    w.sit = { x: doyun.x - 1.25, z: doyun.z + 0.15 };
    w.pos.set(w.sit.x, groundY(SCENES[w.scene], w.sit.x, w.sit.z), w.sit.z);
    w.rot = 0.15;
    w.vel.set(0, 0);
    w.talkWith = { x: doyun.x, y: 0.12, z: doyun.z };
    setMode('breathing');
  }, [placements, setMode]);

  const finishBreathing = useCallback(() => {
    const w = world.current;
    const first = !breathDone;
    if (first) onBreathDone();
    w.sit = null;
    const doyun = placements.find((p) => p.id === 'doyun');
    if (doyun) {
      const ap = approachPoint(doyun, w.pos, 1.35);
      w.pos.set(ap.x, groundY(SCENES[w.scene], ap.x, ap.z), ap.z);
    }
    w.cheerUntil.doyun = performance.now() + 1600;
    openDialogue(current > 1 ? AFTER_BREATH_AGAIN : AFTER_BREATH, 'doyun');
  }, [breathDone, onBreathDone, placements, current, openDialogue]);

  /* ---------- 쉬는 시간 놀이(배드민턴·탁구) ---------- */

  const startMini = useCallback(
    (kind: MiniKind) => {
      const w = world.current;
      setDialogue(null);
      w.talkWith = null;
      setFade(true);
      setMode('fade');
      window.setTimeout(() => {
        miniKind.current = kind;
        clearLater();
        if (kind === 'badminton') {
          const best = Number(safeGet(BADMINTON_KEY)) || 0;
          game.current = newGame(best);
          setBUI(newRallyUI(best));
        } else {
          pgame.current = newPingPong(0);
          kindWords.current = 0;
          missCount.current = 0;
          pointTalk.current = null;
          setBUI({ ...newRallyUI(0), score: { me: 0, fr: 0, to: MATCH_TO, friend: '유찬' } });
        }
        todayBest.current = 0;
        w.target = null;
        w.pendingTalk = null;
        w.joy = { active: false, x: 0, y: 0 };
        w.keys.clear();
        setBubble(null);
        setMeBubble(null);
        setFriendExpr(null);
        setMode(kind);
        window.setTimeout(() => setFade(false), 80);
      }, 300);
    },
    [setMode, clearLater]
  );

  const exitMini = useCallback(() => {
    const w = world.current;
    const kind = miniKind.current;
    const friend = MINI_FRIEND[kind];
    clearLater();
    let outro: DialogueLine[];
    if (kind === 'badminton') {
      const g = game.current;
      const today = Math.max(todayBest.current, g.rally);
      const best = Math.max(Number(safeGet(BADMINTON_KEY)) || 0, g.best, today);
      safeSet(BADMINTON_KEY, String(best));
      outro = badmintonOutro(best, today);
    } else {
      const g = pgame.current;
      const result: MatchResult | null = g.over ? (g.score.me >= MATCH_TO ? 'win' : 'lose') : null;
      if (result) safeSet(PINGPONG_KEY, result);
      outro = pingpongOutro(result, g.score.me, g.score.fr, kindWords.current);
    }
    sound.playClick();
    setFade(true);
    setMode('fade');
    window.setTimeout(() => {
      delete w.actors[friend];
      w.meSwing = -10;
      w.joy = { active: false, x: 0, y: 0 };
      w.keys.clear();
      const m = placements.find((p) => p.id === friend);
      if (m && kind === 'badminton') {
        // 민호 오른쪽 옆에 나란히: 대화 카메라가 트랙 쪽에서 두 사람을 비춤(나무에 가리지 않게)
        w.pos.set(m.x + 1.45, 0, m.z - 0.15);
      } else if (m) {
        // 유찬이 앞(체육관 앞쪽)에 서서 마주 보고 이야기
        w.pos.set(m.x - 0.5, groundY(SCENES[w.scene], m.x - 0.5, m.z + 1.4), m.z + 1.4);
      }
      w.vel.set(0, 0);
      w.snapCam = true;
      if (kind === 'badminton') w.cheerUntil.minho = performance.now() + 1400;
      setBubble(null);
      setMeBubble(null);
      setFriendExpr(null);
      setBUI((u) => ({ ...u, chips: null }));
      openDialogue(outro, friend);
      window.setTimeout(() => setFade(false), 80);
    }, 300);
  }, [placements, openDialogue, setMode, clearLater]);

  const toastTimer = useRef(0);
  const bubbleTimer = useRef(0);
  const showToast = useCallback((text: string, big = false, low = false) => {
    window.clearTimeout(toastTimer.current);
    setBUI((u) => ({ ...u, toast: { text, key: Date.now(), big, low } }));
    toastTimer.current = window.setTimeout(() => setBUI((u) => ({ ...u, toast: null })), big ? 1700 : 1100);
  }, []);
  const say = useCallback((text: string, feel?: string, ms = 2200) => {
    window.clearTimeout(bubbleTimer.current);
    setBubble({ text, key: Date.now(), feel });
    bubbleTimer.current = window.setTimeout(() => setBubble(null), ms);
  }, []);
  const meBubbleTimer = useRef(0);
  const sayMe = useCallback((text: string) => {
    window.clearTimeout(meBubbleTimer.current);
    setMeBubble({ text, key: Date.now() });
    meBubbleTimer.current = window.setTimeout(() => setMeBubble(null), 2000);
  }, []);
  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(bubbleTimer.current);
      window.clearTimeout(meBubbleTimer.current);
      talkTimers.current.forEach((id) => window.clearTimeout(id));
    },
    []
  );

  // 지금 놀이의 진행 상태(배드민턴/탁구 공통으로 phase·swingReq를 씀)
  const activeGame = useCallback((): BGame | PGame => (miniKind.current === 'pingpong' ? pgame.current : game.current), []);

  // 안내 카드에서 [시작!](또는 스페이스)
  const beginRally = useCallback(() => {
    const g = activeGame();
    if (g.phase !== 'intro') return;
    sound.playClick();
    g.phase = 'serve';
    setBUI((u) => ({ ...u, phase: 'serve' }));
    say(miniKind.current === 'pingpong' ? '좋아, 간다! 공 오는 쪽으로 움직여!' : '내가 받기 좋게 보내 줄게!');
  }, [say, activeGame]);

  /* 탁구: 한 점이 끝나면 유찬이 마음을 보여 주고 한마디 고르기 */
  const presentTalk = useCallback(
    (talk: PointTalk) => {
      pointTalk.current = talk;
      setFriendExpr(talk.expr);
      say(talk.say, talk.feel, 2600);
      const list = [...talk.chips].sort(() => Math.random() - 0.5);
      chipList.current = list;
      later(650, () =>
        setBUI((u) => ({
          ...u,
          chips: list.map((c) => c.label),
          chipsTitle: (
            <>
              유찬이 마음: <b className="text-amber-300">{talk.feel}</b> · 뭐라고 말할까요?
            </>
          )
        }))
      );
    },
    [say, later]
  );

  const chooseChip = useCallback(
    (i: number) => {
      const c = chipList.current[i];
      const talk = pointTalk.current;
      const g = pgame.current;
      if (!c || !talk || g.phase !== 'dead') return;
      sound.playClick();
      chipList.current = [];
      setBUI((u) => ({ ...u, chips: null }));
      sayMe(c.label);
      later(850, () => {
        setFriendExpr(c.replyExpr);
        say(c.reply, undefined, 2000);
        if (c.good) {
          kindWords.current += 1;
          setBUI((u) => ({ ...u, hint: '좋아요! 곧 다음 서브' }));
          if (c.replyExpr === 'happy') world.current.cheerUntil.yuchan = performance.now() + 900;
          g.deadUntil = g.now + 1.5;
          later(1500, () => setFriendExpr(null));
        } else {
          // 상대 마음을 다치게 하는 말: 유찬이 반응을 보고 다시 골라 보기
          g.deadUntil = g.now + 9;
          setBUI((u) => ({ ...u, hint: <span className="text-amber-600">{talk.hint}</span> }));
          later(1600, () => {
            const good = talk.chips.filter((x) => x.good);
            chipList.current = good;
            setBUI((u) => ({ ...u, chips: good.map((x) => x.label), chipsTitle: '다시 말해 볼까요?' }));
          });
        }
      });
    },
    [say, sayMe, later]
  );

  const onMiniEvent = useCallback(
    (e: RallyEvent) => {
      const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
      const pp = miniKind.current === 'pingpong';
      switch (e.type) {
        case 'ready':
          setBUI((u) => ({ ...u, ready: e.ready }));
          break;
        case 'phase':
          setBUI((u) => ({ ...u, phase: e.phase, rally: e.phase === 'serve' ? 0 : u.rally, ...(e.phase !== 'dead' ? { chips: null, hint: null } : {}) }));
          if (pp && e.phase === 'serve') setFriendExpr(null);
          break;
        case 'hit': {
          sound.playClick();
          todayBest.current = Math.max(todayBest.current, e.rally);
          setBUI((u) => ({ ...u, rally: e.rally, best: Math.max(u.best, e.rally) }));
          if (pp) {
            if (e.by === 'me' && e.smash) {
              showToast('나이스 타이밍!');
              if (Math.random() < 0.4) say('오, 빠르다!');
            } else if (e.by === 'me' && e.rally === 1 && missCount.current === 0) say('좋아, 그렇게!');
            break;
          }
          if (MILESTONES.includes(e.rally)) {
            const lines: Record<number, [string, string]> = {
              10: ['랠리 10번!', '우리 호흡 잘 맞는다!'],
              20: ['랠리 20번!', '와, 환상의 짝꿍이야!'],
              30: ['랠리 30번!', '대단해! 끝까지 같이 가 보자!'],
              50: ['랠리 50번!', '전설의 랠리다!']
            };
            showToast(lines[e.rally][0], true);
            say(lines[e.rally][1]);
            sound.playSuccess();
            world.current.cheerUntil.minho = performance.now() + 1200;
            const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            if (!reduce) confetti({ particleCount: 70, spread: 70, origin: { y: 0.3 }, colors: ['#10B981', '#FBBF24', '#F472B6', '#FFFFFF'] });
          } else if (e.by === 'me' && e.smash) {
            showToast('스매시!');
            say('와, 세다! 그래도 받아 볼게!');
          } else if (e.by === 'me' && e.rally <= 2) {
            say('나이스! 그렇게 하면 돼!');
          } else if (e.by === 'me' && Math.random() < 0.3) {
            say(pick(['나이스!', '좋아, 계속!', '잘 받았어!', '오, 정확한데?']));
          }
          break;
        }
        case 'miss': {
          if (pp && e.score) {
            const sc = e.score;
            setBUI((u) => ({ ...u, score: u.score ? { ...u.score, me: sc.me, fr: sc.fr } : u.score }));
            if (sc.me >= MATCH_TO || sc.fr >= MATCH_TO) {
              // 한 판 끝: 잠깐 결과를 보여 주고 경기 뒤 대화로
              const win = sc.me >= MATCH_TO;
              sound.playSuccess();
              showToast(win ? `${sc.me} : ${sc.fr} 내가 이겼다!` : `${sc.me} : ${sc.fr} 유찬이가 이겼다!`, true, true);
              setBUI((u) => ({ ...u, hint: '경기 끝! 유찬이와 이야기해 봐요' }));
              setFriendExpr(win ? 'worried' : 'happy');
              if (win) say('아… 졌다.', '😞 속상함', 2400);
              else {
                say('이겼다!', '😆 기쁨', 2400);
                world.current.cheerUntil.yuchan = performance.now() + 1600;
              }
              later(2600, exitMini);
              break;
            }
            if (e.by === 'friend') {
              presentTalk(pointWonTalk(sc.me, sc.fr, e.rally));
            } else {
              missCount.current += 1;
              world.current.cheerUntil.yuchan = performance.now() + 1100;
              // 처음 몇 번은 왜 놓쳤는지 짧게 알려 줌
              if (missCount.current <= 3) {
                const tip =
                  e.reason === 'far' ? '노란 동그라미 앞으로 먼저 가 있어요' : e.reason === 'noswing' ? '공이 가까이 오면 [치기!]를 눌러요' : '공이 라켓 앞에 왔을 때 톡!';
                setBUI((u) => ({ ...u, hint: <span className="text-amber-600">팁: {tip}</span> }));
              }
              presentTalk(pointLostTalk());
            }
            break;
          }
          setBUI((u) => ({ ...u, best: Math.max(u.best, e.rally) }));
          const prev = Number(safeGet(BADMINTON_KEY)) || 0;
          if (e.rally > prev) safeSet(BADMINTON_KEY, String(e.rally));
          if (e.rally >= 4) showToast(`이번 랠리 ${e.rally}번`);
          if (e.by === 'me') say(pick(['괜찮아! 다시 해 보자', '아깝다! 거의 받았어', '괜찮아, 천천히 하자!', '좋았어, 한 번 더!']));
          else say(e.smash ? '앗, 너무 세다! 받기 좋게 보내 주면 더 오래 칠 수 있어' : '앗, 내가 놓쳤다! 미안~');
          break;
        }
      }
    },
    [say, showToast, presentTalk, later, exitMini]
  );

  const runAction = useCallback(
    (a: DialogueAction) => {
      if (!dialogue) return;
      switch (a.type) {
        case 'next': {
          const idx = a.to ? dialogue.lines.findIndex((l) => l.id === a.to) : dialogue.idx + 1;
          if (idx < 0 || idx >= dialogue.lines.length) closeDialogue();
          else setDialogue({ ...dialogue, idx, key: Date.now() });
          break;
        }
        case 'close':
          closeDialogue();
          break;
        case 'enter':
          enterStage(a.stage);
          break;
        case 'breathe':
          startBreathing();
          break;
        case 'guide':
          // 자동으로 데려가지 않고, 노란 화살표와 빛기둥을 보고 직접 걸어가게 함
          closeDialogue();
          setShowHint(true);
          guideFlash.current = performance.now();
          break;
        case 'badminton':
          startMini('badminton');
          break;
        case 'pingpong':
          startMini('pingpong');
          break;
      }
    },
    [dialogue, closeDialogue, enterStage, startBreathing, startMini]
  );

  /* ---------- 장면 이동(문) ---------- */

  const goThroughDoor = useCallback(() => {
    const w = world.current;
    const door = SCENES[w.scene].door;
    sound.playClick();
    setMode('fade');
    setFade(true);
    window.setTimeout(() => {
      const next = door.to;
      w.scene = next;
      w.pos.set(door.arrive[0], groundY(SCENES[next], door.arrive[0], door.arrive[1]), door.arrive[1]);
      w.vel.set(0, 0);
      w.target = null;
      w.pendingTalk = null;
      w.rot = next === 'gym' ? Math.PI / 2 : 0;
      w.snapCam = true;
      w.doorLock = performance.now() + 700;
      setScene(next);
      setPlaceToast(SCENES[next].title);
      window.setTimeout(() => {
        setFade(false);
        setMode('explore');
      }, 120);
      window.setTimeout(() => setPlaceToast(null), 1900);
    }, 300);
  }, [setMode]);

  /* ---------- 처음 들어왔을 때: 클리어 축하 → 체육복 색 → 안내 ---------- */

  const afterIntro = useCallback(
    (jc: number | null) => {
      const tutorialSeen = safeGet(TUTORIAL_KEY) === '1';
      if (!tutorialSeen && current <= 1) {
        safeSet(TUTORIAL_KEY, '1');
        if (world.current.scene === 'field') {
          openDialogue(TUTORIAL(ctx), 'coach');
          return;
        }
      }
      setMode('explore');
      // 다음 목적지를 카메라로 잠깐 비춰 줌
      const target = STATIONS[current];
      if (jc !== null && target && target.scene === world.current.scene) {
        world.current.pan = { x: target.x, z: target.z, until: performance.now() + 1700 };
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, openDialogue, setMode]
  );

  // 3D 장면이 처음 그려진 다음에 축하·안내를 시작(느린 태블릿에서 축하가 로딩 중에 지나가 버리지 않게)
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const jc = initialCleared.current;
    const needSuit = !safeGet(SUIT_KEY);
    if (jc === null) {
      if (needSuit) {
        setPickingSuit(true);
        setMode('banner');
      } else afterIntro(null);
      return;
    }
    sound.playLevelUp();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      confetti({ particleCount: 110, spread: 80, origin: { y: 0.42 }, colors: ['#10B981', '#34D399', '#FBBF24', '#F472B6', '#818CF8'] });
    }
    const st = STATIONS[jc];
    st?.npcs.forEach((id) => (world.current.cheerUntil[id] = performance.now() + 2600));
    world.current.cheerUntil.me = performance.now() + 2200;
    const t = window.setTimeout(() => {
      setBanner(null);
      onCelebrationDone();
      if (needSuit) setPickingSuit(true);
      else afterIntro(jc);
    }, 2600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const skipBanner = () => {
    if (banner === null) return;
    setBanner(null);
    onCelebrationDone();
    if (!safeGet(SUIT_KEY)) setPickingSuit(true);
    else afterIntro(initialCleared.current);
  };

  /* ---------- 입력: 톡 이동 / 끌기 조이스틱 / 키보드 ---------- */

  const onGround = useCallback((x: number, z: number) => {
    const w = world.current;
    if (w.mode !== 'explore' || w.joy.active) return;
    w.target = { x, z };
    w.pathKey = '';
    w.pendingTalk = null;
    w.stuck = 0;
    w.tap = { x, z, y: groundY(SCENES[w.scene], x, z), t: w.clock };
    setShowHint(false);
  }, []);

  const onNpcTap = useCallback((id: string) => {
    const w = world.current;
    if (w.mode !== 'explore') return;
    w.pendingTalk = id;
    w.stuck = 0;
    const anchor = talkAnchor(id, current, placements);
    if (anchor) {
      const ap = approachPoint(anchor, w.pos);
      w.target = ap;
      w.tap = { x: ap.x, z: ap.z, y: groundY(SCENES[w.scene], ap.x, ap.z), t: w.clock };
    }
    setShowHint(false);
  }, [current, placements]);

  const onDoorTap = useCallback(() => {
    const w = world.current;
    if (w.mode !== 'explore') return;
    const d = SCENES[w.scene].door;
    w.target = { x: d.x, z: d.z };
    w.pendingTalk = null;
  }, []);

  useEffect(() => {
    const keyMap: Record<string, string> = {
      ArrowUp: 'u',
      KeyW: 'u',
      ArrowDown: 'd',
      KeyS: 'd',
      ArrowLeft: 'l',
      KeyA: 'l',
      ArrowRight: 'r',
      KeyD: 'r'
    };
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const playing = isMini(world.current.mode);
      // 배드민턴·탁구: 스페이스·엔터·J로 치기
      if (playing && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ')) {
        e.preventDefault();
        const g = activeGame();
        if (g.phase === 'intro') beginRally();
        else g.swingReq = true;
        return;
      }
      // 탁구: 숫자 1~3으로 한마디 고르기
      if (playing && miniKind.current === 'pingpong' && /^Digit[1-3]$/.test(e.code)) {
        chooseChip(Number(e.code.slice(5)) - 1);
        return;
      }
      const k = keyMap[e.code];
      if (!k || (world.current.mode !== 'explore' && !playing)) return;
      e.preventDefault();
      world.current.keys.add(k);
      world.current.target = null;
      setShowHint(false);
    };
    const up = (e: KeyboardEvent) => {
      const k = keyMap[e.code];
      if (k) world.current.keys.delete(k);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [beginRally, activeGame, chooseChip]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  // 스틱으로 직접 움직이기 시작하면 톡 이동(자동 걷기)은 멈춤
  const stopAuto = useCallback(() => {
    world.current.target = null;
    world.current.pendingTalk = null;
    setShowHint(false);
  }, []);

  const JOY_R = 58;
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-hud]')) return;
    if (world.current.mode !== 'explore') return;
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    const dist = Math.hypot(dx, dy);
    if (!p.active && dist > 14) {
      p.active = true;
      stopAuto();
    }
    if (p.active) {
      const k = Math.min(1, dist / JOY_R);
      const nx = dist > 0 ? (dx / dist) * k : 0;
      const ny = dist > 0 ? (dy / dist) * k : 0;
      world.current.joy = { active: true, x: nx, y: ny };
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) setJoyUI({ x: p.x - rect.left, y: p.y - rect.top, dx: nx * JOY_R, dy: ny * JOY_R });
    }
  };
  const endPointer = (e: React.PointerEvent) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    pointer.current = null;
    if (p.active) {
      world.current.joy = { active: false, x: 0, y: 0 };
      setJoyUI(null);
    }
  };

  /* ---------- 화면 표시용 계산 ---------- */

  const target = STATIONS[current];
  const targetHere = target.scene === scene;
  const nearSpeaker = near ? SPEAKERS[near] : null;
  const line = dialogue ? dialogue.lines[dialogue.idx] : null;
  const bg =
    scene === 'field'
      ? 'linear-gradient(180deg, #B9E6DA 0%, #DDF3EB 50%, #F2FAF6 100%)'
      : 'linear-gradient(180deg, #E6DCCF 0%, #F3ECE2 60%, #F8F4EE 100%)';

  const beacon = (() => {
    if (mode === 'dialogue' || mode === 'breathing' || isMini(mode)) return null;
    if (targetHere) {
      const a = talkAnchor(target.npcs[0], current, placements);
      if (!a) return null;
      return { x: a.x, z: a.z, y: groundY(SCENES[scene], a.x, a.z) };
    }
    const d = SCENES[scene].door;
    return { x: d.x, z: d.z + (scene === 'field' ? 0.6 : 0), y: 0 };
  })();

  // 머리 위 이름표: 문 안내, 내 이름(돌아다닐 때만), 친구 이름(+할 일 표시)
  const labelItems: LabelItem[] = [
    {
      id: 'door',
      node: (
        <div className="px-3 py-1 rounded-full bg-slate-900/75 text-white text-xs font-black whitespace-nowrap shadow">
          {scene === 'field' ? '🏀 탁마관 들어가기' : '🌳 운동장으로 나가기'}
        </div>
      )
    }
  ];
  if (mode === 'explore') {
    labelItems.push({
      id: 'me',
      node: (
        <div className="flex flex-col items-center">
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-xs font-black whitespace-nowrap shadow-md">{name}</span>
          <span className="w-0 h-0 border-x-[5px] border-x-transparent border-t-[6px] border-t-emerald-500" />
        </div>
      )
    });
  }
  if (mode === 'pingpong' && bubble) {
    // 탁구: 유찬이 머리 오른쪽 옆에(위쪽 점수판을 가리지 않게)
    labelItems.push({
      id: 'yuchan',
      node: (
        <div className="relative w-0 h-0">
          <span
            key={bubble.key}
            className="world-pop absolute left-[44px] top-[6px] flex flex-col items-start px-3.5 py-2 rounded-2xl bg-white text-slate-800 text-sm font-bold shadow-lg whitespace-nowrap"
          >
            {bubble.feel && <span className="mb-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[11px] font-black">{bubble.feel}</span>}
            {bubble.text}
            <span className="absolute -left-1.5 top-4 w-3 h-3 rotate-45 bg-white" />
          </span>
        </div>
      )
    });
  } else if (isMini(mode) && bubble) {
    labelItems.push({
      id: MINI_FRIEND[mode],
      node: (
        <div className="flex flex-col items-center pb-16">
          <span key={bubble.key} className="world-pop relative flex flex-col items-center px-3.5 py-2 rounded-2xl bg-white text-slate-800 text-sm font-bold shadow-lg whitespace-nowrap">
            {bubble.feel && <span className="mb-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[11px] font-black">{bubble.feel}</span>}
            {bubble.text}
            <span className="absolute left-1/2 -bottom-1.5 -ml-1.5 w-3 h-3 rotate-45 bg-white" />
          </span>
        </div>
      )
    });
  }
  if (isMini(mode) && meBubble) {
    labelItems.push({
      id: 'me',
      node: (
        <div className="flex flex-col items-center pb-2">
          <span key={meBubble.key} className="world-pop relative px-3.5 py-2 rounded-2xl bg-emerald-500 text-white text-sm font-bold shadow-lg whitespace-nowrap">
            {meBubble.text}
            <span className="absolute left-1/2 -bottom-1.5 -ml-1.5 w-3 h-3 rotate-45 bg-emerald-500" />
          </span>
        </div>
      )
    });
  }
  if (mode === 'explore' || mode === 'banner') {
    placements
      .filter((p) => p.scene === scene)
      .forEach((p) => labelItems.push({ id: p.id, node: <NpcTag id={p.id} current={current} showEmote={mode === 'explore'} /> }));
  }

  const pickSuit = (c: string) => {
    safeSet(SUIT_KEY, c);
    setSuit(c);
    setPickingSuit(false);
    afterIntro(initialCleared.current);
  };

  return (
    <div className={full ? 'fixed inset-0 z-[60] bg-slate-900' : 'w-full space-y-3'}>
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden select-none touch-none ${
          full ? 'h-full' : 'rounded-[28px] shadow-xl shadow-emerald-900/10 ring-1 ring-slate-900/[0.04]'
        }`}
        style={full ? { background: bg } : { background: bg, height: 'clamp(440px, calc(100svh - 230px), 900px)' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Canvas
          shadows
          flat
          dpr={[1, 1.75]}
          camera={{ fov: 38, near: 0.5, far: 160, position: [0, 18, 20] }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          style={{ position: 'absolute', inset: 0 }}
          onCreated={() => requestAnimationFrame(() => setReady(true))}
        >
          <SceneLights scene={scene} />
          {scene === 'field' ? (
            <FieldScene beacon={beacon} onGround={onGround} />
          ) : (
            <GymScene beacon={beacon} final={final} onGround={onGround} onSign={() => onNpcTap('sign')} />
          )}
          <DoorHotspot scene={scene} reg={labels} onTap={onDoorTap} />
          {placements
            .filter((p) => p.scene === scene)
            .map((p, i) => (
              <NpcActor
                key={`${p.id}-${current}`}
                p={p}
                seed={i + 1}
                world={world}
                current={current}
                breath={breath}
                breathDone={breathDone}
                line={line}
                mode={mode}
                exprOverride={isMini(mode) && p.id === MINI_FRIEND[mode] ? friendExpr : null}
                reg={labels}
                onTap={onNpcTap}
              />
            ))}
          <PlayerActor world={world} suit={suit ?? SUIT_COLORS[0].color} mode={mode} breath={breath} reg={labels} />
          <GuideArrow world={world} target={beacon} show={mode === 'explore'} icon={compassIcon} text={compassText} flash={guideFlash} />
          {scene === 'field' && (
            <BadmintonRig
              world={world}
              game={game}
              active={mode === 'badminton'}
              idle={placements.find((p) => p.id === 'minho' && p.scene === 'field') ?? null}
              juggle={mode === 'explore' || mode === 'banner'}
              onEvent={onMiniEvent}
            />
          )}
          {scene === 'gym' && (
            <PingPongRig
              world={world}
              game={pgame}
              active={mode === 'pingpong'}
              idle={placements.find((p) => p.id === 'yuchan' && p.scene === 'gym') ?? null}
              juggle={mode === 'explore' || mode === 'banner'}
              onEvent={onMiniEvent}
            />
          )}
          <TapMarker get={() => world.current.tap} />
          <Runtime
            world={world}
            placements={placements}
            current={current}
            onArriveTalk={talkTo}
            onDoor={goThroughDoor}
            onNear={setNear}
          />
          <LabelProjector reg={labels} />
        </Canvas>
        <LabelLayer reg={labels} items={labelItems} />

        {/* ---------- HUD ---------- */}
        <div data-hud className="absolute left-3 top-3 sm:left-4 sm:top-4 z-20 flex items-center gap-2.5 bg-white/90 backdrop-blur rounded-full shadow-md pl-1.5 pr-4 py-1.5">
          <span className="relative w-10 h-10 shrink-0">
            <img
              src={portraitFor(suit)}
              alt=""
              draggable={false}
              className="w-10 h-10 rounded-full object-cover bg-slate-100"
              style={{ boxShadow: `0 0 0 2.5px ${suit ?? SUIT_COLORS[0].color}` }}
            />
            <span
              className="absolute -bottom-1 -right-1.5 min-w-[20px] h-5 px-1 rounded-full text-white text-[11px] font-black flex items-center justify-center ring-2 ring-white"
              style={{ background: suit ?? SUIT_COLORS[0].color }}
            >
              {student.studentNumber}
            </span>
          </span>
          <span className="leading-tight min-w-0">
            <span className="block text-[11px] text-slate-400 font-bold">
              {student.grade || 1}학년 {student.classNum || 1}반
            </span>
            <span className="block text-sm text-slate-900 font-extrabold truncate max-w-[110px]">{name}</span>
          </span>
        </div>

        <div
          data-hud
          className={`absolute right-3 top-3 sm:right-4 sm:top-4 z-20 flex items-center gap-1.5 bg-white/90 backdrop-blur rounded-full shadow-md px-3 py-2 ${isMini(mode) ? 'hidden' : ''}`}
          aria-label={`배지 ${Math.min(current, 4)}개`}
        >
          {BADGE_ICONS.map((Icon, i) => {
            const got = i < current;
            return (
              <motion.span
                key={i}
                title={STATIONS[i].badge}
                initial={false}
                animate={got && banner === i ? { scale: [1, 1.5, 1], rotate: [0, -12, 0] } : { scale: 1 }}
                transition={{ duration: 0.6, delay: 0.5 }}
                className={`w-7 h-7 rounded-full flex items-center justify-center ${got ? 'bg-amber-400 text-white shadow-sm shadow-amber-500/40' : 'bg-slate-100 text-slate-300'}`}
              >
                <Icon className="w-4 h-4" strokeWidth={2.5} />
              </motion.span>
            );
          })}
          <span className="text-sm font-black text-slate-700 ml-1 tabular-nums">{Math.min(current, 4)}/4</span>
        </div>

        {/* 다음 할 일 */}
        <AnimatePresence>
          {mode === 'explore' && (
            <motion.div
              data-hud
              key="quest"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="absolute left-1/2 -translate-x-1/2 top-[64px] md:top-4 z-20 flex items-center gap-2 bg-slate-900/85 backdrop-blur text-white rounded-full pl-4 pr-1.5 py-1.5 shadow-lg max-w-[calc(100%-24px)]"
            >
              <span className="text-[11px] font-black text-amber-300 shrink-0">{final ? 'FINAL' : `STAGE ${current + 1}`}</span>
              <span className="text-sm font-bold truncate">
                {target.todo}
                {!targetHere && <span className="text-white/60"> · {target.scene === 'gym' ? '탁마관 안' : '운동장'}</span>}
              </span>
              {/* 길 안내 나침반: 다음 목적지 방향과 거리(직접 걸어가기) */}
              <span
                className="shrink-0 h-9 pl-2 pr-3 rounded-full bg-amber-400 text-slate-900 text-sm font-black flex items-center gap-1.5 tabular-nums"
                aria-label="다음 목적지 방향"
              >
                <span ref={compassIcon} className="w-6 h-6 rounded-full bg-white/70 flex items-center justify-center">
                  <Navigation2 className="w-3.5 h-3.5 fill-slate-900" />
                </span>
                <span ref={compassText} className="min-w-[2.6em] text-left">
                  …
                </span>
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 대화 버튼 */}
        <AnimatePresence>
          {mode === 'explore' && near && nearSpeaker && (
            <motion.button
              data-hud
              key={near}
              type="button"
              initial={{ opacity: 0, y: 16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              onClick={() => talkTo(near)}
              className="absolute left-1/2 -translate-x-1/2 bottom-5 z-20 h-14 pl-2 pr-6 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white font-black text-base shadow-xl shadow-emerald-600/30 flex items-center gap-2.5"
            >
              <span className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </span>
              {near === 'sign' ? '안내판 읽기' : `${withJosa(nearSpeaker.name)} 대화하기`}
            </motion.button>
          )}
        </AnimatePresence>

        {/* 조작 안내 */}
        <AnimatePresence>
          {mode === 'explore' && showHint && !near && (
            <motion.div
              key="hint"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute left-1/2 -translate-x-1/2 bottom-5 z-20 flex items-center gap-3 bg-white/90 backdrop-blur rounded-full shadow-md px-4 py-2.5 text-sm font-bold text-slate-600 pointer-events-none whitespace-nowrap"
            >
              <span className="flex items-center gap-1.5">
                <MousePointerClick className="w-4 h-4 text-emerald-600" /> 톡: 걸어가기
              </span>
              <span className="w-px h-4 bg-slate-200" />
              <span className="flex items-center gap-1.5">
                <Hand className="w-4 h-4 text-emerald-600" /> 왼쪽 아래 스틱: 누른 채 끌기
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 조이스틱 */}
        {joyUI && (
          <div className="absolute z-20 pointer-events-none" style={{ left: joyUI.x, top: joyUI.y }}>
            <div className="absolute -translate-x-1/2 -translate-y-1/2 w-[116px] h-[116px] rounded-full bg-white/25 ring-2 ring-white/70 backdrop-blur-[2px]" />
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white shadow-lg ring-4 ring-emerald-400/60"
              style={{ left: joyUI.dx, top: joyUI.dy }}
            />
          </div>
        )}

        {/* 왼쪽 아래: 항상 보이는 가상 스틱(태블릿용) */}
        {mode === 'explore' && !pickingSuit && <VirtualStick world={world} onStart={stopAuto} />}
        {isMini(mode) && bUI.phase !== 'intro' && <VirtualStick key="bstick" world={world} onStart={() => {}} horizontal />}

        {/* 배드민턴·탁구 화면 */}
        {mode === 'badminton' && (
          <BadmintonHud
            ui={bUI}
            onSwing={() => {
              game.current.swingReq = true;
            }}
            onStart={beginRally}
            onExit={exitMini}
          />
        )}
        {mode === 'pingpong' && (
          <PingPongHud
            ui={bUI}
            onSwing={() => {
              pgame.current.swingReq = true;
            }}
            onStart={beginRally}
            onExit={exitMini}
            onChip={chooseChip}
          />
        )}

        {/* 오른쪽 아래 버튼 */}
        {mode === 'explore' && (
          <div data-hud className="absolute right-3 bottom-3 sm:right-4 sm:bottom-4 z-20 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setFull((v) => !v)}
              className="w-11 h-11 rounded-full bg-white/90 backdrop-blur shadow-md text-slate-600 hover:text-emerald-600 flex items-center justify-center"
              title={full ? '작게 보기' : '크게 보기'}
              aria-label={full ? '작게 보기' : '크게 보기'}
            >
              {full ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>
          </div>
        )}

        {/* 장소 이름 */}
        <AnimatePresence>
          {placeToast && (
            <motion.div
              key={placeToast}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute left-1/2 -translate-x-1/2 top-[26%] z-30 pointer-events-none text-center"
            >
              <div className="text-[11px] font-black tracking-[0.3em] text-emerald-700/80">NOW ENTERING</div>
              <div className="mt-1 px-7 py-2.5 rounded-2xl bg-white/90 backdrop-blur shadow-xl text-2xl font-black text-slate-900">{placeToast}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 대화창 */}
        <AnimatePresence>
          {mode === 'dialogue' && dialogue && line && (
            <DialogueBox
              key="dlg"
              line={line}
              lineKey={`${dialogue.key}`}
              onNext={() => runAction(line.then ?? { type: 'next' })}
              onChoose={(c: DialogueChoice) => runAction(c.action)}
            />
          )}
        </AnimatePresence>

        {mode === 'breathing' && <BreathingPanel state={breath} friend="도윤이" onDone={finishBreathing} />}

        {/* 클리어 축하 */}
        <AnimatePresence>
          {banner !== null && STATIONS[banner] && (
            <motion.button
              data-hud
              key="banner"
              type="button"
              onClick={skipBanner}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/10"
              aria-label="건너뛰기"
            >
              <motion.div
                initial={{ scale: 0.6, y: 20, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                className="relative bg-white rounded-[30px] shadow-2xl px-10 py-7 text-center"
              >
                <div className="absolute inset-0 -z-10 rounded-[30px] world-rays" />
                <div className="text-[13px] font-black tracking-[0.25em] text-amber-500">STAGE CLEAR</div>
                <div className="text-4xl font-black text-emerald-600 tracking-tight mt-1">STAGE {banner + 1} CLEAR!</div>
                <div className="mt-4 flex items-center justify-center gap-3">
                  {(() => {
                    const Icon = BADGE_ICONS[banner] ?? Trophy;
                    return (
                      <motion.span
                        initial={{ rotate: -180, scale: 0 }}
                        animate={{ rotate: 0, scale: 1 }}
                        transition={{ delay: 0.25, type: 'spring', stiffness: 260, damping: 14 }}
                        className="w-14 h-14 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/40"
                      >
                        <Icon className="w-7 h-7" strokeWidth={2.5} />
                      </motion.span>
                    );
                  })()}
                  <span className="text-left">
                    <span className="block font-extrabold text-slate-900 text-lg">{STATIONS[banner].badge} 획득</span>
                    <span className="block text-slate-500 font-semibold">{STATIONS[banner].skill} 역량이 자랐어요</span>
                  </span>
                </div>
              </motion.div>
            </motion.button>
          )}
        </AnimatePresence>

        {pickingSuit && <SuitPicker name={name} initial={suit ?? SUIT_COLORS[0].color} onPick={pickSuit} />}

        {/* 장면 전환 */}
        <div
          className={`absolute inset-0 z-40 bg-white pointer-events-none transition-opacity duration-300 ${fade ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>

      {!full && (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => enterStage(current)}
            className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm shadow-sm ring-1 ring-slate-900/[0.06] flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 text-emerald-600 fill-emerald-600" />
            걷지 않고 바로 입장 · {final ? '어울림 시상대' : `스테이지 ${current + 1} ${target.title}`}
          </button>
          <button
            type="button"
            onClick={onUse2D}
            className="w-full sm:w-auto h-12 px-5 rounded-2xl text-slate-500 hover:text-slate-700 hover:bg-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <MapIcon className="w-4 h-4" /> 간단한 지도로 보기
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- 조명 ---------- */

const SceneLights: React.FC<{ scene: SceneId }> = ({ scene }) =>
  scene === 'field' ? (
    <>
      <hemisphereLight args={['#FFFFFF', '#9CC39A', 1.15]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[14, 26, 14]}
        intensity={2.1}
        color="#FFF2DC"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-27}
        shadow-camera-right={27}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
    </>
  ) : (
    <>
      <hemisphereLight args={['#FFF8EC', '#C7AE8A', 1.05]} />
      <ambientLight intensity={0.5} />
      <directionalLight
        position={[8, 22, 18]}
        intensity={1.7}
        color="#FFF6E8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
      <pointLight position={[0, 5, -4]} intensity={18} distance={14} color="#FFE7B0" />
    </>
  );

/* ---------- 문 누르기 영역 ---------- */

const DoorHotspot: React.FC<{ scene: SceneId; reg: LabelRegistry; onTap: () => void }> = ({ scene, reg, onTap }) => {
  const d = SCENES[scene].door;
  useEffect(() => {
    const lx = d.x + (scene === 'gym' ? 0.4 : 0);
    reg.anchors.set('door', (v) => {
      v.set(lx, 3.6, d.z);
      return true;
    });
    return () => {
      reg.anchors.delete('door');
    };
  }, [scene, d.x, d.z, reg]);
  return (
    <mesh
      position={scene === 'field' ? [d.x, 1.3, d.z - 0.4] : [d.x - 0.3, 1.3, d.z]}
      visible={false}
      onClick={(e) => {
        if (e.delta > 12) return;
        e.stopPropagation();
        onTap();
      }}
    >
      <boxGeometry args={scene === 'field' ? [2.6, 2.8, 0.6] : [0.6, 2.8, 2.4]} />
    </mesh>
  );
};

/* ---------- 길 안내 화살표 ---------- */

// 캐릭터 발밑에서 다음 목적지(노란 빛기둥) 쪽을 가리키는 바닥 화살표 + 위쪽 나침반 갱신
const ARROW_GEO = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.62);
  sh.lineTo(0.42, 0.12);
  sh.lineTo(0.17, 0.12);
  sh.lineTo(0.17, -0.3);
  sh.lineTo(-0.17, -0.3);
  sh.lineTo(-0.17, 0.12);
  sh.lineTo(-0.42, 0.12);
  sh.closePath();
  const g = new THREE.ShapeGeometry(sh);
  g.rotateX(-Math.PI / 2); // 바닥에 눕힘: 화살 끝이 -z(앞)쪽
  g.rotateY(Math.PI); // 화살 끝이 +z쪽을 보게
  return g;
})();

const GuideArrow: React.FC<{
  world: React.MutableRefObject<WorldState>;
  target: { x: number; z: number; y: number } | null;
  show: boolean;
  icon: React.RefObject<HTMLSpanElement | null>;
  text: React.RefObject<HTMLSpanElement | null>;
  flash: React.MutableRefObject<number>;
}> = ({ world, target, show, icon, text, flash }) => {
  const group = useRef<THREE.Group>(null);
  const arrow = useRef<THREE.Mesh>(null);
  // 위쪽 띠가 다시 나타나면 새 DOM이 생기므로, 요소가 바뀌면 다시 씀
  const last = useRef<{ deg: number; label: string; iconEl: HTMLElement | null; textEl: HTMLElement | null }>({ deg: 999, label: '', iconEl: null, textEl: null });
  const mats = useMemo(
    () => ({
      fill: new THREE.MeshBasicMaterial({ color: '#FBBF24', transparent: true, opacity: 0.92, depthWrite: false }),
      edge: new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85, depthWrite: false })
    }),
    []
  );
  useFrame((st) => {
    const g = group.current;
    if (!g) return;
    const w = world.current;
    if (!target) {
      g.visible = false;
      return;
    }
    const dx = target.x - w.pos.x;
    const dz = target.z - w.pos.z;
    const d = Math.hypot(dx, dz);
    const t = st.clock.elapsedTime;
    const flashing = performance.now() - flash.current < 2500;
    g.visible = show && d > 2.4;
    g.position.set(w.pos.x, w.pos.y + 0.06, w.pos.z);
    g.rotation.y = Math.atan2(dx, dz);
    if (arrow.current) {
      arrow.current.position.z = 1.15 + Math.sin(t * 5) * 0.12;
      arrow.current.scale.setScalar(flashing ? 1.35 + Math.sin(t * 10) * 0.12 : 1);
    }
    // 화면 위쪽이 -z이므로 나침반 각도는 atan2(dx, -dz)
    const deg = Math.round((Math.atan2(dx, -dz) * 180) / Math.PI);
    const label = d < 2.4 ? '도착!' : `${Math.max(1, Math.round(d))}m`;
    const L = last.current;
    if (icon.current && (icon.current !== L.iconEl || Math.abs(deg - L.deg) >= 2)) {
      icon.current.style.transform = `rotate(${deg}deg)`;
      L.deg = deg;
      L.iconEl = icon.current;
    }
    if (text.current && (text.current !== L.textEl || label !== L.label)) {
      text.current.textContent = label;
      L.label = label;
      L.textEl = text.current;
    }
  });
  return (
    <group ref={group} visible={false}>
      <mesh ref={arrow} geometry={ARROW_GEO} material={mats.fill} renderOrder={5}>
        <mesh geometry={ARROW_GEO} material={mats.edge} scale={1.18} position={[0, -0.005, -0.04]} renderOrder={4} />
      </mesh>
    </group>
  );
};

/* ---------- 가상 스틱 ---------- */

const STICK_R = 44; // 손잡이가 움직일 수 있는 거리(px)

const VirtualStick: React.FC<{ world: React.MutableRefObject<WorldState>; onStart: () => void; horizontal?: boolean }> = ({
  world,
  onStart,
  horizontal = false
}) => {
  const base = useRef<HTMLDivElement>(null);
  const pid = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, on: false });

  const move = (e: React.PointerEvent) => {
    const el = base.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    // 배드민턴에서는 좌우로만
    const dy = horizontal ? 0 : e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    const k = Math.min(1, d / STICK_R);
    const nx = d > 0 ? (dx / d) * k : 0;
    const ny = d > 0 ? (dy / d) * k : 0;
    world.current.joy = { active: true, x: nx, y: ny };
    setKnob({ x: nx * STICK_R, y: ny * STICK_R, on: true });
  };
  const end = (e: React.PointerEvent) => {
    if (pid.current !== e.pointerId) return;
    pid.current = null;
    world.current.joy = { active: false, x: 0, y: 0 };
    setKnob({ x: 0, y: 0, on: false });
  };
  // 대화가 열리는 등 스틱이 사라질 때 걷던 방향이 남지 않게
  useEffect(
    () => () => {
      if (pid.current !== null) world.current.joy = { active: false, x: 0, y: 0 };
    },
    [world]
  );

  return (
    <div
      data-hud
      data-stick
      ref={base}
      role="slider"
      aria-label="이동 스틱: 누른 채 끌면 그 방향으로 걸어가요"
      aria-valuetext={knob.on ? '움직이는 중' : '멈춤'}
      className="absolute left-3 bottom-3 sm:left-5 sm:bottom-5 z-20 w-[124px] h-[124px] sm:w-[136px] sm:h-[136px] rounded-full touch-none select-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        e.stopPropagation();
        pid.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onStart();
        move(e);
      }}
      onPointerMove={(e) => {
        if (pid.current === e.pointerId) move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 받침: 반투명 원 + 네 방향 화살표 */}
      <div
        className={`absolute inset-0 rounded-full backdrop-blur-[3px] transition-colors ${knob.on ? 'bg-white/45' : 'bg-white/30'}`}
        style={{ boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.85), 0 10px 24px -8px rgba(15,23,42,0.35)' }}
      />
      {(horizontal ? [90, 270] : [0, 90, 180, 270]).map((deg) => (
        <svg
          key={deg}
          viewBox="0 0 12 8"
          className="absolute left-1/2 top-1/2 w-3.5 h-2.5 -ml-[7px] -mt-[5px] pointer-events-none"
          style={{ transform: `rotate(${deg}deg) translateY(-50px)` }}
          aria-hidden="true"
        >
          <path d="M1 7 L6 2 L11 7" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
        </svg>
      ))}
      {/* 손잡이 */}
      <div
        className={`absolute left-1/2 top-1/2 w-14 h-14 -ml-7 -mt-7 rounded-full bg-white flex items-center justify-center pointer-events-none ${
          knob.on ? '' : 'transition-transform duration-150'
        }`}
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px) scale(${knob.on ? 1.06 : 1})`,
          boxShadow: knob.on
            ? '0 0 0 5px rgba(16,185,129,0.55), 0 8px 18px -4px rgba(6,95,70,0.45)'
            : '0 0 0 4px rgba(16,185,129,0.35), 0 6px 14px -4px rgba(15,23,42,0.35)'
        }}
      >
        <span className={`w-5 h-5 rounded-full ${knob.on ? 'bg-emerald-500' : 'bg-emerald-400/80'}`} />
      </div>
      {!knob.on && (
        <span className="absolute left-1/2 -translate-x-1/2 -top-6 px-2 py-0.5 rounded-full bg-slate-900/55 text-white text-[11px] font-bold whitespace-nowrap pointer-events-none">
          {horizontal ? '좌우 이동' : '이동'}
        </span>
      )}
    </div>
  );
};

/* ---------- 내 캐릭터 ---------- */

const dustGeo = new THREE.SphereGeometry(0.07, 8, 6);

const PlayerActor: React.FC<{
  world: React.MutableRefObject<WorldState>;
  suit: string;
  mode: Mode;
  breath: React.MutableRefObject<BreathState>;
  reg: LabelRegistry;
}> = ({ world, suit, mode, breath, reg }) => {
  const group = useRef<THREE.Group>(null);
  useEffect(() => {
    reg.anchors.set('me', (v) => {
      if (!group.current) return false;
      group.current.getWorldPosition(v);
      v.y += 2.62;
      return true;
    });
    return () => {
      reg.anchors.delete('me');
    };
  }, [reg]);
  const motionRef = useRef<Motion>(makeMotion());
  const prop = mode === 'badminton' ? ('racket' as const) : mode === 'pingpong' ? ('paddle' as const) : null;
  const look = useMemo(() => ({ ...PLAYER_LOOK(suit), ...(prop ? { prop } : {}) }), [suit, prop]);
  const dust = useRef<{ mesh: THREE.Mesh | null; life: number }[]>(Array.from({ length: 10 }, () => ({ mesh: null, life: 0 })));
  const dustMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#EFE4D2', transparent: true, opacity: 0.4, roughness: 1, depthWrite: false }), []);
  const lastDust = useRef(0);
  const dustIdx = useRef(0);
  const [sitting, setSitting] = useState(false);

  useFrame((st, dt) => {
    const w = world.current;
    if (!group.current) return;
    group.current.position.copy(w.pos);
    group.current.rotation.y = w.rot;
    const speed = w.vel.length();
    const m = motionRef.current;
    m.walking = speed > 0.35;
    m.speed = Math.min(1, speed / MAX_SPEED);
    m.breath = w.mode === 'breathing' ? breath.current.value : 0;
    m.cheer = performance.now() < (w.cheerUntil.me ?? 0);
    m.swingAt = w.meSwing;
    m.swingSide = w.meSwingSide;
    const shouldSit = w.mode === 'breathing' && !!w.sit;
    if (shouldSit !== sitting) setSitting(shouldSit);

    // 발밑 먼지
    const t = st.clock.elapsedTime;
    if (speed > 2.5 && t - lastDust.current > 0.16) {
      lastDust.current = t;
      const d = dust.current[dustIdx.current % dust.current.length];
      dustIdx.current++;
      if (d.mesh) {
        d.life = 1;
        d.mesh.position.set(w.pos.x - Math.sin(w.rot) * 0.25 + (Math.random() - 0.5) * 0.2, w.pos.y + 0.08, w.pos.z - Math.cos(w.rot) * 0.25);
      }
    }
    dust.current.forEach((d) => {
      if (!d.mesh) return;
      if (d.life <= 0) {
        d.mesh.visible = false;
        return;
      }
      d.life -= dt * 2.2;
      d.mesh.visible = true;
      d.mesh.scale.setScalar(0.4 + (1 - d.life) * 1.1);
      d.mesh.position.y += dt * 0.4;
    });
  });

  return (
    <>
      <group ref={group}>
        <Character look={look} expression={mode === 'breathing' ? 'calm' : 'happy'} pose={sitting ? 'sit' : 'stand'} motion={motionRef} seed={0.3} />
      </group>
      {dust.current.map((d, i) => (
        <mesh
          key={i}
          ref={(el) => {
            d.mesh = el;
          }}
          geometry={dustGeo}
          material={dustMat}
          visible={false}
        />
      ))}
    </>
  );
};

/* ---------- 친구·선생님 ---------- */

const npcPose = (p: NpcPlacement, current: number): 'stand' | 'sit' | 'bench' =>
  p.pose === 'bench' ? 'bench' : p.pose === 'sit' && !(current >= 4 && p.id === 'doyun') ? 'sit' : 'stand';

const npcHeadY = (p: NpcPlacement, current: number) => {
  const pose = npcPose(p, current);
  return pose === 'sit' ? 1.75 : pose === 'bench' ? 2.2 : 2.55;
};

const npcEmote = (id: string, current: number): '!' | '…' | '♥' | 'event' | null => {
  if (id === 'minho' || id === 'yuchan') return 'event'; // 쉬는 시간 배드민턴·탁구(선택)
  if (current >= 4 && ['doyun', 'siwoo', 'junseo', 'taemin'].includes(id)) return '♥';
  const station = stationOfNpc(id, current);
  if (station === null) return null;
  if (station === current) return '!';
  if (station > current) return '…';
  return null;
};

/** 친구 머리 위 이름표(+ 할 일 표시) */
const NpcTag: React.FC<{ id: string; current: number; showEmote: boolean }> = ({ id, current, showEmote }) => {
  const speaker = SPEAKERS[id];
  const emote = showEmote ? npcEmote(id, current) : null;
  return (
    <div className="flex flex-col items-center gap-1">
      {emote === 'event' && (
        <span
          className={`world-bob w-8 h-8 rounded-full flex items-center justify-center bg-white shadow-lg ring-4 ${
            id === 'yuchan' ? 'text-orange-500 ring-orange-200/70' : 'text-rose-500 ring-rose-200/70'
          }`}
        >
          {id === 'yuchan' ? <PaddleIcon className="w-5 h-5" /> : <ShuttleIcon className="w-5 h-5" />}
        </span>
      )}
      {emote && emote !== 'event' && (
        <span
          className={`world-bob w-8 h-8 rounded-full flex items-center justify-center font-black text-lg shadow-lg ${
            emote === '!' ? 'bg-amber-400 text-white ring-4 ring-amber-200' : emote === '♥' ? 'bg-rose-400 text-white' : 'bg-white text-slate-400'
          }`}
        >
          {emote}
        </span>
      )}
      <span className="px-2 py-0.5 rounded-full text-white text-[11px] font-black whitespace-nowrap shadow" style={{ background: speaker.tag }}>
        {speaker.name}
      </span>
    </div>
  );
};

const NpcActor: React.FC<{
  p: NpcPlacement;
  seed: number;
  world: React.MutableRefObject<WorldState>;
  current: number;
  breath: React.MutableRefObject<BreathState>;
  breathDone: boolean;
  line: DialogueLine | null;
  mode: Mode;
  exprOverride: Expression | null; // 탁구 중 유찬이 표정(아쉬움·기쁨)
  reg: LabelRegistry;
  onTap: (id: string) => void;
}> = ({ p, seed, world, current, breath, breathDone, line, mode, exprOverride, reg, onTap }) => {
  const group = useRef<THREE.Group>(null);
  const motionRef = useRef<Motion>(makeMotion());
  const speaker = SPEAKERS[p.id];
  const final = current >= 4;
  const station = stationOfNpc(p.id, current);
  const [breathExpr, setBreathExpr] = useState<Expression>('angry');

  const baseExpr = (): Expression => {
    if (final) return 'happy';
    switch (p.id) {
      case 'doyun':
        return current > 1 ? 'happy' : breathDone ? 'calm' : 'angry';
      case 'siwoo':
      case 'junseo':
        return current > 2 ? 'happy' : 'angry';
      case 'taemin':
        return current > 3 ? 'happy' : 'worried';
      default:
        return 'happy';
    }
  };
  let expression = baseExpr();
  if (mode === 'dialogue' && line?.speaker === p.id && line.expr) expression = line.expr;
  if (mode === 'breathing' && p.id === 'doyun') expression = breathExpr;
  if (exprOverride) expression = exprOverride;

  const talking = mode === 'dialogue' && world.current.talkWith && (line?.speaker === p.id || (station !== null && STATIONS[station]?.npcs.includes(p.id)));

  useFrame((st) => {
    const w = world.current;
    const g = group.current;
    if (!g) return;
    const m = motionRef.current;
    // 배드민턴·탁구 중: 같이 치는 친구만 코트로, 나머지는 잠깐 숨김(놀이 화면을 가리지 않게)
    if (isMini(w.mode)) {
      const ov = w.actors[p.id];
      g.visible = !!ov;
      if (!ov) return;
      g.position.set(ov.x, 0, ov.z);
      g.rotation.y = ov.rot;
      m.walking = ov.speed > 0.35;
      m.speed = Math.min(1, ov.speed / MAX_SPEED);
      m.swingAt = ov.swingAt;
      m.swingSide = ov.swingSide ?? 1;
      m.cheer = ov.cheer;
      m.anger = 0;
      m.juggle = false;
      return;
    }
    g.visible = true;
    m.walking = false;
    m.juggle = w.mode === 'explore' || w.mode === 'banner';
    const layout = SCENES[p.scene];
    g.position.set(p.x, groundY(layout, p.x, p.z), p.z);
    const dx = w.pos.x - p.x;
    const dz = w.pos.z - p.z;
    const dist = Math.hypot(dx, dz);
    let face = p.facing;
    if (w.mode === 'breathing' && p.id === 'doyun') face = 0.15;
    else if (talking || (dist < 3.4 && w.mode !== 'banner')) face = Math.atan2(dx, dz);
    g.rotation.y = angleLerp(g.rotation.y, face, 0.12);
    w.npcRot[p.id] = g.rotation.y;

    m.cheer = final ? Math.sin(st.clock.elapsedTime * 0.7 + seed) > 0.3 : performance.now() < (w.cheerUntil[p.id] ?? 0);
    if (w.mode === 'breathing' && p.id === 'doyun') {
      m.breath = breath.current.value;
      m.anger = breath.current.anger;
      const e: Expression = breath.current.anger > 0.62 ? 'angry' : breath.current.anger > 0.28 ? 'worried' : 'calm';
      if (e !== breathExpr) setBreathExpr(e);
    } else {
      m.breath = 0;
      m.anger = expression === 'angry' ? 0.75 : 0;
    }
  });

  const pose = npcPose(p, current);
  useEffect(() => {
    const headY = npcHeadY(p, current);
    reg.anchors.set(p.id, (v) => {
      if (!group.current) return false;
      group.current.getWorldPosition(v);
      v.y += headY;
      return true;
    });
    return () => {
      reg.anchors.delete(p.id);
    };
  }, [p, current, reg]);

  return (
    <group
      ref={group}
      onClick={(e) => {
        if (e.delta > 12) return;
        e.stopPropagation();
        onTap(p.id);
      }}
    >
      <Character look={speaker.look!} expression={expression} pose={pose} motion={motionRef} seed={seed} />
      {/* 누르기 쉽도록 보이지 않는 큰 영역 */}
      <mesh position={[0, 0.9, 0]} visible={false}>
        <cylinderGeometry args={[0.7, 0.7, 2, 8]} />
      </mesh>
    </group>
  );
};

/* ---------- 매 프레임: 이동·충돌·도착·카메라 ---------- */

const Runtime: React.FC<{
  world: React.MutableRefObject<WorldState>;
  placements: NpcPlacement[];
  current: number;
  onArriveTalk: (id: string) => void;
  onDoor: () => void;
  onNear: (id: string | null) => void;
}> = ({ world, placements, current, onArriveTalk, onDoor, onNear }) => {
  const { camera, size } = useThree();
  const camPos = useRef(new THREE.Vector3());
  const camLook = useRef(new THREE.Vector3());
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), []);
  const grids = useRef<Partial<Record<SceneId, Grid>>>({});
  useEffect(() => {
    grids.current = {};
  }, [placements]);
  const npcCirclesFor = (sc: SceneId) => {
    const list = placements.filter((n) => n.scene === sc).map((n) => ({ x: n.x, z: n.z, r: n.pose ? 0.6 : 0.42 }));
    if (sc === 'gym' && current < 4) list.push({ x: -2.4, z: -4.9, r: 0.5 });
    return list;
  };
  const gridFor = (sc: SceneId) => {
    if (!grids.current[sc]) grids.current[sc] = buildGrid(SCENES[sc], npcCirclesFor(sc), PLAYER_R);
    return grids.current[sc]!;
  };

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const w = world.current;
    w.clock = st.clock.elapsedTime;
    // 배드민턴·탁구 중에는 놀이 쪽(Rig)이 캐릭터와 카메라를 움직임
    if (isMini(w.mode)) {
      if (w.near !== null) {
        w.near = null;
        onNear(null);
      }
      return;
    }
    const layout = SCENES[w.scene];
    const here = placements.filter((n) => n.scene === w.scene);
    const npcCircles = npcCirclesFor(w.scene);

    // 1) 가고 싶은 방향
    let dirX = 0;
    let dirZ = 0;
    let gain = 1;
    if (w.mode === 'explore') {
      if (w.joy.active && Math.hypot(w.joy.x, w.joy.y) > 0.12) {
        dirX = w.joy.x;
        dirZ = w.joy.y;
        gain = Math.min(1, Math.hypot(dirX, dirZ) * 1.15);
      } else if (w.keys.size) {
        if (w.keys.has('u')) dirZ -= 1;
        if (w.keys.has('d')) dirZ += 1;
        if (w.keys.has('l')) dirX -= 1;
        if (w.keys.has('r')) dirX += 1;
      } else {
        if (w.target) {
          // 장애물을 피해 가는 길을 한 번 계산해 두고 중간 점을 차례로 따라감
          const key = `${w.scene}:${w.target.x.toFixed(2)},${w.target.z.toFixed(2)}`;
          if (w.pathKey !== key) {
            w.path = findPath(gridFor(w.scene), w.pos, w.target) ?? [w.target];
            w.pathKey = key;
          }
          while (w.path && w.path.length > 1 && Math.hypot(w.path[0].x - w.pos.x, w.path[0].z - w.pos.z) < 0.5) w.path.shift();
          const wp = w.path && w.path.length ? w.path[0] : w.target;
          const last = !w.path || w.path.length <= 1;
          const dx = wp.x - w.pos.x;
          const dz = wp.z - w.pos.z;
          const d = Math.hypot(dx, dz);
          if (last && d < 0.12) {
            w.target = null;
            w.path = null;
            w.pathKey = '';
          } else if (d > 1e-4) {
            dirX = dx / d;
            dirZ = dz / d;
            gain = last ? Math.min(1, d / 0.7) * 0.85 + 0.15 : 1;
          }
        }
      }
    }
    const len = Math.hypot(dirX, dirZ);
    if (len > 0) {
      dirX /= len;
      dirZ /= len;
    }
    const want = new THREE.Vector2(dirX * MAX_SPEED * gain, dirZ * MAX_SPEED * gain);
    const accel = len > 0 ? 14 : 18;
    w.vel.lerp(want, 1 - Math.exp(-dt * accel));
    if (w.mode !== 'explore') w.vel.set(0, 0);

    // 2) 움직이고 충돌 처리
    const before = { x: w.pos.x, z: w.pos.z };
    const next = resolve({ x: w.pos.x + w.vel.x * dt, z: w.pos.z + w.vel.y * dt }, layout, npcCircles);
    const moved = Math.hypot(next.x - before.x, next.z - before.z);
    w.pos.x = next.x;
    w.pos.z = next.z;
    if (dt > 0) {
      // 벽에 막힌 만큼 속도도 줄여서 미끄러지듯
      w.vel.set((next.x - before.x) / dt, (next.z - before.z) / dt);
    }
    const gy = groundY(layout, w.pos.x, w.pos.z);
    w.pos.y = THREE.MathUtils.lerp(w.pos.y, gy, 1 - Math.exp(-dt * 16));
    if (w.vel.lengthSq() > 0.09 && w.mode === 'explore') {
      w.rot = angleLerp(w.rot, Math.atan2(w.vel.x, w.vel.y), 1 - Math.exp(-dt * 14));
    }

    // 막혀서 못 가면 멈춤
    if (w.target && w.mode === 'explore') {
      if (moved < 0.004) w.stuck += dt;
      else w.stuck = 0;
      if (w.stuck > 0.45) {
        w.target = null;
        w.path = null;
        w.pathKey = '';
        w.stuck = 0;
      }
    }

    // 3) 도착 판정
    if (w.mode === 'explore') {
      if (w.pendingTalk) {
        const anchor = talkAnchor(w.pendingTalk, current, placements);
        if (anchor && anchor.scene === w.scene) {
          const d = Math.hypot(anchor.x - w.pos.x, anchor.z - w.pos.z);
          if (d < 1.75 || (!w.target && d < 2.6)) {
            const id = w.pendingTalk;
            w.pendingTalk = null;
            w.target = null;
            onArriveTalk(id);
          } else if (!w.target) {
            w.pendingTalk = null;
          }
        }
      }
      const door = layout.door;
      if (performance.now() > w.doorLock && Math.hypot(door.x - w.pos.x, door.z - w.pos.z) < door.r) {
        w.doorLock = performance.now() + 2000;
        onDoor();
      }
      // 가까운 친구
      let nearest: string | null = null;
      let best = 2.3;
      here.forEach((n) => {
        const a = talkAnchor(n.id, current, placements) ?? n;
        const d = Math.hypot(a.x - w.pos.x, a.z - w.pos.z);
        if (d < best) {
          best = d;
          nearest = n.id;
        }
      });
      if (w.scene === 'gym' && current < 4) {
        const d = Math.hypot(-2.4 - w.pos.x, -4.9 - w.pos.z);
        if (d < Math.min(best, 2.0)) nearest = 'sign';
      }
      if (nearest !== w.near) {
        w.near = nearest;
        onNear(nearest);
      }
    } else if (w.near !== null) {
      w.near = null;
      onNear(null);
    }

    // 4) 카메라
    const portrait = size.width / size.height < 1;
    const k = portrait ? 1.45 : size.width / size.height < 1.3 ? 1.15 : 1;
    if ((w.mode === 'dialogue' || w.mode === 'fade') && w.talkWith) {
      const a = w.talkWith;
      let ux = w.pos.x - a.x;
      let uz = w.pos.z - a.z;
      const ul = Math.hypot(ux, uz) || 1;
      ux /= ul;
      uz /= ul;
      // 두 사람을 옆에서 비슷한 크기로 담는 투샷. 양쪽 중 다른 친구에게 덜 가리는 쪽을 고르고,
      // 비슷하면 남쪽(앞쪽 건물이 없는 쪽)으로. 플레이어 어깨 쪽으로 살짝 치우침
      const mx0 = (w.pos.x + a.x) / 2;
      const mz0 = (w.pos.z + a.z) / 2;
      const distC = 6.4 * k;
      const score = (sx0: number, sz0: number) => {
        const sl = Math.hypot(sx0, sz0) || 1;
        const sx = sx0 / sl;
        const sz = sz0 / sl;
        const camX = mx0 + sx * distC;
        const camZ = mz0 + sz * distC;
        let occ = 0;
        // 벽 밖이나 건물 안에 카메라가 들어가면 크게 감점
        const lay = SCENES[w.scene];
        if (camX < lay.bounds.minX - 1 || camX > lay.bounds.maxX + 1 || camZ < lay.bounds.minZ - 1 || camZ > lay.bounds.maxZ + 1) occ += 6;
        for (const b of lay.boxes) if (camX > b.minX && camX < b.maxX && camZ > b.minZ && camZ < b.maxZ) occ += 4;
        for (const n of placements) {
          if (n.scene !== w.scene || Math.hypot(n.x - a.x, n.z - a.z) < 1.3) continue;
          // 카메라에서 두 사람 쪽으로 가는 길목에 서 있으면 가림
          const vx = mx0 - camX;
          const vz = mz0 - camZ;
          const t = clamp(((n.x - camX) * vx + (n.z - camZ) * vz) / (vx * vx + vz * vz), 0, 0.92);
          const lat = Math.hypot(n.x - (camX + vx * t), n.z - (camZ + vz * t));
          // 가리면 1점, 화면 앞쪽에 크게 걸리면 0.5점
          if (lat < 1.1) occ += 1;
          else if (lat < 1.9) occ += 0.5;
        }
        // 운동장 나무가 두 사람을 가리면 감점(나무 줄 옆 배드민턴 코트처럼)
        if (w.scene === 'field') {
          for (const tr of FIELD_TREES) {
            const vx = mx0 - camX;
            const vz = mz0 - camZ;
            const t = clamp(((tr.x - camX) * vx + (tr.z - camZ) * vz) / (vx * vx + vz * vz), 0, 0.9);
            const lat = Math.hypot(tr.x - (camX + vx * t), tr.z - (camZ + vz * t));
            if (lat < 1.25 * tr.s + 0.35) occ += 1.5;
          }
        }
        return { sx, sz, occ };
      };
      const side = (sgn: number) => score(-uz * sgn + ux * 0.35, ux * sgn + uz * 0.35 + 0.45);
      const s1 = side(1);
      const s2 = side(-1);
      let pick = s1.occ !== s2.occ ? (s1.occ < s2.occ ? s1 : s2) : s1.sz >= s2.sz ? s1 : s2;
      // 양옆이 모두 가리면 북쪽(운동장 쪽)·대각선에서도 찾아봄. 한 사람이 다른 사람을 가리는 방향일수록 감점
      if (pick.occ > 0) {
        for (const [dx, dz] of [
          [0, -1],
          [0.75, -0.66],
          [-0.75, -0.66]
        ]) {
          const c = score(dx, dz);
          const along = Math.abs(ux * c.sx + uz * c.sz);
          if (c.occ + 0.5 + along * 2 < pick.occ) pick = c;
        }
      }
      const cx = pick.sx;
      const cz = pick.sz;
      const my = (w.pos.y + a.y) / 2;
      // 그래도 앞에 친구가 서 있으면 더 높이 올라가 머리 너머로 내려다봄
      const elev = pick.occ > 0 ? 5.8 : 3.5;
      tmp.pos.set(mx0 + cx * distC * (pick.occ > 0 ? 0.85 : 1), my + elev * k, mz0 + cz * distC * (pick.occ > 0 ? 0.85 : 1));
      // 아래 말풍선에 발이 가리지 않게 시선을 조금 낮춰 두 사람을 화면 위쪽에 둠
      tmp.look.set(mx0, my + 0.3, mz0);
    } else if (w.mode === 'breathing' && w.talkWith) {
      const cx = (w.pos.x + w.talkWith.x) / 2;
      const cz = (w.pos.z + w.talkWith.z) / 2;
      tmp.pos.set(cx, 2.9, cz + 6.4 * k);
      tmp.look.set(cx, 0.55, cz);
    } else {
      let fx = w.pos.x;
      let fz = w.pos.z;
      if (w.pan && performance.now() < w.pan.until) {
        fx = w.pan.x;
        fz = w.pan.z;
      } else w.pan = null;
      const b = w.scene === 'field' ? { x0: -11, x1: 12, z0: -6.5, z1: 7.5 } : { x0: -6.5, x1: 6.5, z0: -3.5, z1: 4 };
      fx = clamp(fx, b.x0, b.x1);
      fz = clamp(fz, b.z0, b.z1);
      const h = w.scene === 'field' ? 13 : 11.5;
      const dz = w.scene === 'field' ? 12.5 : 12;
      tmp.pos.set(fx, h * k + w.pos.y * 0.5, fz + dz * k);
      tmp.look.set(fx, 0.4, fz - 0.6);
    }
    if (w.snapCam) {
      camPos.current.copy(tmp.pos);
      camLook.current.copy(tmp.look);
      w.snapCam = false;
    } else {
      const s = 1 - Math.exp(-dt * (w.mode === 'explore' ? 4.5 : 3.2));
      camPos.current.lerp(tmp.pos, s);
      camLook.current.lerp(tmp.look, s);
    }
    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);
  });
  return null;
};
