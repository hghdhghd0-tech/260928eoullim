import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AnimatePresence, motion } from 'motion/react';
import { MoveHorizontal, Target, X } from 'lucide-react';
import { COURT, type NpcPlacement } from './data';
import { M, useCanvasTexture } from './props';

/*
 * 쉬는 시간 이벤트: 민호와 배드민턴 랠리(선택 활동, 수업 점수와 상관없음)
 * - 코트 옆에서 본 화면. 화면 왼쪽이 나, 오른쪽이 민호
 * - 왼쪽 아래 스틱(또는 ← →)으로 좌우 이동, 셔틀콕이 가까이 오면 [치기!](또는 스페이스)
 * - 이기기가 아니라 '둘이 함께 오래 주고받기'가 목표. 민호는 늘 받기 좋게 보내 줌
 *
 * 좌표: u는 네트에서 화면 오른쪽으로 잰 거리(내 쪽 u<0, 민호 쪽 u>0), y는 높이.
 * 카메라가 운동장 쪽(-z)에서 잔디밭(+z)을 바라보므로 화면 오른쪽 = 월드 -x
 */

export const GRAV = 6.6; // 셔틀콕처럼 둥실 뜨도록 중력을 약하게
const ME_MIN = -COURT.half + 0.15;
const ME_MAX = -0.55;
const FR_MIN = 0.6;
const FR_MAX = COURT.half - 0.1;
const ME_SPEED = 5.6;
const FR_SPEED = 6.4;
const REACH = 1.1; // 라켓이 닿는 가로 거리
const REACH_Y = 3.1;
const HIT_WINDOW = 0.3; // [치기!]를 누른 뒤 이만큼은 '휘두르는 중'
export const MILESTONES = [10, 20, 30, 50];

export const toWorldX = (u: number) => COURT.netX - u;
// 네트 쪽을 보되 카메라 쪽으로 살짝 돌려서 얼굴이 보이게
export const ME_ROT = Math.atan2(-1, -0.55);
export const FR_ROT = Math.atan2(1, -0.55);

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Shot {
  u0: number;
  y0: number;
  vu: number;
  vy: number;
  t0: number;
  T: number;
  u1: number;
  by: 'me' | 'friend';
  smash: boolean;
}

export type BPhase = 'intro' | 'serve' | 'play' | 'dead';

export interface BGame {
  phase: BPhase;
  me: { u: number; v: number; swingAt: number };
  fr: { u: number; v: number; swingAt: number };
  shot: Shot | null;
  swingReq: boolean;
  window: number;
  rally: number;
  best: number;
  deadUntil: number;
  sh: { u: number; y: number; vu: number; vy: number };
  ready: boolean;
  fx: { t: number; u: number; y: number; smash: boolean };
  snap: boolean;
  lastShotSmash: boolean;
}

export type BEvent =
  | { type: 'hit'; by: 'me' | 'friend'; rally: number; smash: boolean }
  | { type: 'miss'; by: 'me' | 'friend'; rally: number; smash: boolean }
  | { type: 'phase'; phase: BPhase }
  | { type: 'ready'; ready: boolean };

export const newGame = (best: number): BGame => ({
  phase: 'intro',
  me: { u: -2.3, v: 0, swingAt: -10 },
  fr: { u: 2.4, v: 0, swingAt: -10 },
  shot: null,
  swingReq: false,
  window: -1,
  rally: 0,
  best,
  deadUntil: 0,
  sh: { u: -1.8, y: 1.35, vu: 0, vy: 0 },
  ready: false,
  fx: { t: -10, u: 0, y: 0, smash: false },
  snap: true,
  lastShotSmash: false
});

// (u0, y0)에서 쳐서 u1에 떨어지도록, 네트를 넉넉히 넘는 포물선
const plan = (u0: number, y0: number, u1: number, T0: number, clear: number) => {
  let T = T0;
  let vu = 0;
  let vy = 0;
  for (let i = 0; i < 16; i++) {
    vu = (u1 - u0) / T;
    vy = ((GRAV * T * T) / 2 - y0) / T;
    const tn = -u0 / vu;
    const yn = y0 + vy * tn - (GRAV * tn * tn) / 2;
    if (!(tn > 0 && tn < T) || yn > COURT.netH + clear) break;
    T += 0.08;
  }
  return { vu, vy, T };
};

/* ---------- 이 활동과 이어지는 월드 상태(PlaygroundWorld의 WorldState 일부) ---------- */

export interface BActor {
  x: number;
  z: number;
  rot: number;
  speed: number;
  swingAt: number;
  cheer: boolean;
}

export interface BWorldLink {
  pos: THREE.Vector3;
  vel: THREE.Vector2;
  rot: number;
  joy: { active: boolean; x: number; y: number };
  keys: Set<string>;
  meSwing: number;
  actors: Record<string, BActor | undefined>;
  npcRot: Record<string, number>;
  cheerUntil: Record<string, number>;
}

/* ---------- 코트(네트·기둥). 바닥 선은 운동장 바닥 그림에 그림 ---------- */

export const BadmintonCourt: React.FC = () => {
  const w = (COURT.halfW + 0.14) * 2;
  const h = 0.74;
  const net = useCanvasTexture(512, 160, (ctx) => {
    ctx.clearRect(0, 0, 512, 160);
    ctx.strokeStyle = 'rgba(30,41,59,0.85)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 18);
      ctx.lineTo(x, 160);
      ctx.stroke();
    }
    for (let y = 18; y <= 160; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 512, 18);
  });
  const pole = M('#E2E8F0', { metalness: 0.35, roughness: 0.35 });
  return (
    <group position={[COURT.netX, 0, COURT.cz]}>
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * (w / 2)]}>
          <mesh material={pole} position={[0, COURT.netH / 2 + 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.045, COURT.netH + 0.04, 10]} />
          </mesh>
          <mesh material={M('#334155')} position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.16, 0.18, 0.08, 14]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, COURT.netH - h / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={net} transparent alphaTest={0.25} side={THREE.DoubleSide} roughness={0.9} />
      </mesh>
    </group>
  );
};

/* ---------- 셔틀콕 + 놀이 진행(매 프레임) ---------- */

const corkGeo = new THREE.SphereGeometry(0.06, 12, 10);
const bandGeo = new THREE.TorusGeometry(0.058, 0.012, 6, 16);
const skirtGeo = new THREE.CylinderGeometry(0.05, 0.15, 0.2, 14, 1, true);
const trailGeo = new THREE.SphereGeometry(0.05, 8, 6);
const ringGeo = new THREE.RingGeometry(0.32, 0.45, 36);
const dotGeo = new THREE.CircleGeometry(0.1, 20);
const shadowGeo = new THREE.CircleGeometry(0.2, 20);
const burstGeo = new THREE.RingGeometry(0.22, 0.3, 28);
const UP = new THREE.Vector3(0, 1, 0);
const TRAIL = 9;

interface RigProps {
  world: React.MutableRefObject<BWorldLink>;
  game: React.MutableRefObject<BGame>;
  active: boolean;
  idle: NpcPlacement | null; // 놀이 전: 민호가 혼자 셔틀콕을 튀기는 곳
  juggle: boolean;
  onEvent: (e: BEvent) => void;
}

export const BadmintonRig: React.FC<RigProps> = ({ world, game, active, idle, juggle, onEvent }) => {
  const { camera, size } = useThree();
  const shuttle = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Group>(null);
  const burst = useRef<THREE.Mesh>(null);
  const trail = useRef<(THREE.Mesh | null)[]>([]);
  const hist = useRef<THREE.Vector3[]>(Array.from({ length: TRAIL }, () => new THREE.Vector3()));
  const histN = useRef(0);
  const cam = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3() });
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), pos: new THREE.Vector3(), look: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  const mats = useMemo(
    () => ({
      cork: M('#FFFFFF', { roughness: 0.5 }),
      band: M('#EF4444', { roughness: 0.5 }),
      skirt: new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.92, side: THREE.DoubleSide, roughness: 0.7 }),
      trail: Array.from({ length: TRAIL }, (_, i) => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.5 * (1 - i / TRAIL), depthWrite: false })),
      ring: new THREE.MeshBasicMaterial({ color: '#FBBF24', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
      dot: new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.8, depthWrite: false }),
      shadow: new THREE.MeshBasicMaterial({ color: '#0F172A', transparent: true, opacity: 0.25, depthWrite: false }),
      burst: new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    }),
    []
  );

  const emit = (e: BEvent) => onEvent(e);

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = st.clock.elapsedTime;
    const w = world.current;
    const g = game.current;
    const sg = shuttle.current;
    if (!sg) return;

    if (!active) {
      // 놀이 전: 민호가 라켓 위로 셔틀콕을 톡톡 튀김
      sg.visible = juggle && !!idle;
      if (shadow.current) shadow.current.visible = sg.visible;
      if (marker.current) marker.current.visible = false;
      trail.current.forEach((m) => m && (m.visible = false));
      if (burst.current) burst.current.visible = false;
      if (!idle || !juggle) return;
      const r = w.npcRot[idle.id] ?? idle.facing;
      const fx = Math.sin(r);
      const fz = Math.cos(r);
      // 앞으로 내민 라켓 머리 위(라켓을 든 왼팔 쪽)
      const bx = idle.x + fx * 1.0 - Math.cos(r) * 0.42;
      const bz = idle.z + fz * 1.0 + Math.sin(r) * 0.42;
      const ph = t * 2.5;
      const y = 0.95 + Math.abs(Math.sin(ph)) * 1.15;
      const vy = Math.cos(ph) * Math.sign(Math.sin(ph));
      sg.position.set(bx, y, bz);
      tmp.dir.set(0, vy >= 0 ? 1 : -1, 0);
      sg.quaternion.setFromUnitVectors(UP, tmp.dir);
      if (shadow.current) {
        shadow.current.position.set(bx, 0.03, bz);
        shadow.current.scale.setScalar(1 - (y - 1) * 0.15);
      }
      return;
    }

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
      const nu = clamp(g.me.u + g.me.v * dt, ME_MIN, ME_MAX);
      if (nu === ME_MIN || nu === ME_MAX) g.me.v *= 0.5;
      g.me.u = nu;
    } else g.me.v = 0;

    /* ---- 2) 치기 ---- */
    if (g.swingReq) {
      g.swingReq = false;
      if (g.phase !== 'intro' && t - g.me.swingAt > 0.3) {
        g.me.swingAt = t;
        g.window = t + HIT_WINDOW;
      }
    }

    const launch = (by: 'me' | 'friend', u0: number, y0: number, u1: number, T0: number, smash: boolean) => {
      const yy = Math.max(y0, 0.3);
      const p = plan(u0, yy, u1, T0, smash ? 0.14 : 0.5);
      g.shot = { u0, y0: yy, vu: p.vu, vy: p.vy, t0: t, T: p.T, u1, by, smash };
      g.fx = { t, u: u0, y: yy, smash };
      g.lastShotSmash = smash;
    };

    const s = g.sh;
    if (g.phase === 'serve') {
      // 서브: 셔틀콕을 손에 들고 있다가 [치기!]
      s.u = g.me.u + 0.5;
      s.y = 1.3 + Math.sin(t * 3) * 0.06;
      s.vu = 0;
      s.vy = -1;
      if (g.window > t) {
        g.window = -1;
        launch('me', s.u, 1.55, 1.5 + Math.random() * 1.8, 1.7, false);
        g.rally = 0;
        g.phase = 'play';
        emit({ type: 'phase', phase: 'play' });
      }
    } else if (g.phase === 'play' && g.shot) {
      const sh = g.shot;
      const tau = t - sh.t0;
      s.u = sh.u0 + sh.vu * tau;
      s.y = sh.y0 + sh.vy * tau - (GRAV * tau * tau) / 2;
      s.vu = sh.vu;
      s.vy = sh.vy - GRAV * tau;
      const myReach = Math.abs(s.u - (g.me.u + 0.3)) < REACH;
      if (sh.by === 'friend' && g.window > t && s.u < -0.05 && s.y > 0.12 && s.y < REACH_Y && myReach) {
        // 내가 받아 침: 높을 때 치면 스매시
        g.window = -1;
        const smash = s.y > 2.25;
        const u1 = smash ? 2.0 + Math.random() * 1.4 : 1.3 + Math.random() * 2.3;
        launch('me', s.u, s.y, u1, smash ? 0.9 : 1.45 + Math.random() * 0.2, smash);
        g.rally += 1;
        emit({ type: 'hit', by: 'me', rally: g.rally, smash });
      } else if (sh.by === 'me' && s.u > 0.3 && s.vy < 0 && s.y < 2.15 && Math.abs(s.u - (g.fr.u - 0.3)) < (sh.smash ? 1.15 : 1.0)) {
        // 민호가 받아 넘김: 랠리가 길어질수록 조금씩 멀리, 조금씩 빠르게
        g.fr.swingAt = t;
        const k = Math.min(g.rally, 24);
        const off = 0.45 + k * 0.075;
        let u1 = g.me.u + (Math.random() < 0.5 ? -1 : 1) * off;
        if (u1 > -0.85) u1 = g.me.u - off;
        if (u1 < ME_MIN) u1 = g.me.u + off;
        u1 = clamp(u1, ME_MIN + 0.1, -0.85);
        let T = clamp(1.85 - k * 0.03, 1.12, 1.85) + (sh.smash ? 0.2 : 0);
        if (g.rally >= 6 && Math.random() < 0.18) {
          u1 = -0.85 - Math.random() * 0.5; // 네트 앞에 살짝 떨어뜨리기
          T = Math.max(1.05, T - 0.25);
        }
        launch('friend', s.u, s.y, u1, T, false);
        g.rally += 1;
        emit({ type: 'hit', by: 'friend', rally: g.rally, smash: false });
      } else if (s.y <= 0) {
        s.y = 0;
        const by = sh.by === 'friend' ? 'me' : 'friend';
        g.shot = null;
        g.phase = 'dead';
        g.deadUntil = t + 1.7;
        g.best = Math.max(g.best, g.rally);
        emit({ type: 'miss', by, rally: g.rally, smash: sh.smash });
        emit({ type: 'phase', phase: 'dead' });
      }
    } else if (g.phase === 'dead' && t > g.deadUntil) {
      g.phase = 'serve';
      g.rally = 0;
      emit({ type: 'phase', phase: 'serve' });
    }

    /* ---- 3) 민호 움직임: 셔틀콕이 내려올 곳으로 ---- */
    let goal = 2.4;
    if (g.phase === 'play' && g.shot && g.shot.by === 'me') {
      const sh = g.shot;
      const yI = 1.75;
      const disc = sh.vy * sh.vy + 2 * GRAV * (sh.y0 - yI);
      const tau = disc > 0 ? (sh.vy + Math.sqrt(disc)) / GRAV : sh.T;
      goal = sh.u0 + sh.vu * tau + 0.3;
    }
    goal = clamp(goal, FR_MIN, FR_MAX);
    const want = clamp((goal - g.fr.u) * 4.5, -FR_SPEED, FR_SPEED);
    g.fr.v = THREE.MathUtils.lerp(g.fr.v, want, 1 - Math.exp(-dt * 10));
    g.fr.u = clamp(g.fr.u + g.fr.v * dt, FR_MIN, FR_MAX);

    /* ---- 4) [치기!] 버튼 반짝임 ---- */
    const ready =
      g.phase === 'serve' ||
      (g.phase === 'play' && !!g.shot && g.shot.by === 'friend' && s.u < -0.05 && s.y < REACH_Y && Math.abs(s.u - (g.me.u + 0.3)) < REACH);
    if (ready !== g.ready) {
      g.ready = ready;
      emit({ type: 'ready', ready });
    }

    /* ---- 5) 캐릭터 자리 ---- */
    w.pos.set(toWorldX(g.me.u), 0, COURT.cz);
    w.vel.set(-g.me.v, 0);
    w.rot = ME_ROT;
    w.meSwing = g.me.swingAt;
    const cheer = performance.now() < (w.cheerUntil.minho ?? 0);
    w.actors.minho = { x: toWorldX(g.fr.u), z: COURT.cz, rot: FR_ROT, speed: Math.abs(g.fr.v), swingAt: g.fr.swingAt, cheer };

    /* ---- 6) 셔틀콕·꼬리·떨어질 곳·그림자 ---- */
    sg.visible = true;
    sg.position.set(toWorldX(s.u), Math.max(s.y, 0.07), COURT.cz);
    if (g.phase === 'dead') tmp.dir.set(-0.9, -0.25, 0.2).normalize();
    else if (g.phase === 'serve') tmp.dir.set(0, -1, 0);
    else tmp.dir.set(-s.vu, s.vy, 0).normalize(); // 코르크가 앞장서서 날아감
    tmp.q.setFromUnitVectors(UP, tmp.dir);
    sg.quaternion.slerp(tmp.q, g.phase === 'play' ? 0.35 : 1);

    const flying = g.phase === 'play';
    if (flying) {
      const n = histN.current++ % TRAIL;
      hist.current[n].copy(sg.position);
    } else histN.current = 0;
    trail.current.forEach((m, i) => {
      if (!m) return;
      const age = i * 1 + 1;
      const idx = histN.current - age;
      if (!flying || idx < 0) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.copy(hist.current[idx % TRAIL]);
      const sc = 1 - i / TRAIL;
      m.scale.setScalar(sc);
      mats.trail[i].color.set(g.shot?.smash ? '#FBBF24' : '#FFFFFF');
    });

    if (shadow.current) {
      shadow.current.visible = true;
      shadow.current.position.set(toWorldX(s.u), 0.03, COURT.cz);
      shadow.current.scale.setScalar(clamp(1.2 - s.y * 0.15, 0.4, 1.2));
      mats.shadow.opacity = clamp(0.32 - s.y * 0.05, 0.08, 0.32);
    }
    if (marker.current) {
      const show = flying && !!g.shot && g.shot.by === 'friend';
      marker.current.visible = show;
      if (show && g.shot) {
        marker.current.position.set(toWorldX(g.shot.u1), 0.04, COURT.cz);
        const pulse = 1 + Math.sin(t * 9) * 0.08;
        marker.current.scale.setScalar(pulse);
      }
    }
    if (burst.current) {
      const a = (t - g.fx.t) / 0.32;
      if (a >= 0 && a < 1) {
        burst.current.visible = true;
        burst.current.position.set(toWorldX(g.fx.u), g.fx.y, COURT.cz - 0.05);
        burst.current.quaternion.copy(camera.quaternion);
        burst.current.scale.setScalar(1 + a * (g.fx.smash ? 4 : 2.6));
        mats.burst.opacity = 1 - a;
        mats.burst.color.set(g.fx.smash ? '#FBBF24' : '#FFFFFF');
      } else burst.current.visible = false;
    }

    /* ---- 7) 카메라: 코트 옆에서 ---- */
    const pc = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const tanH = Math.tan(THREE.MathUtils.degToRad((pc.fov ?? 38) / 2));
    const dist = Math.max(9.4, 5.0 / (tanH * aspect));
    const camY = 3.6 + Math.max(0, dist - 10) * 0.32;
    const panX = (toWorldX(s.u) - COURT.netX) * 0.1;
    // 내 쪽(화면 왼쪽)에서 살짝 비스듬히: 네트 그물이 보이고 내 캐릭터가 조금 더 가까이
    tmp.pos.set(COURT.netX + 2.1 + panX, camY, COURT.cz - dist);
    tmp.look.set(COURT.netX - 0.15 + panX * 0.9, 1.4 + Math.max(0, s.y - 3.4) * 0.3, COURT.cz);
    if (g.snap) {
      g.snap = false;
      cam.current.pos.copy(tmp.pos);
      cam.current.look.copy(tmp.look);
    } else {
      const k = 1 - Math.exp(-dt * 3.5);
      cam.current.pos.lerp(tmp.pos, k);
      cam.current.look.lerp(tmp.look, k);
    }
    camera.position.copy(cam.current.pos);
    camera.lookAt(cam.current.look);
  });

  return (
    <>
      <group ref={shuttle} visible={false} scale={1.6}>
        <mesh geometry={corkGeo} material={mats.cork} castShadow />
        <mesh geometry={bandGeo} material={mats.band} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} />
        <mesh geometry={skirtGeo} material={mats.skirt} position={[0, -0.12, 0]} castShadow />
      </group>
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
      {/* 바닥 재질이 반투명이라, 바닥보다 나중에 그리도록 renderOrder를 줌 */}
      <mesh ref={shadow} geometry={shadowGeo} material={mats.shadow} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={3} />
      <group ref={marker} visible={false}>
        <mesh geometry={ringGeo} material={mats.ring} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4} />
        <mesh geometry={dotGeo} material={mats.dot} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} renderOrder={5} />
      </group>
      <mesh ref={burst} geometry={burstGeo} material={mats.burst} visible={false} renderOrder={7} />
    </>
  );
};

/* ---------- 화면 UI(점수판·치기 버튼·안내) ---------- */

export interface BUI {
  phase: BPhase;
  rally: number;
  best: number;
  ready: boolean;
  toast: { text: string; key: number; big: boolean } | null;
}

const RacketIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <ellipse cx="19" cy="11" rx="8" ry="9.5" transform="rotate(35 19 11)" fill="none" stroke="currentColor" strokeWidth="2.6" />
    <path d="M14.5 13.5 L23 7 M15.5 9 L22 15 M17 6.5 L24.5 12" stroke="currentColor" strokeWidth="1.1" opacity="0.7" />
    <path d="M13.2 17.6 L6 26" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);

export const ShuttleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <circle cx="16" cy="24" r="5" fill="currentColor" />
    <path d="M11.5 21 L7 6 L25 6 L20.5 21 Z" fill="currentColor" opacity="0.35" />
    <path d="M11.5 21 L7 6 M16 20 L16 5.5 M20.5 21 L25 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const BadmintonHud: React.FC<{
  ui: BUI;
  onSwing: () => void;
  onStart: () => void;
  onExit: () => void;
}> = ({ ui, onSwing, onStart, onExit }) => {
  const next = MILESTONES.find((m) => m > ui.rally) ?? null;
  return (
    <div className="absolute inset-0 z-20 pointer-events-none">
      {/* 랠리 점수판 */}
      <div className="absolute left-1/2 -translate-x-1/2 top-3 sm:top-4 flex items-center gap-3 bg-slate-900/85 backdrop-blur text-white rounded-full pl-4 pr-5 py-1.5 shadow-lg">
        <ShuttleIcon className="w-6 h-6 text-amber-300" />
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
            className="absolute left-1/2 -translate-x-1/2 top-[72px] sm:top-[78px] text-center whitespace-nowrap"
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

      {/* 아래 안내 */}
      {ui.phase !== 'intro' && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-5 px-4 py-2 rounded-full bg-white/90 backdrop-blur shadow-md text-sm font-bold text-slate-600 whitespace-nowrap">
          {ui.phase === 'serve' ? (
            <>
              <span className="text-emerald-600">치기!</span>를 누르면 서브
            </>
          ) : ui.phase === 'dead' ? (
            '다시 서브 준비 중…'
          ) : (
            <>
              <span className="text-amber-600">노란 동그라미</span>로 가서 치기!
            </>
          )}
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
          <RacketIcon className="w-9 h-9" />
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
                  <ShuttleIcon className="w-7 h-7" />
                </span>
                <span>
                  <span className="block text-[12px] font-black tracking-widest text-emerald-600">쉬는 시간 이벤트</span>
                  <span className="block text-xl font-black text-slate-900">민호와 배드민턴 랠리</span>
                </span>
              </div>
              <ul className="mt-5 space-y-3 text-[15px] font-semibold text-slate-700">
                <li className="flex items-center gap-3">
                  <span className="w-9 h-9 shrink-0 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                    <MoveHorizontal className="w-5 h-5" />
                  </span>
                  왼쪽 아래 스틱으로 좌우로 움직여요
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-9 h-9 shrink-0 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                    <Target className="w-5 h-5" />
                  </span>
                  노란 동그라미가 셔틀콕이 떨어질 곳이에요
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-9 h-9 shrink-0 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <RacketIcon className="w-5 h-5" />
                  </span>
                  가까이 오면 오른쪽 아래 [치기!]를 톡!
                </li>
              </ul>
              <p className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 leading-relaxed">
                이기는 게임이 아니에요. 둘이 함께 <b>10번 → 20번 → 30번</b> 주고받기에 도전!
              </p>
              <button
                type="button"
                onClick={onStart}
                className="mt-5 w-full h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-lg font-black shadow-lg shadow-emerald-600/25"
              >
                시작!
              </button>
              <p className="mt-3 text-center text-xs font-semibold text-slate-400">키보드: ← → 이동 · 스페이스 치기</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
