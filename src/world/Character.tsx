import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Expression, Look } from './data';
import { drawEmblemBadge } from './schoolEmblem';

/*
 * 트레이닝복 차림의 중학생 캐릭터 (도형만으로 만든 우리 앱 고유 캐릭터)
 * - 흰 줄무늬 지퍼 트레이닝복, 가슴에 영천중 교표, 흰 운동화, 큰 눈
 * - motion 값으로 걷기·숨쉬기·응원·폴짝 뛰기를 움직임
 */

export interface Motion {
  walking: boolean;
  speed: number; // 0~1, 걷는 속도에 맞춰 팔다리 흔들기
  breath: number; // 0~1, 숨 들이쉬면 커짐
  cheer: boolean;
  hopAt: number; // 이 시각(초)에 폴짝
  anger: number; // 0~1, 화난 정도(머리 위 김)
  swingAt: number; // 이 시각(초)에 라켓 휘두르기(배드민턴·탁구)
  swingSide: number; // 탁구: 1 포핸드(라켓 든 손 쪽), -1 백핸드
  juggle: boolean; // 탁구 라켓 위로 공 튀기기 자세
}

export const makeMotion = (): Motion => ({
  walking: false,
  speed: 0,
  breath: 0,
  cheer: false,
  hopAt: -10,
  anger: 0,
  swingAt: -10,
  swingSide: 1,
  juggle: false
});

// 라켓 스윙: 머리 위로 번쩍 들었다가(0.05초) 앞으로 휘두르고(0.2초) 제자리로
export const SWING_TIME = 0.42;
const swingAngle = (st: number, rest: number) => {
  if (st < 0.05) return THREE.MathUtils.lerp(rest, -3.35, st / 0.05);
  if (st < 0.2) {
    const k = (st - 0.05) / 0.15;
    return THREE.MathUtils.lerp(-3.35, -0.35, k * k * (3 - 2 * k));
  }
  return THREE.MathUtils.lerp(-0.35, rest, Math.min(1, (st - 0.2) / 0.22));
};

/*
 * 탁구 라켓 든 팔(오른손, 캐릭터 기준 -x 쪽)의 방향. +z가 캐릭터 앞
 * 포핸드: 바깥 뒤에서 몸 앞을 가로질러, 백핸드: 배 앞에서 바깥으로
 */
const DOWN = new THREE.Vector3(0, -1, 0);
const nv = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
const PP = {
  ready: nv(-0.42, -0.42, 0.8),
  fhBack: nv(-0.92, -0.28, 0.05),
  fhEnd: nv(0.5, 0.12, 0.85),
  bhBack: nv(0.4, -0.45, 0.6),
  bhEnd: nv(-0.8, 0.0, 0.6),
  juggle: nv(-0.2, -0.75, 0.62)
};
export const PADDLE_SWING = 0.4;
export const JUGGLE_PERIOD = 0.56; // 공 튀기기 한 번에 걸리는 시간(놀이 쪽 공과 맞춤)
const JUGGLE_FWD = nv(-0.3, 0, 0.95);
// 손에 쥔 라켓을 팔에 대해 얼마나 돌려 둘지: 라켓 면(빨강)이 out 쪽을 보고, 라켓 끝이 armDir 방향
const paddleTwist = (armDir: THREE.Vector3, out: THREE.Vector3, tip: THREE.Vector3) => {
  const qa = new THREE.Quaternion().setFromUnitVectors(DOWN, armDir);
  const yg = tip.clone().negate();
  const zg = out.clone().addScaledVector(yg, -out.dot(yg)).normalize();
  const xg = new THREE.Vector3().crossVectors(yg, zg);
  const qd = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xg, yg, zg));
  return qa.invert().multiply(qd);
};
const PADDLE_Q_READY = paddleTwist(PP.ready, nv(0.15, 0.1, 1), PP.ready);
const PADDLE_Q_JUGGLE = paddleTwist(PP.juggle, new THREE.Vector3(0, 1, 0), JUGGLE_FWD);
// 공 튀기기 자세일 때 라켓 면 가운데(캐릭터 기준 좌표). 놀이 쪽에서 공 위치를 맞출 때 씀
export const JUGGLE_BLADE = new THREE.Vector3(-0.31, 1.42, 0).addScaledVector(PP.juggle, 0.6).addScaledVector(JUGGLE_FWD, 0.2);
const TMP_V = new THREE.Vector3();
const TMP_Q = new THREE.Quaternion();

export type CharacterPose = 'stand' | 'sit' | 'bench';

/* ---------- 공용 도형·재질 ---------- */

// 헤드셋 마이크: 왼쪽 귀에서 턱선을 따라 입 옆까지(얼굴을 가로지르지 않게)
const MIC = (() => {
  const a = new THREE.Vector3(-0.4, -0.05, 0.05);
  const b = new THREE.Vector3(-0.22, -0.26, 0.29);
  const d = b.clone().sub(a);
  const rot = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return {
    mid: [mid.x, mid.y, mid.z] as [number, number, number],
    tip: [b.x, b.y, b.z] as [number, number, number],
    rot: [rot.x, rot.y, rot.z] as [number, number, number],
    len: d.length()
  };
})();

const G = {
  shoe: new THREE.BoxGeometry(0.17, 0.11, 0.3),
  sole: new THREE.BoxGeometry(0.18, 0.04, 0.31),
  thigh: new THREE.CapsuleGeometry(0.115, 0.22, 4, 10),
  shin: new THREE.CapsuleGeometry(0.105, 0.24, 4, 10),
  // 두 줄 흰 줄무늬(그림 속 트레이닝복처럼)
  legStripe: new THREE.BoxGeometry(0.03, 0.3, 0.012),
  hips: new THREE.CylinderGeometry(0.235, 0.22, 0.18, 14),
  torso: new THREE.CapsuleGeometry(0.25, 0.26, 6, 16),
  hem: new THREE.CylinderGeometry(0.262, 0.262, 0.06, 18),
  zipper: new THREE.BoxGeometry(0.018, 0.5, 0.01),
  collar: new THREE.CylinderGeometry(0.15, 0.17, 0.1, 14, 1, true),
  tee: new THREE.CircleGeometry(0.07, 3),
  emblem: new THREE.PlaneGeometry(0.08, 0.08),
  shoeBand: new THREE.BoxGeometry(0.178, 0.03, 0.17),
  arm: new THREE.CapsuleGeometry(0.083, 0.42, 4, 10),
  armStripe: new THREE.BoxGeometry(0.026, 0.44, 0.01),
  hand: new THREE.SphereGeometry(0.082, 12, 10),
  neck: new THREE.CylinderGeometry(0.075, 0.08, 0.12, 10),
  head: new THREE.SphereGeometry(0.36, 28, 22),
  ear: new THREE.SphereGeometry(0.07, 10, 8),
  hairCap: new THREE.SphereGeometry(0.378, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
  buzzCap: new THREE.SphereGeometry(0.368, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
  spike: new THREE.ConeGeometry(0.1, 0.22, 6),
  fringe: new THREE.ConeGeometry(0.075, 0.2, 5),
  sweep: new THREE.SphereGeometry(0.16, 12, 10),
  capTop: new THREE.SphereGeometry(0.385, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
  visor: new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16, 1, false, -Math.PI / 2, Math.PI),
  eye: new THREE.SphereGeometry(0.052, 14, 12),
  sclera: new THREE.SphereGeometry(0.068, 18, 14),
  iris: new THREE.SphereGeometry(0.047, 16, 12),
  pupil: new THREE.SphereGeometry(0.024, 12, 8),
  lid: new THREE.TorusGeometry(0.066, 0.011, 6, 18, Math.PI),
  nose: new THREE.SphereGeometry(0.034, 12, 8),
  shine: new THREE.SphereGeometry(0.017, 8, 6),
  eyeArc: new THREE.TorusGeometry(0.045, 0.014, 6, 14, Math.PI),
  brow: new THREE.BoxGeometry(0.1, 0.024, 0.02),
  smile: new THREE.TorusGeometry(0.05, 0.013, 6, 14, Math.PI),
  grin: new THREE.CircleGeometry(0.07, 18, Math.PI, Math.PI),
  flat: new THREE.BoxGeometry(0.07, 0.016, 0.01),
  blush: new THREE.SphereGeometry(0.055, 10, 8),
  steam: new THREE.SphereGeometry(0.08, 10, 8),
  ball: new THREE.IcosahedronGeometry(0.15, 1),
  patch: new THREE.SphereGeometry(0.052, 6, 5),
  towel: new THREE.TorusGeometry(0.19, 0.045, 8, 18),
  towelEnd: new THREE.BoxGeometry(0.1, 0.22, 0.04),
  // 탁구 라켓(나무 판 + 앞 빨강·뒤 검정 고무 + 손잡이)
  blade: new THREE.CylinderGeometry(0.135, 0.135, 0.012, 24),
  rubber: new THREE.CylinderGeometry(0.128, 0.128, 0.008, 24),
  handle: new THREE.BoxGeometry(0.042, 0.13, 0.034),
  whistle: new THREE.BoxGeometry(0.06, 0.035, 0.08),
  cord: new THREE.TorusGeometry(0.15, 0.008, 4, 18),
  phone: new THREE.BoxGeometry(0.1, 0.18, 0.022),
  phoneScreen: new THREE.PlaneGeometry(0.085, 0.155),
  band: new THREE.TorusGeometry(0.385, 0.03, 6, 22, Math.PI),
  cup: new THREE.CylinderGeometry(0.105, 0.105, 0.08, 16),
  mic: new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6),
  micTip: new THREE.SphereGeometry(0.03, 8, 6),
  // 배드민턴 라켓(손잡이·샤프트·타원 머리·줄)
  grip: new THREE.CylinderGeometry(0.032, 0.028, 0.22, 8),
  shaft: new THREE.CylinderGeometry(0.01, 0.01, 0.3, 6),
  rim: new THREE.TorusGeometry(0.15, 0.016, 6, 26),
  strings: new THREE.CircleGeometry(0.15, 24)
};

// 머리 위 삐죽 머리카락 다발: 머리 둘레의 한 점에서 뒤쪽으로 쓸리게
const tuft = (theta: number, phi: number, s = 1, sweep = 0.6) => {
  const n = new THREE.Vector3(Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi));
  const dir = n.clone().add(new THREE.Vector3(0, 0.25, -sweep)).normalize();
  const pos = n.clone().multiplyScalar(0.33).add(dir.clone().multiplyScalar(0.07 * s));
  return {
    pos: [pos.x, pos.y + 0.02, pos.z] as [number, number, number],
    quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
    s
  };
};
const PI = Math.PI;
const TUFTS_SPIKY = [
  tuft(0.15, PI, 1.1, 0.3),
  tuft(0.38, 0.5, 0.95, 0.2),
  tuft(0.38, -0.5, 0.95, 0.2),
  tuft(0.55, PI - 0.55, 1),
  tuft(0.55, PI + 0.55, 1),
  tuft(0.75, PI, 1.05),
  tuft(0.8, PI - 1.25, 0.9),
  tuft(0.8, PI + 1.25, 0.9),
  tuft(1.1, PI - 0.6, 0.85, 0.9),
  tuft(1.1, PI + 0.6, 0.85, 0.9),
  tuft(1.0, 1.25, 0.75, 0.2),
  tuft(1.0, -1.25, 0.75, 0.2)
];
const TUFTS_SHORT = [tuft(0.25, PI, 0.8, 0.4), tuft(0.6, PI - 0.6, 0.75), tuft(0.6, PI + 0.6, 0.75), tuft(0.95, PI, 0.7, 0.9)];
const TUFTS_SIDE = [tuft(0.3, PI, 0.8, 0.4), tuft(0.8, PI + 0.7, 0.75), tuft(0.85, PI - 0.4, 0.7, 0.9)];

// 앞머리 다발: 끝점(이마 위)과 내려오는 방향으로 원뿔을 놓음. 원뿔 꼭짓점이 끝점에 오도록
const lock = (x: number, tipY: number, lean: number, s = 1, out = 0.012) => {
  const z = Math.sqrt(Math.max(0, 0.1296 - x * x - tipY * tipY)) * 0.97 + out;
  const tip = new THREE.Vector3(x, tipY, z);
  const dir = new THREE.Vector3(lean, -1, 0.32).normalize();
  const h = 0.1 * s;
  const c = tip.clone().sub(dir.clone().multiplyScalar(h));
  return {
    pos: [c.x, c.y, c.z] as [number, number, number],
    quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
    s: [1.05, s, 0.8] as [number, number, number]
  };
};
const FRINGE = [
  lock(-0.27, 0.04, -0.35, 1),
  lock(-0.19, 0.09, -0.2, 1),
  lock(-0.1, 0.115, 0.05, 1.05),
  lock(-0.01, 0.1, 0.22, 1.15),
  lock(0.085, 0.12, 0.3, 1.05),
  lock(0.175, 0.095, 0.45, 1),
  lock(0.26, 0.05, 0.6, 0.95),
  // 귀 앞으로 내려오는 옆머리
  lock(-0.325, -0.05, -0.25, 0.95, 0.015),
  lock(0.325, -0.05, 0.25, 0.95, 0.015)
];

const matCache = new Map<string, THREE.MeshStandardMaterial>();
const mat = (color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...opts });
    matCache.set(key, m);
  }
  return m;
};

// 가슴 교표: 흰 동그라미 위 영천중 교표 (한 번만 그려서 모든 캐릭터가 같이 씀)
let emblemMat: THREE.MeshStandardMaterial | null = null;
const getEmblemMat = () => {
  if (emblemMat) return emblemMat;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) drawEmblemBadge(g, 64, 64, 62);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  emblemMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.6 });
  return emblemMat;
};

// 눈은 머리(구) 표면을 따라 살짝 바깥을 보게 붙임
const EYE_X = 0.125;
const EYE_N = Math.asin(EYE_X / 0.36);

const WHITE = '#F8FAFC';
const INK = '#16161D';
const RACKET_STRINGS = new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45, side: THREE.DoubleSide, roughness: 0.8 });

interface CharacterProps {
  look: Look;
  expression?: Expression;
  pose?: CharacterPose;
  motion?: React.MutableRefObject<Motion>;
  seed?: number;
}

export const Character: React.FC<CharacterProps> = ({ look, expression = 'neutral', pose = 'stand', motion, seed = 0 }) => {
  const body = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const paddleRef = useRef<THREE.Group>(null);
  const thighL = useRef<THREE.Group>(null);
  const thighR = useRef<THREE.Group>(null);
  const shinL = useRef<THREE.Group>(null);
  const shinR = useRef<THREE.Group>(null);
  const steamRefs = useRef<(THREE.Mesh | null)[]>([]);
  const phase = useRef(seed * 1.7);
  const fallback = useRef<Motion>(makeMotion());
  const m = motion ?? fallback;

  const suit = mat(look.suit);
  const stripe = mat(WHITE);
  const skin = mat(look.skin);
  const hair = mat(look.hair, { roughness: 0.55 });
  const ink = mat(INK, { roughness: 0.3 });
  const steamMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, roughness: 1 }), []);

  const sitY = pose === 'sit' ? -0.62 : pose === 'bench' ? -0.3 : 0;

  useFrame((state, delta) => {
    const mo = m.current;
    const t = state.clock.elapsedTime;
    const walking = mo.walking && pose === 'stand';
    if (walking) phase.current += delta * (6 + 6 * mo.speed);
    const p = phase.current;
    const swing = walking ? Math.sin(p) * 0.6 : 0;

    // 다리
    if (thighL.current && thighR.current && shinL.current && shinR.current) {
      if (pose === 'stand') {
        thighL.current.rotation.x = THREE.MathUtils.lerp(thighL.current.rotation.x, swing, 0.4);
        thighR.current.rotation.x = THREE.MathUtils.lerp(thighR.current.rotation.x, -swing, 0.4);
        shinL.current.rotation.x = walking ? Math.max(0, -Math.sin(p)) * 0.7 : 0;
        shinR.current.rotation.x = walking ? Math.max(0, Math.sin(p)) * 0.7 : 0;
      } else if (pose === 'sit') {
        thighL.current.rotation.x = -1.25;
        thighR.current.rotation.x = -1.25;
        thighL.current.rotation.z = 0.12;
        thighR.current.rotation.z = -0.12;
        shinL.current.rotation.x = 1.55;
        shinR.current.rotation.x = 1.55;
      } else {
        thighL.current.rotation.x = -1.5;
        thighR.current.rotation.x = -1.5;
        shinL.current.rotation.x = 1.45 + Math.sin(t * 2 + seed) * 0.06;
        shinR.current.rotation.x = 1.45 - Math.sin(t * 2 + seed) * 0.06;
      }
    }

    // 팔
    if (armL.current && armR.current) {
      if (mo.cheer) {
        const wave = Math.sin(t * 9 + seed) * 0.25;
        armL.current.rotation.set(0, 0, -2.6 - wave);
        armR.current.rotation.set(0, 0, 2.6 + wave);
      } else if (pose === 'sit') {
        // 무릎을 감싸 안은 자세
        armL.current.rotation.set(-1.0, 0, -0.25);
        armR.current.rotation.set(-1.0, 0, 0.25);
      } else if (pose === 'bench') {
        armL.current.rotation.set(-0.5, 0, -0.18);
        // 휴대폰을 든 친구는 앉아서도 화면을 눈앞에 들고 봄
        if (look.prop === 'phone') armR.current.rotation.set(-1.25, 0, -0.3);
        else armR.current.rotation.set(-0.5, 0, 0.18);
      } else {
        const idle = Math.sin(t * 1.6 + seed) * 0.04;
        // 휴대폰을 든 친구는 오른팔을 앞으로 들어 화면을 봄
        const holdPhone = look.prop === 'phone' && !walking;
        const racket = look.prop === 'racket';
        const paddle = look.prop === 'paddle';
        const st = t - mo.swingAt;
        if (paddle) {
          // 탁구: 준비 자세 → 휘두르기(포핸드/백핸드) → 준비 자세, 또는 공 튀기기
          const swinging = st >= 0 && st < PADDLE_SWING;
          let k = 0.3;
          if (swinging) {
            const back = mo.swingSide < 0 ? PP.bhBack : PP.fhBack;
            const end = mo.swingSide < 0 ? PP.bhEnd : PP.fhEnd;
            if (st < 0.08) TMP_V.copy(PP.ready).lerp(back, st / 0.08);
            else if (st < 0.22) {
              const u = (st - 0.08) / 0.14;
              TMP_V.copy(back).lerp(end, u * u * (3 - 2 * u));
            } else TMP_V.copy(end).lerp(PP.ready, Math.min(1, (st - 0.22) / 0.18));
            k = 1;
          } else if (mo.juggle) {
            // 공이 라켓에 닿는 순간 손목을 톡
            const ph = (t / JUGGLE_PERIOD) % 1;
            const flick = ph < 0.14 ? 1 - ph / 0.14 : ph > 0.9 ? (ph - 0.9) / 0.1 : 0;
            TMP_V.copy(PP.juggle);
            TMP_V.y += flick * 0.1;
          } else {
            TMP_V.copy(PP.ready);
            TMP_V.y += swing * 0.12 + idle;
          }
          TMP_Q.setFromUnitVectors(DOWN, TMP_V.normalize());
          armL.current.quaternion.slerp(TMP_Q, k);
          paddleRef.current?.quaternion.slerp(mo.juggle && !swinging ? PADDLE_Q_JUGGLE : PADDLE_Q_READY, swinging ? 0.5 : 0.2);
        } else if (racket && st >= 0 && st < SWING_TIME) {
          armL.current.rotation.x = swingAngle(st, -1.05);
          armL.current.rotation.z = -0.3;
        } else if (racket) {
          // 라켓을 앞으로 들고 준비 자세
          armL.current.rotation.x = THREE.MathUtils.lerp(armL.current.rotation.x, -1.05 - swing * 0.2, 0.3);
          armL.current.rotation.z = THREE.MathUtils.lerp(armL.current.rotation.z, -0.3 - idle, 0.2);
        } else armL.current.rotation.x = THREE.MathUtils.lerp(armL.current.rotation.x, -swing * 0.9, 0.4);
        armR.current.rotation.x = THREE.MathUtils.lerp(armR.current.rotation.x, holdPhone ? -1.2 : swing * 0.9, holdPhone ? 0.2 : 0.4);
        if (!racket && !paddle) armL.current.rotation.z = THREE.MathUtils.lerp(armL.current.rotation.z, -0.14 - idle - mo.breath * 0.12, 0.2);
        armR.current.rotation.z = THREE.MathUtils.lerp(armR.current.rotation.z, holdPhone ? -0.32 : 0.14 + idle + mo.breath * 0.12, 0.2);
        if (!paddle) armL.current.rotation.y = 0;
        armR.current.rotation.y = 0;
      }
    }

    // 몸통: 걸을 때 통통, 숨쉴 때 가슴이 부풂
    if (body.current) {
      const hopT = t - mo.hopAt;
      const hop = hopT >= 0 && hopT < 0.5 ? Math.sin((hopT / 0.5) * Math.PI) * 0.35 : 0;
      const cheerHop = mo.cheer ? Math.abs(Math.sin(t * 5 + seed)) * 0.12 : 0;
      body.current.position.y = sitY + (walking ? Math.abs(Math.sin(p)) * 0.06 : 0) + hop + cheerHop;
    }
    if (torso.current) {
      const breathe = 1 + Math.sin(t * 2.1 + seed) * 0.012 + mo.breath * 0.06;
      torso.current.scale.set(breathe, 1 + mo.breath * 0.03, breathe);
    }
    if (head.current) {
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, -mo.breath * 0.18 + (pose === 'sit' && expression === 'angry' ? 0.18 : 0), 0.1);
      head.current.rotation.z = Math.sin(t * 1.3 + seed) * 0.03;
      head.current.position.y = 1.86 + mo.breath * 0.03;
    }

    // 화난 정도만큼 머리 위로 김이 올라감
    steamRefs.current.forEach((s, i) => {
      if (!s) return;
      const k = (t * 0.9 + i * 0.5) % 1;
      s.visible = mo.anger > 0.05;
      s.position.set((i === 0 ? -0.2 : 0.22) + Math.sin(k * 6 + i) * 0.04, 2.25 + k * 0.5, 0);
      const sc = (0.6 + k * 0.9) * (0.5 + mo.anger * 0.6);
      s.scale.setScalar(sc);
    });
    steamMat.opacity = 0.75 * Math.min(1, m.current.anger * 1.2);
  });

  const eyes = () => {
    if (expression === 'happy') {
      return [-1, 1].map((sx) => (
        <mesh key={sx} geometry={G.eyeArc} material={ink} position={[sx * 0.125, 0.005, 0.335]} rotation={[0, 0, 0]} />
      ));
    }
    // 큰 갈색 눈동자 + 양옆에만 살짝 보이는 흰자 + 동공 + 반짝임 두 개 + 윗눈썹선
    const open = expression === 'calm' ? 0.55 : 1;
    const irisMat = mat('#4A2C1A', { roughness: 0.3 });
    return [-1, 1].map((sx) => (
      <group key={sx} position={[sx * (EYE_X - 0.006), 0.004, 0.312]} rotation={[0, sx * EYE_N * 0.9, 0]}>
        <mesh geometry={G.sclera} material={stripe} scale={[0.92, 0.98 * open, 0.3]} />
        <mesh geometry={G.iris} material={irisMat} position={[0, 0.002, 0.008]} scale={[0.98, 1.3 * open, 0.32]} />
        <mesh geometry={G.pupil} material={ink} position={[0, 0.0, 0.015]} scale={[0.95, 1.25 * open, 0.32]} />
        <mesh geometry={G.shine} material={stripe} position={[0.014, 0.022 * open, 0.022]} scale={[1.1, 1.1 * open, 1]} />
        <mesh geometry={G.shine} material={stripe} position={[-0.012, -0.02 * open, 0.02]} scale={[0.6, 0.6 * open, 0.6]} />
        <mesh geometry={G.lid} material={ink} position={[0, -0.002, 0.004]} scale={[0.96, 1.02 * open, 0.45]} />
      </group>
    ));
  };

  const brows = () => {
    const tilt = expression === 'angry' ? 0.42 : expression === 'worried' ? -0.38 : 0;
    const y = expression === 'angry' ? 0.1 : 0.125;
    return [-1, 1].map((sx) => (
      <mesh key={sx} geometry={G.brow} material={hair} position={[sx * 0.125, y, 0.322]} rotation={[0, 0, -sx * tilt]} />
    ));
  };

  const mouth = () => {
    if (expression === 'happy') return <mesh geometry={G.grin} material={mat('#9F1239', { roughness: 0.5 })} position={[0, -0.095, 0.345]} />;
    if (expression === 'angry') return <mesh geometry={G.smile} material={ink} position={[0, -0.15, 0.34]} scale={0.8} />;
    if (expression === 'worried') return <mesh geometry={G.flat} material={ink} position={[0, -0.12, 0.35]} rotation={[0, 0, 0.12]} />;
    return <mesh geometry={G.smile} material={ink} position={[0, -0.1, 0.343]} rotation={[0, 0, Math.PI]} scale={expression === 'calm' ? 0.85 : 0.75} />;
  };

  const hairStyle = () => {
    if (look.hairStyle === 'cap') {
      const capMat = mat('#10B981', { roughness: 0.6 });
      const visorMat = mat('#0B8A60', { roughness: 0.6 });
      const white = mat('#FFFFFF', { roughness: 0.5 });
      return (
        <group>
          {/* 모자 아래로 보이는 뒷머리 */}
          <mesh geometry={G.hairCap} material={hair} rotation={[-0.32, 0, 0]} position={[0, 0.0, -0.03]} />
          {/* 납작한 야구모자 + 꼭지 단추 + 앞 로고 + 길게 나온 챙 */}
          <mesh geometry={G.capTop} material={capMat} position={[0, 0.06, -0.01]} rotation={[-0.12, 0, 0]} scale={[1.02, 0.8, 1.02]} />
          <mesh geometry={G.ear} material={capMat} position={[0, 0.36, -0.04]} scale={0.6} />
          <mesh geometry={G.shine} material={white} position={[0, 0.24, 0.31]} scale={[4.2, 3.2, 1.2]} />
          <mesh geometry={G.visor} material={visorMat} position={[0, 0.08, 0.27]} rotation={[0.1, 0, 0]} scale={[1.15, 1, 1.7]} />
          <mesh geometry={G.fringe} material={hair} position={[0.27, -0.06, 0.12]} rotation={[0, 0, 2.6]} />
          <mesh geometry={G.fringe} material={hair} position={[-0.27, -0.06, 0.12]} rotation={[0, 0, -2.6]} />
        </group>
      );
    }
    const spikes = look.hairStyle === 'spiky' ? TUFTS_SPIKY : look.hairStyle === 'short' ? TUFTS_SHORT : look.hairStyle === 'side' ? TUFTS_SIDE : [];
    return (
      <group>
        <mesh
          geometry={look.hairStyle === 'buzz' ? G.buzzCap : G.hairCap}
          material={hair}
          rotation={[look.hairStyle === 'buzz' ? -0.32 : -0.5, 0, 0]}
          position={[0, 0.02, -0.02]}
        />
        {spikes.map((t, i) => (
          <mesh key={i} geometry={G.spike} material={hair} position={t.pos} quaternion={t.quat} scale={look.hairStyle === 'spiky' ? [t.s * 1.25, t.s * 0.72, t.s * 1.25] : t.s} />
        ))}
        {look.hairStyle !== 'buzz' && (
          <>
            {/* 앞머리: 이마로 내려오는 뾰족한 머리 다발(길이를 들쭉날쭉하게 해서 그림처럼 자연스럽게) */}
            {FRINGE.map((f, i) => (
              <mesh key={'f' + i} geometry={G.fringe} material={hair} position={f.pos} quaternion={f.quat} scale={f.s} />
            ))}
          </>
        )}
        {look.hairStyle === 'side' && <mesh geometry={G.sweep} material={hair} position={[-0.14, 0.24, 0.2]} scale={[1.5, 0.6, 0.9]} rotation={[0.3, 0, 0.4]} />}
      </group>
    );
  };

  const leg = (side: 1 | -1, thighRef: React.RefObject<THREE.Group | null>, shinRef: React.RefObject<THREE.Group | null>) => (
    <group ref={thighRef} position={[side * 0.12, 0.8, 0]}>
      <mesh geometry={G.thigh} material={suit} position={[0, -0.2, 0]} castShadow />
      <mesh geometry={G.legStripe} material={stripe} position={[side * 0.108, -0.2, 0.013]} />
      <mesh geometry={G.legStripe} material={stripe} position={[side * 0.108, -0.2, -0.013]} />
      <group ref={shinRef} position={[0, -0.4, 0]}>
        <mesh geometry={G.shin} material={suit} position={[0, -0.18, 0]} castShadow />
        <mesh geometry={G.legStripe} material={stripe} position={[side * 0.098, -0.17, 0.013]} />
        <mesh geometry={G.legStripe} material={stripe} position={[side * 0.098, -0.17, -0.013]} />
        <mesh geometry={G.shoe} material={stripe} position={[0, -0.36, 0.05]} castShadow />
        <mesh geometry={G.shoeBand} material={suit} position={[0, -0.35, 0.04]} />
        <mesh geometry={G.sole} material={mat('#64748B')} position={[0, -0.42, 0.05]} />
      </group>
    </group>
  );

  const arm = (side: 1 | -1, ref: React.RefObject<THREE.Group | null>) => (
    <group ref={ref} position={[side * 0.31, 1.42, 0]} rotation={[0, 0, side * 0.14]}>
      <mesh geometry={G.arm} material={suit} position={[0, -0.27, 0]} castShadow />
      <mesh geometry={G.armStripe} material={stripe} position={[side * 0.078, -0.25, 0.012]} />
      <mesh geometry={G.armStripe} material={stripe} position={[side * 0.078, -0.25, -0.012]} />
      <mesh geometry={G.hand} material={skin} position={[0, -0.56, 0]} />
      {side === 1 && look.prop === 'phone' && (
        <group position={[0, -0.63, 0.02]} rotation={[0.6, 0, 0]}>
          <mesh geometry={G.phone} material={mat('#111827', { roughness: 0.3 })} />
          <mesh geometry={G.phoneScreen} material={mat('#93C5FD', { emissive: '#60A5FA', emissiveIntensity: 0.5 })} position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]} />
        </group>
      )}
      {side === -1 && look.prop === 'racket' && (
        <group position={[0, -0.6, 0.02]}>
          <mesh geometry={G.grip} material={mat('#1F2937')} position={[0, -0.08, 0]} />
          <mesh geometry={G.shaft} material={mat('#CBD5E1', { metalness: 0.4, roughness: 0.35 })} position={[0, -0.34, 0]} />
          <group position={[0, -0.68, 0]} scale={[1, 1.3, 1]}>
            <mesh geometry={G.rim} material={mat('#F97316', { roughness: 0.4 })} castShadow />
            <mesh geometry={G.strings} material={RACKET_STRINGS} />
          </group>
        </group>
      )}
      {side === -1 && look.prop === 'paddle' && (
        <group ref={paddleRef} position={[0, -0.6, 0]} quaternion={PADDLE_Q_READY}>
          <mesh geometry={G.handle} material={mat('#C9935A', { roughness: 0.6 })} position={[0, -0.03, 0]} />
          <group position={[0, -0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh geometry={G.blade} material={mat('#B7834F', { roughness: 0.6 })} castShadow />
            <mesh geometry={G.rubber} material={mat('#DC2626', { roughness: 0.55 })} position={[0, 0.009, 0]} />
            <mesh geometry={G.rubber} material={mat('#1F2937', { roughness: 0.55 })} position={[0, -0.009, 0]} />
          </group>
        </group>
      )}
    </group>
  );

  return (
    <group>
      <group ref={body}>
        {leg(-1, thighL, shinL)}
        {leg(1, thighR, shinR)}
        <mesh geometry={G.hips} material={suit} position={[0, 0.84, 0]} castShadow />
        <group ref={torso} position={[0, 1.13, 0]}>
          <mesh geometry={G.torso} material={suit} scale={[1.06, 1, 0.84]} castShadow />
          <mesh geometry={G.hem} material={stripe} position={[0, -0.31, 0]} scale={[1.04, 1, 0.86]} />
          <mesh geometry={G.zipper} material={mat('#E2E8F0')} position={[0, 0.0, 0.212]} />
          <mesh geometry={G.collar} material={suit} position={[0, 0.39, 0]} scale={[1, 1, 0.9]} />
          <mesh geometry={G.tee} material={mat('#E3E6EB')} position={[0, 0.33, 0.2]} rotation={[0, 0, -Math.PI / 2]} />
          <mesh geometry={G.emblem} material={getEmblemMat()} position={[0.112, 0.17, 0.204]} rotation={[-0.05, 0.4, 0]} />
          {look.prop === 'towel' && (
            <group position={[0, 0.36, 0.02]}>
              <mesh geometry={G.towel} material={stripe} rotation={[Math.PI / 2 - 0.25, 0, 0]} />
              <mesh geometry={G.towelEnd} material={stripe} position={[-0.1, -0.12, 0.17]} rotation={[-0.15, 0, 0.05]} />
              <mesh geometry={G.towelEnd} material={stripe} position={[0.1, -0.12, 0.17]} rotation={[-0.15, 0, -0.05]} />
            </group>
          )}
          {look.prop === 'whistle' && (
            <group position={[0, 0.3, 0.02]}>
              <mesh geometry={G.cord} material={mat('#F59E0B')} rotation={[Math.PI / 2 - 0.35, 0, 0]} />
              <mesh geometry={G.whistle} material={mat('#CBD5E1', { metalness: 0.6, roughness: 0.3 })} position={[0, -0.2, 0.2]} />
            </group>
          )}
        </group>
        {arm(-1, armL)}
        {arm(1, armR)}
        {look.prop === 'ball' && (
          <group position={[-0.42, 0.9, 0.12]}>
            <mesh geometry={G.ball} material={stripe} castShadow />
            {[
              [0, 0.11, 0.06],
              [0.1, -0.03, 0.08],
              [-0.1, -0.04, 0.07],
              [0.02, -0.08, -0.1],
              [-0.06, 0.07, -0.1]
            ].map((p, i) => (
              <mesh key={i} geometry={G.patch} material={ink} position={p as [number, number, number]} />
            ))}
          </group>
        )}
        <mesh geometry={G.neck} material={skin} position={[0, 1.58, 0]} />
        <group ref={head} position={[0, 1.86, 0]}>
          <mesh geometry={G.head} material={skin} scale={[1, 1.02, 0.97]} castShadow />
          <mesh geometry={G.ear} material={skin} position={[-0.345, -0.02, 0]} scale={[0.6, 1, 0.8]} />
          <mesh geometry={G.ear} material={skin} position={[0.345, -0.02, 0]} scale={[0.6, 1, 0.8]} />
          {look.prop === 'headset' && (
            <group>
              <mesh geometry={G.band} material={mat('#1F2937', { roughness: 0.4 })} position={[0, 0.02, -0.02]} />
              {[-1, 1].map((sx) => (
                <mesh key={sx} geometry={G.cup} material={mat('#1F2937', { roughness: 0.4 })} position={[sx * 0.37, -0.01, 0]} rotation={[0, 0, Math.PI / 2]} />
              ))}
              {[-1, 1].map((sx) => (
                <mesh key={'r' + sx} geometry={G.cup} material={mat('#22D3EE', { emissive: '#22D3EE', emissiveIntensity: 0.6 })} position={[sx * 0.415, -0.01, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.7, 0.12, 0.7]} />
              ))}
              <mesh geometry={G.mic} material={mat('#1F2937')} position={MIC.mid} rotation={MIC.rot} scale={[1, MIC.len / 0.3, 1]} />
              <mesh geometry={G.micTip} material={mat('#22D3EE', { emissive: '#22D3EE', emissiveIntensity: 0.5 })} position={MIC.tip} />
            </group>
          )}
          {hairStyle()}
          {eyes()}
          {brows()}
          {mouth()}
          <mesh geometry={G.nose} material={skin} position={[0, -0.04, 0.343]} scale={[0.75, 0.55, 0.6]} />
          {[-1, 1].map((sx) => (
            <mesh
              key={sx}
              geometry={G.blush}
              material={mat(expression === 'angry' ? '#F87171' : '#FDA4AF', { transparent: true, opacity: expression === 'angry' ? 0.75 : 0.5 })}
              position={[sx * 0.21, -0.075, 0.27]}
              scale={[1.1, 0.6, 0.4]}
            />
          ))}
        </group>
        {[0, 1].map((i) => (
          <mesh
            key={i}
            ref={(el) => {
              steamRefs.current[i] = el;
            }}
            geometry={G.steam}
            material={steamMat}
            visible={false}
          />
        ))}
      </group>
    </group>
  );
};
