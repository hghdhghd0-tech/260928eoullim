import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/* 운동장·체육관에 공통으로 놓는 낮은 폴리곤 소품 */

const cache = new Map<string, THREE.MeshStandardMaterial>();
export const M = (color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = color + JSON.stringify(opts);
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });
    cache.set(key, m);
  }
  return m;
};

export const FONT = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Noto Sans KR', 'WenQuanYi Zen Hei', sans-serif";

// 캔버스에 그린 그림을 텍스처로. 글꼴이 늦게 내려오면 다시 그림
export const useCanvasTexture = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: unknown[] = []) => {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const ctx = canvas.getContext('2d');
    if (ctx) draw(ctx);
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    let alive = true;
    document.fonts?.ready.then(() => {
      if (!alive) return;
      const canvas = texture.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      draw(ctx);
      texture.needsUpdate = true;
    });
    return () => {
      alive = false;
      texture.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture]);
  return texture;
};

export const roundRectPath = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
};

// 둥근 사각형 모양(받침대·디오라마 땅)
export const roundedShape = (w: number, d: number, r: number) => {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
};

// 떠 있는 디오라마 받침(위 잔디, 아래 흙 층)
export const DioramaBase: React.FC<{ w: number; d: number; top: string; layers: string[]; r?: number }> = ({ w, d, top, layers, r = 2.4 }) => {
  const geos = useMemo(() => {
    const list: { geo: THREE.ExtrudeGeometry; y: number; color: string }[] = [];
    const topGeo = new THREE.ExtrudeGeometry(roundedShape(w, d, r), { depth: 0.4, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2, curveSegments: 10 });
    topGeo.rotateX(-Math.PI / 2);
    list.push({ geo: topGeo, y: -0.52, color: top });
    let y = -0.52;
    layers.forEach((c, i) => {
      const inset = 0.25 + i * 0.55;
      const depth = i === 0 ? 1.3 : 1.0;
      const g = new THREE.ExtrudeGeometry(roundedShape(w - inset * 2, d - inset * 2, Math.max(0.6, r - inset)), {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 1,
        curveSegments: 8
      });
      g.rotateX(-Math.PI / 2);
      y -= depth + 0.05;
      list.push({ geo: g, y, color: c });
    });
    return list;
  }, [w, d, top, layers, r]);
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g.geo} position={[0, g.y, 0]} material={M(g.color, { flatShading: false })} receiveShadow={i === 0} />
      ))}
    </group>
  );
};

/* ---------- 나무·돌·꽃 ---------- */

const TREE_COLORS: Record<string, string[]> = {
  round: ['#5FBF6A', '#4FAE5E', '#74CC7A'],
  pine: ['#2F8F5B', '#3BA26A'],
  autumn: ['#F08A3C', '#E86F2E', '#F6A04D'],
  yellow: ['#F2C94C', '#E9B634', '#F7D86B']
};

const treeGeo = {
  trunk: new THREE.CylinderGeometry(0.14, 0.2, 1.3, 7),
  crown: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(0.95, 1.5, 8)
};

export const Tree: React.FC<{ x: number; z: number; s?: number; kind?: 'round' | 'pine' | 'autumn' | 'yellow'; y?: number }> = ({ x, z, s = 1, kind = 'round', y = 0 }) => {
  const colors = TREE_COLORS[kind];
  const flat = { flatShading: true, roughness: 0.9 };
  return (
    <group position={[x, y, z]} scale={s}>
      <mesh geometry={treeGeo.trunk} material={M('#8B5A3C')} position={[0, 0.65, 0]} castShadow />
      {kind === 'pine' ? (
        <>
          <mesh geometry={treeGeo.cone} material={M(colors[0], flat)} position={[0, 1.7, 0]} castShadow />
          <mesh geometry={treeGeo.cone} material={M(colors[1], flat)} position={[0, 2.45, 0]} scale={0.75} castShadow />
          <mesh geometry={treeGeo.cone} material={M(colors[0], flat)} position={[0, 3.1, 0]} scale={0.5} castShadow />
        </>
      ) : (
        <>
          <mesh geometry={treeGeo.crown} material={M(colors[0], flat)} position={[0, 2.0, 0]} scale={[1.05, 0.95, 1.05]} castShadow />
          <mesh geometry={treeGeo.crown} material={M(colors[1], flat)} position={[-0.55, 1.65, 0.25]} scale={0.62} castShadow />
          <mesh geometry={treeGeo.crown} material={M(colors[2], flat)} position={[0.55, 1.75, -0.1]} scale={0.6} castShadow />
        </>
      )}
    </group>
  );
};

const bushGeo = new THREE.IcosahedronGeometry(0.5, 1);
export const Bush: React.FC<{ x: number; z: number; s?: number; color?: string }> = ({ x, z, s = 1, color = '#5DBB6B' }) => (
  <group position={[x, 0, z]} scale={s}>
    <mesh geometry={bushGeo} material={M(color, { flatShading: true })} position={[0, 0.35, 0]} scale={[1.2, 0.8, 1]} castShadow />
    <mesh geometry={bushGeo} material={M(color, { flatShading: true })} position={[0.45, 0.28, 0.1]} scale={0.7} castShadow />
  </group>
);

const flowerGeo = new THREE.IcosahedronGeometry(0.09, 0);
export const Flowers: React.FC<{ x: number; z: number; colors?: string[]; n?: number; spread?: number }> = ({
  x,
  z,
  colors = ['#F472B6', '#FDE047', '#FFFFFF', '#FB923C'],
  n = 8,
  spread = 0.8
}) => {
  const pts = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + i;
        const r = spread * (0.3 + ((i * 37) % 10) / 14);
        return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
      }),
    [n, spread]
  );
  return (
    <group position={[x, 0, z]}>
      {pts.map(([px, pz], i) => (
        <mesh key={i} geometry={flowerGeo} material={M(colors[i % colors.length], { flatShading: true })} position={[px, 0.12, pz]} />
      ))}
    </group>
  );
};

const rockGeo = new THREE.DodecahedronGeometry(0.35, 0);
export const Rock: React.FC<{ x: number; z: number; s?: number; color?: string; y?: number }> = ({ x, z, s = 1, color = '#9CA3AF', y = 0.12 }) => (
  <mesh geometry={rockGeo} material={M(color, { flatShading: true })} position={[x, y * s, z]} scale={[s, s * 0.75, s]} rotation={[0.3, x, 0.2]} castShadow />
);

/* ---------- 구름 ---------- */

const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
export const Cloud: React.FC<{ x: number; y: number; z: number; s?: number; speed?: number }> = ({ x, y, z, s = 1, speed = 0.3 }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (ref.current) ref.current.position.x = x + Math.sin(st.clock.elapsedTime * speed * 0.2 + z) * 1.5;
  });
  const m = M('#FFFFFF', { flatShading: true, roughness: 1, emissive: '#FFFFFF', emissiveIntensity: 0.25 });
  return (
    <group ref={ref} position={[x, y, z]} scale={s}>
      <mesh geometry={cloudGeo} material={m} scale={[1.4, 0.8, 1]} />
      <mesh geometry={cloudGeo} material={m} position={[1.1, -0.15, 0.2]} scale={[0.9, 0.6, 0.8]} />
      <mesh geometry={cloudGeo} material={m} position={[-1.1, -0.2, 0]} scale={[0.8, 0.55, 0.7]} />
    </group>
  );
};

/* ---------- 체육 기구 ---------- */

const pipe = new THREE.CylinderGeometry(0.06, 0.06, 1, 8);

// 축구 골대: 앞쪽이 +x를 보도록 기본 배치, rotY로 돌림
export const SoccerGoal: React.FC<{ x: number; z: number; rotY?: number }> = ({ x, z, rotY = 0 }) => {
  const white = M('#FFFFFF', { roughness: 0.5 });
  const net = M('#FFFFFF', { transparent: true, opacity: 0.35, wireframe: true });
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh geometry={pipe} material={white} position={[0, 0.8, -1.25]} scale={[1, 1.6, 1]} castShadow />
      <mesh geometry={pipe} material={white} position={[0, 0.8, 1.25]} scale={[1, 1.6, 1]} castShadow />
      <mesh geometry={pipe} material={white} position={[0, 1.6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 2.56, 1]} castShadow />
      <mesh position={[-0.45, 0.8, 0]} rotation={[0, Math.PI / 2, 0]} material={net}>
        <planeGeometry args={[2.5, 1.6, 10, 6]} />
      </mesh>
      <mesh position={[-0.22, 1.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={net}>
        <planeGeometry args={[0.45, 2.5, 2, 10]} />
      </mesh>
    </group>
  );
};

// 농구 골대(기둥형). 판이 +z를 보도록, rotY로 돌림
export const Hoop: React.FC<{ x: number; z: number; rotY?: number; pole?: string; portable?: boolean }> = ({ x, z, rotY = 0, pole = '#2C5BD0', portable }) => {
  const poleM = M(pole, { roughness: 0.5 });
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {portable ? (
        <>
          <mesh material={poleM} position={[0, 0.35, -0.55]} castShadow>
            <boxGeometry args={[1.3, 0.7, 1.4]} />
          </mesh>
          <mesh material={poleM} position={[0, 1.7, -0.35]} rotation={[0.28, 0, 0]} castShadow>
            <boxGeometry args={[0.22, 2.4, 0.22]} />
          </mesh>
        </>
      ) : (
        <mesh geometry={pipe} material={poleM} position={[0, 1.5, -0.35]} scale={[1.4, 3, 1.4]} castShadow />
      )}
      <mesh material={M('#FFFFFF', { roughness: 0.4 })} position={[0, 3.05, 0]} castShadow>
        <boxGeometry args={[1.5, 0.95, 0.07]} />
      </mesh>
      <mesh material={M('#F97316')} position={[0, 2.95, 0.04]}>
        <boxGeometry args={[0.5, 0.36, 0.02]} />
      </mesh>
      <mesh material={M('#FFFFFF')} position={[0, 2.95, 0.05]}>
        <boxGeometry args={[0.42, 0.28, 0.02]} />
      </mesh>
      <mesh material={M('#F97316', { roughness: 0.4 })} position={[0, 2.7, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.23, 0.025, 6, 18]} />
      </mesh>
      <mesh material={M('#FFFFFF', { transparent: true, opacity: 0.6, wireframe: true })} position={[0, 2.5, 0.3]}>
        <cylinderGeometry args={[0.23, 0.16, 0.4, 10, 2, true]} />
      </mesh>
    </group>
  );
};

const coneGeo = new THREE.ConeGeometry(0.16, 0.42, 10);
const coneBase = new THREE.BoxGeometry(0.34, 0.04, 0.34);
export const TrafficCone: React.FC<{ x: number; z: number; color?: string }> = ({ x, z, color = '#F97316' }) => (
  <group position={[x, 0, z]}>
    <mesh geometry={coneBase} material={M(color)} position={[0, 0.02, 0]} />
    <mesh geometry={coneGeo} material={M(color, { roughness: 0.6 })} position={[0, 0.23, 0]} castShadow />
    <mesh material={M('#FFFFFF')} position={[0, 0.25, 0]}>
      <cylinderGeometry args={[0.1, 0.12, 0.06, 10]} />
    </mesh>
  </group>
);

export const Ball: React.FC<{ x: number; z: number; color?: string; r?: number; y?: number }> = ({ x, z, color = '#F97316', r = 0.17, y }) => (
  <mesh position={[x, y ?? r, z]} material={M(color, { roughness: 0.6 })} castShadow>
    <sphereGeometry args={[r, 14, 10]} />
  </mesh>
);

// 축구공: 흰 공 + 정이십면체 꼭짓점 12곳에 검은 오각형
const SOCCER_DIRS = (() => {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  const seen = new Map<string, THREE.Vector3>();
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    seen.set(`${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`, v);
  }
  g.dispose();
  return [...seen.values()].map((d) => ({ d, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d) }));
})();

export const SoccerBall: React.FC<{ x: number; z: number; r?: number; y?: number }> = ({ x, z, r = 0.2, y }) => (
  <group position={[x, y ?? r, z]} rotation={[0.4, 0.7, 0]}>
    <mesh material={M('#FFFFFF', { roughness: 0.55 })} castShadow>
      <icosahedronGeometry args={[r, 1]} />
    </mesh>
    {SOCCER_DIRS.map(({ d, q }, i) => (
      <mesh key={i} material={M('#1F2937', { roughness: 0.6 })} position={[d.x * r * 1.004, d.y * r * 1.004, d.z * r * 1.004]} quaternion={q}>
        <circleGeometry args={[r * 0.36, 5]} />
      </mesh>
    ))}
  </group>
);

/* ---------- 발밑 링·안내 빛기둥 ---------- */

export const Beacon: React.FC<{ x: number; z: number; y?: number; color?: string }> = ({ x, z, y = 0, color = '#FBBF24' }) => {
  const ring = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const beam = useRef<THREE.Mesh>(null);
  const mats = useMemo(
    () => ({
      ring: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }),
      beam: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })
    }),
    [color]
  );
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const k = (t * 0.8) % 1;
    if (ring.current) {
      ring.current.scale.setScalar(0.6 + k * 1.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
    }
    if (ring2.current) {
      const k2 = (k + 0.5) % 1;
      ring2.current.scale.setScalar(0.6 + k2 * 1.2);
    }
    if (beam.current) beam.current.scale.y = 1 + Math.sin(t * 2) * 0.05;
    mats.beam.opacity = 0.16 + Math.sin(t * 2.4) * 0.04;
  });
  return (
    <group position={[x, y + 0.03, z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} material={mats.ring}>
        <ringGeometry args={[0.85, 1, 40]} />
      </mesh>
      <mesh ref={ring2} rotation={[-Math.PI / 2, 0, 0]} material={mats.ring}>
        <ringGeometry args={[0.9, 1, 40]} />
      </mesh>
      <mesh ref={beam} position={[0, 2.2, 0]} material={mats.beam}>
        <cylinderGeometry args={[0.55, 0.85, 4.4, 24, 1, true]} />
      </mesh>
    </group>
  );
};

// 탭한 곳에 잠깐 뜨는 표시
export const TapMarker: React.FC<{ get: () => { x: number; z: number; y: number; t: number } }> = ({ get }) => {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#10B981', transparent: true, opacity: 0, depthWrite: false }), []);
  useFrame((st) => {
    const at = get();
    const age = st.clock.elapsedTime - at.t;
    if (!ref.current) return;
    if (age < 0 || age > 0.7) {
      mat.opacity = 0;
      return;
    }
    ref.current.position.set(at.x, at.y + 0.04, at.z);
    ref.current.scale.setScalar(0.4 + age * 1.1);
    mat.opacity = 0.85 * (1 - age / 0.7);
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
      <ringGeometry args={[0.32, 0.45, 32]} />
    </mesh>
  );
};
