import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MessageCircle, MoveHorizontal, Target } from 'lucide-react';
import { TT, type NpcPlacement } from './data';
import { JUGGLE_BLADE, JUGGLE_PERIOD } from './Character';
import { M, useCanvasTexture } from './props';
import type { BWorldLink } from './badminton';
import { RallyHud, type MissReason, type RallyEvent, type RallyHudConfig, type RallyPhase, type RallyUI } from './rally';

/*
 * 쉬는 시간 이벤트: 탁마관 탁구대에서 유찬이와 5점 먼저 내기 한 판(선택 활동, 수업 점수와 상관없음)
 * - 내 등 뒤에서 탁구대를 내려다보는 화면. 유찬이는 맞은편
 * - 왼쪽 아래 스틱(또는 ← →)으로 좌우로 움직여 공 앞에 서고, 공이 오면 [치기!](또는 스페이스)
 * - 공이 탁구대에 한 번 튄 다음 치기. 딱 맞는 순간에 치면 '나이스 타이밍!'(빠른 공)
 * - 한 점이 끝날 때마다 유찬이 마음(아쉬움·기쁨)을 읽고 건넬 한마디를 고름(공감 연습)
 * - 한 점이 끝나면 한마디를 고를 때까지 다음 서브를 기다림(화면 쪽에서 deadUntil을 앞당김, 안 고르면 9초 뒤)
 *
 * 좌표: a는 탁구대 긴 쪽(내 쪽 a<0, 유찬이 쪽 a>0, 네트 a=0) = 월드 x - TT.x
 *       b는 화면 오른쪽(= 월드 z - TT.z), y는 높이
 */

const HL = TT.L / 2;
const HW = TT.W / 2;
const R = 0.05; // 공 반지름(잘 보이도록 실제보다 조금 크게)
const TOP = TT.H + R; // 공이 탁구대에 닿을 때 공 가운데 높이
const GRAV = 6.2; // 실제보다 둥실(중학생이 태블릿으로 따라갈 수 있게)
const E_TABLE = 0.84;
const E_FLOOR = 0.55;
const SLIP = 0.97; // 튈 때 앞으로 가는 힘이 조금 줄어듦

export const ME_A = -HL - 0.62; // 내가 서는 줄
const FR_A = HL + 0.62;
const SWEET_A = -HL - 0.3; // 라켓에 공이 맞기 좋은 줄
const FR_HIT_A = HL + 0.26;
const B_LIM = 1.2;
const ME_SPEED = 3.7;
const FR_SPEED = 3.3;
const REACH = 0.95;
const HIT_WINDOW = 0.3;
const ZONE_FAR = ME_A - 0.12;
const ZONE_NEAR = -HL + 0.12;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// 지금 날아가는 한 구간(포물선). 탁구대·바닥에 튈 때마다 새 구간
interface Seg {
  a0: number;
  y0: number;
  b0: number;
  va: number;
  vy: number;
  vb: number;
  t0: number;
}

export interface PGame {
  phase: RallyPhase;
  me: { b: number; v: number; swingAt: number; side: number };
  fr: { b: number; v: number; swingAt: number; side: number };
  ball: { a: number; y: number; b: number; va: number; vy: number; vb: number };
  seg: Seg | null;
  by: 'me' | 'friend' | null; // 마지막으로 친 사람
  bounceSide: number; // 마지막으로 튄 쪽 탁구대(-1 내 쪽, 1 유찬이 쪽, 0 아직)
  frDone: boolean; // 이번 공에 유찬이가 칠지 이미 정함
  passed: { gap: number; swung: boolean } | null; // 내 라켓 줄을 지나간 순간
  serveRand: { a2: number; db: number } | null;
  score: { me: number; fr: number };
  hold: boolean; // 한마디 고르는 중(다음 서브 기다림)
  over: boolean; // 한 판 끝
  swingReq: boolean;
  window: number;
  rally: number;
  best: number;
  deadUntil: number;
  ready: boolean;
  nice: boolean;
  bounceMark: { a: number; b: number } | null;
  predB: number | null;
  fx: { t: number; a: number; y: number; b: number; nice: boolean };
  snap: boolean;
  now: number;
}

export type PEvent = RallyEvent;

export const newPingPong = (best: number): PGame => ({
  phase: 'intro',
  me: { b: 0, v: 0, swingAt: -10, side: 1 },
  fr: { b: 0, v: 0, swingAt: -10, side: 1 },
  ball: { a: -1.2, y: 1.15, b: 0.3, va: 0, vy: 0, vb: 0 },
  seg: null,
  by: null,
  bounceSide: 0,
  frDone: false,
  passed: null,
  serveRand: null,
  score: { me: 0, fr: 0 },
  hold: false,
  over: false,
  swingReq: false,
  window: -1,
  rally: 0,
  best,
  deadUntil: 0,
  ready: false,
  nice: false,
  bounceMark: null,
  predB: null,
  fx: { t: -10, a: 0, y: 0, b: 0, nice: false },
  snap: true,
  now: 0
});

// (a0, y0, b0)에서 쳐서 T초 뒤 (a1, b1)의 탁구대에 떨어지도록. 네트를 넉넉히 넘을 때까지 T를 늘림
const plan = (a0: number, y0: number, b0: number, a1: number, b1: number, T0: number, t0: number): Seg => {
  let T = T0;
  let va = 0;
  let vy = 0;
  for (let i = 0; i < 20; i++) {
    va = (a1 - a0) / T;
    vy = (TOP - y0 + (GRAV * T * T) / 2) / T;
    const tn = -a0 / va;
    const yn = y0 + vy * tn - (GRAV * tn * tn) / 2;
    if (!(tn > 0 && tn < T) || yn > TT.H + TT.netH + R + 0.07) break;
    T += 0.04;
  }
  return { a0, y0, b0, va, vy, vb: (b1 - b0) / T, t0 };
};

// 친 공이 (상대 라켓 줄 aP에) 도착할 가로 위치가 bP가 되도록, 탁구대에 튈 가로 위치를 정함
const bounceB = (a0: number, b0: number, a1: number, aP: number, bP: number) => {
  const b1 = b0 + ((bP - b0) * (a1 - a0)) / (aP - a0);
  return clamp(b1, -HW + 0.1, HW - 0.1);
};

export const MATCH_TO = 5;

// 서브: 내 쪽에 한 번 튀고 → 네트를 넘어 유찬이 쪽에 튐. 뒤에서부터 거꾸로 계산해 공을 들 자리를 정함
const planServe = (meB: number, a2: number, db: number, t0: number) => {
  const a1 = -0.62;
  // 왼손으로 공을 띄우는 쪽(카메라에서 잘 보이게 몸 왼쪽 앞)
  const b1 = clamp(meB * 0.55 - 0.22, -HW + 0.15, HW - 0.15);
  const b2 = clamp(b1 * 0.3 + db, -HW + 0.15, HW - 0.15);
  const T2 = 0.64;
  const v2a = (a2 - a1) / T2;
  const v2b = (b2 - b1) / T2;
  const v2y = (GRAV * T2) / 2;
  const via = v2a / SLIP;
  const vib = v2b / SLIP;
  const viy = -v2y / E_TABLE;
  const T1 = 0.27;
  const vy0 = viy + GRAV * T1;
  const seg: Seg = {
    a0: a1 - via * T1,
    y0: TOP - vy0 * T1 + (GRAV * T1 * T1) / 2,
    b0: b1 - vib * T1,
    va: via,
    vy: vy0,
    vb: vib,
    t0
  };
  return { seg, T1 };
};

/* ---------- 탁구대(탁마관에 두 대) ---------- */

export const PingPongTable: React.FC<{ x: number; z: number }> = ({ x, z }) => {
  const net = useCanvasTexture(512, 96, (ctx) => {
    ctx.clearRect(0, 0, 512, 96);
    ctx.strokeStyle = 'rgba(30,41,59,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 14);
      ctx.lineTo(i, 96);
      ctx.stroke();
    }
    for (let j = 14; j <= 96; j += 10) {
      ctx.beginPath();
      ctx.moveTo(0, j);
      ctx.lineTo(512, j);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 512, 14);
  });
  const top = M('#2648B5', { roughness: 0.42 });
  const white = M('#FFFFFF', { roughness: 0.5 });
  const frame = M('#1E293B', { roughness: 0.6 });
  const lineY = TT.H + 0.003;
  return (
    <group position={[x, 0, z]}>
      {/* 판 */}
      <mesh material={top} position={[0, TT.H - 0.025, 0]} castShadow receiveShadow>
        <boxGeometry args={[TT.L, 0.05, TT.W]} />
      </mesh>
      {/* 흰 테두리·가운데 선 */}
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} material={white} position={[0, lineY, s * (HW - 0.012)]}>
          <boxGeometry args={[TT.L, 0.004, 0.024]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`e${s}`} material={white} position={[s * (HL - 0.012), lineY, 0]}>
          <boxGeometry args={[0.024, 0.004, TT.W]} />
        </mesh>
      ))}
      <mesh material={white} position={[0, lineY, 0]}>
        <boxGeometry args={[TT.L, 0.004, 0.012]} />
      </mesh>
      {/* 네트 */}
      <mesh position={[0, TT.H + TT.netH / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[TT.W + 0.24, TT.netH]} />
        <meshStandardMaterial map={net} transparent alphaTest={0.25} side={THREE.DoubleSide} roughness={0.9} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={`p${s}`} position={[0, 0, s * (HW + 0.13)]}>
          <mesh material={frame} position={[0, TT.H + TT.netH / 2 - 0.02, 0]}>
            <cylinderGeometry args={[0.016, 0.016, TT.netH + 0.06, 8]} />
          </mesh>
          <mesh material={frame} position={[0, TT.H - 0.03, -s * 0.05]}>
            <boxGeometry args={[0.05, 0.05, 0.12]} />
          </mesh>
        </group>
      ))}
      {/* 다리·받침 */}
      {[-1, 1].map((sa) =>
        [-1, 1].map((sb) => (
          <mesh key={`g${sa}${sb}`} material={frame} position={[sa * (HL - 0.35), (TT.H - 0.05) / 2, sb * (HW - 0.18)]} castShadow>
            <boxGeometry args={[0.06, TT.H - 0.05, 0.06]} />
          </mesh>
        ))
      )}
      {[-1, 1].map((sa) => (
        <mesh key={`f${sa}`} material={frame} position={[sa * (HL - 0.35), 0.18, 0]}>
          <boxGeometry args={[0.05, 0.05, TT.W - 0.36]} />
        </mesh>
      ))}
      <mesh material={frame} position={[0, TT.H - 0.08, 0]}>
        <boxGeometry args={[TT.L - 0.5, 0.05, 0.08]} />
      </mesh>
    </group>
  );
};

/* ---------- 공 + 놀이 진행(매 프레임) ---------- */

const ballGeo = new THREE.SphereGeometry(R, 16, 12);
const trailGeo = new THREE.SphereGeometry(R * 0.9, 8, 6);
const shadowGeo = new THREE.CircleGeometry(R * 1.5, 18);
const ringGeo = new THREE.RingGeometry(0.2, 0.29, 36);
const dotGeo = new THREE.CircleGeometry(0.07, 18);
const markGeo = new THREE.RingGeometry(0.07, 0.1, 28);
const burstGeo = new THREE.RingGeometry(0.16, 0.22, 28);
const TRAIL = 8;

interface RigProps {
  world: React.MutableRefObject<BWorldLink>;
  game: React.MutableRefObject<PGame>;
  active: boolean;
  idle: NpcPlacement | null; // 놀이 전: 유찬이가 라켓 위로 공을 튀기는 곳
  juggle: boolean;
  onEvent: (e: PEvent) => void;
}

const wx = (a: number) => TT.x + a;
const wz = (b: number) => TT.z + b;

export const PingPongRig: React.FC<RigProps> = ({ world, game, active, idle, juggle, onEvent }) => {
  const { camera, size } = useThree();
  const ball = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Group>(null);
  const mark = useRef<THREE.Mesh>(null);
  const burst = useRef<THREE.Mesh>(null);
  const trail = useRef<(THREE.Mesh | null)[]>([]);
  const hist = useRef<THREE.Vector3[]>(Array.from({ length: TRAIL }, () => new THREE.Vector3()));
  const histN = useRef(0);
  const cam = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3() });
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), v: new THREE.Vector3() }), []);
  const mats = useMemo(
    () => ({
      ball: M('#FF8A1F', { roughness: 0.35, emissive: '#FF8A1F', emissiveIntensity: 0.25 }),
      trail: Array.from({ length: TRAIL }, (_, i) => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55 * (1 - i / TRAIL), depthWrite: false })),
      shadow: new THREE.MeshBasicMaterial({ color: '#0F172A', transparent: true, opacity: 0.3, depthWrite: false }),
      ring: new THREE.MeshBasicMaterial({ color: '#FBBF24', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
      dot: new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.8, depthWrite: false }),
      mark: new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }),
      burst: new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    }),
    []
  );

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = st.clock.elapsedTime;
    const w = world.current;
    const g = game.current;
    const bm = ball.current;
    if (!bm) return;
    g.now = t;

    if (!active) {
      // 놀이 전: 유찬이가 라켓 위로 공을 톡톡 튀김
      bm.visible = juggle && !!idle;
      if (shadow.current) shadow.current.visible = false;
      if (ring.current) ring.current.visible = false;
      if (mark.current) mark.current.visible = false;
      trail.current.forEach((m) => m && (m.visible = false));
      if (burst.current) burst.current.visible = false;
      if (!idle || !juggle) return;
      const r = w.npcRot[idle.id] ?? idle.facing;
      const c = Math.cos(r);
      const s = Math.sin(r);
      const lx = JUGGLE_BLADE.x;
      const lz = JUGGLE_BLADE.z;
      const ph = (t / JUGGLE_PERIOD) % 1;
      const y = JUGGLE_BLADE.y + 0.03 + R + Math.sin(ph * Math.PI) * 0.42;
      bm.position.set(idle.x + lx * c + lz * s, y, idle.z - lx * s + lz * c);
      return;
    }

    const emit = (e: PEvent) => onEvent(e);
    const at = (sg: Seg, tt: number) => {
      const tau = tt - sg.t0;
      return {
        a: sg.a0 + sg.va * tau,
        y: sg.y0 + sg.vy * tau - (GRAV * tau * tau) / 2,
        b: sg.b0 + sg.vb * tau,
        va: sg.va,
        vy: sg.vy - GRAV * tau,
        vb: sg.vb
      };
    };

    /* ---- 1) 입력: 좌우 이동 ---- */
    let ix = 0;
    if (w.joy.active) ix = w.joy.x;
    else {
      if (w.keys.has('l')) ix -= 1;
      if (w.keys.has('r')) ix += 1;
    }
    if (Math.abs(ix) < 0.15) ix = 0;
    if (g.phase !== 'intro') {
      g.me.v = THREE.MathUtils.lerp(g.me.v, ix * ME_SPEED, 1 - Math.exp(-dt * 14));
      const nb = clamp(g.me.b + g.me.v * dt, -B_LIM, B_LIM);
      if (Math.abs(nb) === B_LIM) g.me.v *= 0.5;
      g.me.b = nb;
    } else g.me.v = 0;

    /* ---- 2) 치기 ---- */
    if (g.swingReq) {
      g.swingReq = false;
      if (g.phase !== 'intro' && t - g.me.swingAt > 0.28) {
        g.me.swingAt = t;
        g.window = t + HIT_WINDOW;
        const tb = g.phase === 'play' && g.predB != null ? g.predB : g.ball.b;
        g.me.side = tb >= g.me.b - 0.08 ? 1 : -1;
      }
    }

    const launch = (by: 'me' | 'friend', seg: Seg, nice: boolean) => {
      g.seg = seg;
      g.by = by;
      g.bounceSide = 0;
      g.frDone = false;
      g.passed = null;
      g.nice = nice;
      g.fx = { t: seg.t0, a: seg.a0, y: seg.y0, b: seg.b0, nice };
    };

    const goDead = (by: 'me' | 'friend', reason: MissReason) => {
      g.phase = 'dead';
      if (by === 'me') g.score.fr += 1;
      else g.score.me += 1;
      g.over = g.score.me >= MATCH_TO || g.score.fr >= MATCH_TO;
      g.hold = !g.over;
      g.deadUntil = t + 9; // 한마디를 안 고르고 두어도 9초 뒤엔 다음 서브
      g.best = Math.max(g.best, g.rally);
      g.bounceMark = null;
      emit({ type: 'miss', by, rally: g.rally, smash: g.nice, reason, score: { ...g.score } });
      emit({ type: 'phase', phase: 'dead' });
    };

    const bl = g.ball;
    if (g.phase === 'serve') {
      // 서브: 공을 손 앞에 띄워 들고 있다가 [치기!]. 내가 옆으로 움직이면 공을 든 자리도 따라감
      if (!g.serveRand) g.serveRand = { a2: rand(0.6, 0.95), db: rand(-0.3, 0.3) };
      const s0 = planServe(g.me.b, g.serveRand.a2, g.serveRand.db, t).seg;
      bl.a = s0.a0;
      bl.y = s0.y0 + Math.sin(t * 3) * 0.035;
      bl.b = s0.b0;
      bl.va = bl.vy = bl.vb = 0;
      if (g.window > t) {
        g.window = -1;
        launch('me', s0, false);
        g.serveRand = null;
        g.rally = 0;
        g.phase = 'play';
        emit({ type: 'phase', phase: 'play' });
      }
    } else if ((g.phase === 'play' || g.phase === 'dead') && g.seg) {
      /*
       * 지난 프레임부터 지금(t)까지 일어난 일을 시간 순서대로 처리(태블릿이 느려 프레임이 띄엄띄엄이어도 공이 탁구대를 뚫지 않게)
       * - 탁구대에 튀기 / 바닥에 떨어지기 / 유찬이 라켓 줄에 닿기(유찬이가 받아 칠지 정함)
       */
      for (let k = 0; k < 8; k++) {
        const sg: Seg = g.seg!;
        let tE = Infinity;
        let kind: 'table' | 'floor' | 'friend' | null = null;
        const down = (lvl: number) => {
          const disc = sg.vy * sg.vy + 2 * GRAV * (sg.y0 - lvl);
          return disc >= 0 ? (sg.vy + Math.sqrt(disc)) / GRAV : -1;
        };
        if (sg.y0 >= TOP - 1e-3) {
          const tau = down(TOP);
          if (tau > 1e-4) {
            const q = at(sg, sg.t0 + tau);
            if (Math.abs(q.a) <= HL && Math.abs(q.b) <= HW) {
              tE = sg.t0 + tau;
              kind = 'table';
            }
          }
        }
        if (!kind) {
          const tau = down(R);
          if (tau > 1e-4) {
            tE = sg.t0 + tau;
            kind = 'floor';
          }
        }
        if (g.phase === 'play' && g.by === 'me' && g.bounceSide === 1 && !g.frDone && sg.va > 0) {
          const tau = (FR_HIT_A - sg.a0) / sg.va;
          if (tau >= 0 && sg.t0 + tau < tE) {
            tE = sg.t0 + tau;
            kind = 'friend';
          }
        }
        if (!kind || tE > t) break;
        const q = at(sg, tE);
        if (kind === 'friend') {
          // 유찬이가 받아 넘김: 랠리가 길어질수록 조금씩 빠르게, 조금씩 멀리
          g.frDone = true;
          const reach = Math.abs(q.b - (g.fr.b - 0.12)) < 1.0 && q.y > TT.H - 0.05 && q.y < TT.H + 1.45;
          // 유찬이도 가끔 놓침(빠른 공일수록, 랠리가 길어질수록 조금 더)
          const slip = Math.random() < (g.nice ? 0.42 : g.rally <= 1 ? 0.1 : Math.min(0.32, 0.16 + g.rally * 0.015));
          g.fr.swingAt = tE - 0.1;
          g.fr.side = q.b <= g.fr.b ? 1 : -1;
          if (reach && !slip) {
            const kk = Math.min(g.rally, 26);
            const off = 0.22 + kk * 0.042;
            let bP = g.me.b + (Math.random() < 0.5 ? -1 : 1) * off;
            if (bP > 0.95) bP = g.me.b - off;
            if (bP < -0.95) bP = g.me.b + off;
            bP = clamp(bP, -0.95, 0.95);
            const a1 = -rand(0.5, 0.95);
            const b1 = bounceB(q.a, q.b, a1, SWEET_A, bP);
            const T = clamp(1.0 - kk * 0.016, 0.6, 1.0) + (g.nice ? 0.08 : 0);
            launch('friend', plan(q.a, q.y, q.b, a1, b1, T, tE), false);
            g.bounceMark = { a: a1, b: b1 };
            g.rally += 1;
            emit({ type: 'hit', by: 'friend', rally: g.rally, smash: false });
          }
          continue;
        }
        const table = kind === 'table';
        const e = table ? E_TABLE : E_FLOOR;
        const ns: Seg = { a0: q.a, y0: table ? TOP : R, b0: q.b, va: q.va * (table ? SLIP : 0.6), vy: -q.vy * e, vb: q.vb * (table ? SLIP : 0.6), t0: tE };
        if (!table && ns.vy < 0.4) {
          // 바닥에서 거의 멈춤: 데굴데굴 굴러가다 섬
          ns.vy = 0;
          ns.va *= 0.5;
          ns.vb *= 0.5;
        }
        g.seg = ns;
        if (table) {
          g.bounceSide = q.a < 0 ? -1 : 1;
          if (g.by === 'friend' && g.bounceSide === -1) g.bounceMark = null;
        } else if (g.phase === 'play') {
          // 바닥에 떨어짐: 받아야 할 사람이 놓친 것
          if (g.by === 'friend') {
            const ps = g.passed;
            goDead('me', !ps ? 'far' : ps.gap > REACH ? 'far' : ps.swung ? 'timing' : 'noswing');
          } else goDead('friend', 'slip');
        }
        if (!table && ns.vy === 0) break;
      }
      const p = at(g.seg!, t);
      if (p.y < R) p.y = R;
      bl.a = p.a;
      bl.y = p.y;
      bl.b = p.b;
      bl.va = p.va;
      bl.vy = p.vy;
      bl.vb = p.vb;

      if (g.phase === 'play') {
        // 내가 받아 침: 내 쪽 탁구대에 한 번 튄 공이 라켓 줄 근처에 왔을 때
        const inZone = bl.a < ZONE_NEAR && bl.a > ZONE_FAR && bl.y > TT.H - 0.05 && bl.y < TT.H + 1.35;
        const gap = Math.abs(bl.b - g.me.b);
        if (g.by === 'friend' && g.bounceSide === -1 && g.window > t && inZone && gap < REACH) {
          g.window = -1;
          const nice = Math.abs(bl.a - SWEET_A) < 0.16;
          const a1 = rand(0.55, 1.0);
          const aim = clamp(g.fr.b * 0.35 + (bl.b - g.me.b) * 0.7 + rand(-0.25, 0.25), -0.85, 0.85);
          const b1 = bounceB(bl.a, bl.b, a1, FR_HIT_A, aim);
          launch('me', plan(bl.a, bl.y, bl.b, a1, b1, nice ? rand(0.5, 0.56) : rand(0.72, 0.8), t), nice);
          g.rally += 1;
          emit({ type: 'hit', by: 'me', rally: g.rally, smash: nice });
        } else if (g.by === 'friend' && g.bounceSide === -1 && !g.passed && bl.a < SWEET_A) {
          g.passed = { gap, swung: t - g.me.swingAt < 0.55 };
        }
      }
    }
    // 한마디를 고르면 화면 쪽에서 deadUntil을 앞당김(안 고르면 9초 뒤)
    if (g.phase === 'dead' && !g.over && t > g.deadUntil) {
      g.hold = false;
      g.phase = 'serve';
      g.rally = 0;
      g.seg = null;
      g.by = null;
      g.serveRand = null;
      g.nice = false;
      g.predB = null;
      emit({ type: 'phase', phase: 'serve' });
    }

    /* ---- 3) 공이 내 라켓 줄에 올 가로 위치(노란 동그라미), 유찬이 움직임 ---- */
    g.predB = null;
    if (g.phase === 'play' && g.by === 'friend' && bl.va < 0 && bl.a > SWEET_A) g.predB = bl.b + (bl.vb * (SWEET_A - bl.a)) / bl.va;
    let goal = 0;
    if (g.phase === 'play' && g.by === 'me' && bl.va > 0 && bl.a < FR_HIT_A) goal = bl.b + (bl.vb * (FR_HIT_A - bl.a)) / bl.va + 0.12;
    else if (g.phase === 'play' && g.by === 'friend') goal = g.fr.b * 0.6;
    goal = clamp(goal, -1.05, 1.05);
    const want = clamp((goal - g.fr.b) * 5, -FR_SPEED, FR_SPEED);
    g.fr.v = THREE.MathUtils.lerp(g.fr.v, want, 1 - Math.exp(-dt * 10));
    g.fr.b = clamp(g.fr.b + g.fr.v * dt, -1.1, 1.1);

    /* ---- 4) [치기!] 반짝임 ---- */
    const ready =
      g.phase === 'serve' ||
      (g.phase === 'play' && g.by === 'friend' && g.bounceSide === -1 && bl.a < ZONE_NEAR + 0.1 && bl.a > ZONE_FAR && Math.abs(bl.b - g.me.b) < REACH);
    if (ready !== g.ready) {
      g.ready = ready;
      emit({ type: 'ready', ready });
    }

    /* ---- 5) 캐릭터 자리 ---- */
    w.pos.set(wx(ME_A), 0, wz(g.me.b));
    w.vel.set(0, g.me.v);
    w.rot = Math.PI / 2;
    w.meSwing = g.me.swingAt;
    w.meSwingSide = g.me.side;
    const cheer = performance.now() < (w.cheerUntil.yuchan ?? 0);
    w.actors.yuchan = { x: wx(FR_A), z: wz(g.fr.b), rot: -Math.PI / 2, speed: Math.abs(g.fr.v), swingAt: g.fr.swingAt, cheer, swingSide: g.fr.side };

    /* ---- 6) 공·꼬리·그림자·표시 ---- */
    bm.visible = true;
    bm.position.set(wx(bl.a), bl.y, wz(bl.b));
    const flying = g.phase === 'play' && !!g.seg;
    if (flying) {
      const n = histN.current++ % TRAIL;
      hist.current[n].copy(bm.position);
    } else histN.current = 0;
    trail.current.forEach((m, i) => {
      if (!m) return;
      const idx = histN.current - (i + 1);
      if (!flying || idx < 0) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.copy(hist.current[idx % TRAIL]);
      m.scale.setScalar(1 - i / TRAIL);
      mats.trail[i].color.set(g.nice ? '#FBBF24' : '#FFFFFF');
    });
    if (shadow.current) {
      const over = Math.abs(bl.a) <= HL && Math.abs(bl.b) <= HW;
      const gy = over ? TT.H + 0.004 : 0.012;
      shadow.current.visible = true;
      shadow.current.position.set(wx(bl.a), gy, wz(bl.b));
      shadow.current.scale.setScalar(clamp(1.25 - (bl.y - gy) * 0.35, 0.5, 1.25));
      mats.shadow.opacity = clamp(0.36 - (bl.y - gy) * 0.18, 0.1, 0.36);
    }
    if (ring.current) {
      const show = g.predB != null;
      ring.current.visible = show;
      if (show) {
        ring.current.position.set(wx(SWEET_A - 0.05), 0.02, wz(clamp(g.predB!, -B_LIM - 0.2, B_LIM + 0.2)));
        ring.current.scale.setScalar(1 + Math.sin(t * 9) * 0.08);
      }
    }
    if (mark.current) {
      const show = flying && !!g.bounceMark;
      mark.current.visible = show;
      if (show) mark.current.position.set(wx(g.bounceMark!.a), TT.H + 0.006, wz(g.bounceMark!.b));
    }
    if (burst.current) {
      const k = (t - g.fx.t) / 0.3;
      if (k >= 0 && k < 1) {
        burst.current.visible = true;
        burst.current.position.set(wx(g.fx.a), g.fx.y, wz(g.fx.b));
        burst.current.quaternion.copy(camera.quaternion);
        burst.current.scale.setScalar(1 + k * (g.fx.nice ? 3.6 : 2.4));
        mats.burst.opacity = 1 - k;
        mats.burst.color.set(g.fx.nice ? '#FBBF24' : '#FFFFFF');
      } else burst.current.visible = false;
    }

    /* ---- 7) 카메라: 내 등 뒤에서 탁구대 너머 유찬이까지 ---- */
    const pc = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const tanH = Math.tan(THREE.MathUtils.degToRad((pc.fov ?? 38) / 2));
    // 내 캐릭터가 탁구대를 가리지 않게: 왼쪽 뒤 높은 곳에서 비스듬히(나는 화면 오른쪽 아래, 라켓 든 오른손이 보임)
    const back = Math.max(3.5, 1.7 / (tanH * aspect));
    tmp.pos.set(wx(ME_A - back), 4.0 + (back - 3.5) * 0.35, wz(g.me.b * 0.65 - 1.55 - (back - 3.5) * 0.25));
    tmp.look.set(wx(0.7), 1.1, wz(g.me.b * 0.3));
    if (g.snap) {
      g.snap = false;
      cam.current.pos.copy(tmp.pos);
      cam.current.look.copy(tmp.look);
    } else {
      const k = 1 - Math.exp(-dt * 4);
      cam.current.pos.lerp(tmp.pos, k);
      cam.current.look.lerp(tmp.look, k);
    }
    camera.position.copy(cam.current.pos);
    camera.lookAt(cam.current.look);
  });

  return (
    <>
      <mesh ref={ball} geometry={ballGeo} material={mats.ball} visible={false} castShadow />
      {Array.from({ length: TRAIL }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            trail.current[i] = el;
          }}
          geometry={trailGeo}
          material={mats.trail[i]}
          visible={false}
          renderOrder={6}
        />
      ))}
      <mesh ref={shadow} geometry={shadowGeo} material={mats.shadow} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={3} />
      <group ref={ring} visible={false}>
        <mesh geometry={ringGeo} material={mats.ring} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4} />
        <mesh geometry={dotGeo} material={mats.dot} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} renderOrder={5} />
      </group>
      <mesh ref={mark} geometry={markGeo} material={mats.mark} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4} />
      <mesh ref={burst} geometry={burstGeo} material={mats.burst} visible={false} renderOrder={7} />
    </>
  );
};

/* ---------- 화면 UI ---------- */

export const PaddleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <circle cx="13" cy="13" r="9" fill="currentColor" />
    <path d="M18.5 19.5 L26 27" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
    <circle cx="25.5" cy="7" r="3.2" fill="currentColor" opacity="0.55" />
  </svg>
);

const HUD: RallyHudConfig = {
  badge: '쉬는 시간 이벤트',
  title: '유찬이와 탁구 한 판',
  icon: <PaddleIcon className="w-full h-full" />,
  swingIcon: <PaddleIcon className="w-9 h-9" />,
  steps: [
    { icon: <MoveHorizontal className="w-5 h-5" />, tone: 'slate', text: '왼쪽 아래 스틱으로 좌우로 움직여요' },
    { icon: <Target className="w-5 h-5" />, tone: 'amber', text: '노란 동그라미가 공이 올 자리예요' },
    {
      icon: <PaddleIcon className="w-5 h-5" />,
      tone: 'emerald',
      text: (
        <>
          공이 탁구대에 튀고 오면 [치기!]를 톡!
          <span className="block text-xs font-bold text-slate-400">딱 맞추면 나이스 타이밍!</span>
        </>
      )
    }
  ],
  goal: (
    <>
      <b>5점</b> 먼저 내면 이겨요. 한 점이 끝날 때마다 <b>유찬이 마음</b>을 읽고 한마디 건네 봐요. 이기든 지든, 끝나고 서로 기분을 이야기해요!
    </>
  ),
  keys: '키보드: ← → 이동 · 스페이스 치기',
  serveHint: (
    <>
      <span className="text-emerald-600">치기!</span>를 누르면 서브
    </>
  ),
  playHint: (
    <>
      <span className="text-amber-600">노란 동그라미</span> 앞에 서서 치기!
    </>
  ),
  chipsHint: (
    <span className="flex items-center gap-1.5">
      <MessageCircle className="w-4 h-4 text-emerald-600" /> 한마디를 고르면 다음 서브!
    </span>
  )
};

export const PingPongHud: React.FC<{
  ui: RallyUI;
  onSwing: () => void;
  onStart: () => void;
  onExit: () => void;
  onChip: (i: number) => void;
}> = (props) => <RallyHud {...props} config={HUD} />;
