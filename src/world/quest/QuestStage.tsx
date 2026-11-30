import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Character, makeMotion, Motion } from '../Character';
import { Expression, Look, PLAYER_LOOK } from '../data';
import { Ball, M, SoccerBall, SoccerGoal, Tree, TrafficCone, useCanvasTexture, FONT, roundRectPath } from '../props';
import { QUEST_CAST, QuestCast, CastMember } from './questCast';
import { drawEmblem, drawEmblemBadge } from '../schoolEmblem';

/*
 * 갈등 퀘스트 대화 장면(3D). 퀘스트마다 작은 무대를 세우고
 * 나(왼쪽)와 상대(오른쪽)가 마주 보고 서서 대화함. 카메라는 말하는 쪽으로 살짝 다가감
 */

export type QuestSpeaker = 'me' | 'opponent' | 'friend' | 'both';

export interface QuestStageProps {
  questId: string;
  suit: string;
  speaker: QuestSpeaker;
  /** null이면 처음 표정 */
  result: { best: boolean } | null;
  /** 대답을 고른 순간마다 바뀌는 값(축하 동작용) */
  pulse: number;
  /** 0~1: 숨을 들이쉬면 1(가슴이 부풀고 고개가 살짝 들림) */
  breath?: number;
  onReady?: () => void;
}

const QuestStage: React.FC<QuestStageProps> = ({ questId, suit, speaker, result, pulse, breath = 0, onReady }) => {
  const cast = QUEST_CAST[questId] ?? QUEST_CAST.quest_soccer;
  const after = result ? cast.after(result.best) : null;
  const meLook = useMemo<Look>(() => ({ ...PLAYER_LOOK(suit), prop: cast.me.prop }), [suit, cast.me.prop]);
  const putsAway = !!after?.opponentPutsAway;
  const opponent = useMemo<CastMember | null>(
    () => (cast.opponent && putsAway ? { ...cast.opponent, look: { ...cast.opponent.look, prop: undefined } } : cast.opponent),
    [cast.opponent, putsAway]
  );

  return (
    <Canvas
      shadows
      flat
      dpr={[1, 1.75]}
      camera={{ fov: 30, near: 0.3, far: 80, position: [0, 3, 9] }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
      onCreated={() => requestAnimationFrame(() => onReady?.())}
    >
      <Lights set={cast.set} />
      <SetPiece cast={cast} />
      <Actor
        member={{ look: meLook, x: cast.me.x, z: cast.me.z, rot: cast.me.rot, expr: 'neutral' }}
        expr={after?.me ?? cast.me.expr ?? 'neutral'}
        cheer={!!result?.best}
        pulse={pulse}
        seed={0.2}
        breath={breath}
      />
      {opponent && <Actor member={opponent} expr={after?.opponent ?? opponent.expr} cheer={false} pulse={pulse} seed={1.3} />}
      {cast.friend && <Actor member={cast.friend} expr={after?.friend ?? cast.friend.expr} cheer={!!result?.best} pulse={pulse} seed={2.1} />}
      {cast.extras.map((e, i) => (
        <Actor key={i} member={e} expr={e.laughing && result?.best ? 'neutral' : e.expr} cheer={false} pulse={0} seed={3 + i} />
      ))}
      <CameraRig cast={cast} speaker={speaker} />
    </Canvas>
  );
};

export default QuestStage;

/* ---------- 배우 ---------- */

const Actor: React.FC<{ member: CastMember; expr: Expression; cheer: boolean; pulse: number; seed: number; breath?: number }> = ({
  member,
  expr,
  cheer,
  pulse,
  seed,
  breath = 0
}) => {
  const motion = useRef<Motion>(makeMotion());
  const group = useRef<THREE.Group>(null);
  const cheerUntil = useRef(0);
  const lastPulse = useRef(pulse);
  const pose = member.pose === 'sit' ? 'bench' : 'stand';

  useFrame((st, dt) => {
    const m = motion.current;
    m.anger = expr === 'angry' ? 0.75 : 0;
    m.breath = THREE.MathUtils.lerp(m.breath, breath, 1 - Math.exp(-Math.min(dt, 0.1) * 2.4));
    if (pulse !== lastPulse.current) {
      lastPulse.current = pulse;
      if (cheer) {
        m.hopAt = st.clock.elapsedTime;
        cheerUntil.current = st.clock.elapsedTime + 1.6;
      }
    }
    m.cheer = cheer && st.clock.elapsedTime < cheerUntil.current;
    if (group.current) group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, member.rot, 0.15);
  });

  return (
    <group ref={group} position={[member.x, 0, member.z]} rotation={[0, member.rot, 0]}>
      {pose === 'bench' && <Chair />}
      <Character look={member.look} expression={expr} pose={pose} motion={motion} seed={seed} />
    </group>
  );
};

const Chair: React.FC = () => {
  const wood = M('#C08A55', { roughness: 0.7 });
  const metal = M('#475569', { roughness: 0.5, metalness: 0.3 });
  return (
    <group position={[0, 0, -0.08]}>
      <mesh material={wood} position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.06, 0.56]} />
      </mesh>
      <mesh material={wood} position={[0, 0.95, -0.3]} castShadow>
        <boxGeometry args={[0.6, 0.36, 0.05]} />
      </mesh>
      {[
        [-0.27, -0.24],
        [0.27, -0.24],
        [-0.27, 0.24],
        [0.27, 0.24]
      ].map(([x, z], i) => (
        <mesh key={i} material={metal} position={[x, 0.24, z]}>
          <cylinderGeometry args={[0.025, 0.025, 0.48, 6]} />
        </mesh>
      ))}
    </group>
  );
};

/* ---------- 카메라 ---------- */

const CameraRig: React.FC<{ cast: QuestCast; speaker: QuestSpeaker }> = ({ cast, speaker }) => {
  const { camera, size } = useThree();
  const pos = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const first = useRef(true);
  const tmpP = useMemo(() => new THREE.Vector3(), []);
  const tmpL = useMemo(() => new THREE.Vector3(), []);

  useFrame((st, dt) => {
    const aspect = size.width / size.height;
    // 세로로 긴 화면이면 조금 더 물러나 두 사람이 다 들어오게
    const k = aspect < 1 ? 1.7 : aspect < 1.3 ? 1.25 : 1;
    let fx = cast.focus[0];
    let fz = cast.focus[1];
    let push = 0;
    const who =
      speaker === 'me'
        ? { x: cast.me.x, z: cast.me.z }
        : speaker === 'opponent' && cast.opponent
        ? cast.opponent
        : speaker === 'friend' && cast.friend
        ? cast.friend
        : null;
    if (who) {
      fx += (who.x - fx) * 0.3;
      fz += (who.z - fz) * 0.2;
      push = 0.6;
    }
    // 아주 천천히 흔들려 살아 있는 느낌
    const t = st.clock.elapsedTime;
    const sway = Math.sin(t * 0.25) * 0.18;
    tmpP.set(fx + sway, 2.35 * k, fz + (7.4 - push) * k);
    // 아래 말풍선에 발이 가리지 않게 시선을 낮춰 사람을 화면 위쪽에 둠
    tmpL.set(fx, 0.55, fz - 0.4);
    if (first.current) {
      pos.current.copy(tmpP).add(new THREE.Vector3(0, 0.6, 1.6));
      look.current.copy(tmpL);
      first.current = false;
    }
    const s = 1 - Math.exp(-Math.min(dt, 0.1) * 2.2);
    pos.current.lerp(tmpP, s);
    look.current.lerp(tmpL, s);
    camera.position.copy(pos.current);
    camera.lookAt(look.current);
  });
  return null;
};

/* ---------- 빛 ---------- */

const LIGHT: Record<string, { sky: string; ground: string; hemi: number; sun: string; sunI: number; fill?: string }> = {
  soccer: { sky: '#FFFFFF', ground: '#9BC48A', hemi: 1.6, sun: '#FFF4DC', sunI: 2.4 },
  online: { sky: '#A5B4FC', ground: '#312E81', hemi: 1.2, sun: '#E0E7FF', sunI: 1.6, fill: '#22D3EE' },
  classroom: { sky: '#FFFFFF', ground: '#E7D6BF', hemi: 1.7, sun: '#FFF1D6', sunI: 1.9 },
  corridor: { sky: '#FFFFFF', ground: '#E2DCD2', hemi: 1.7, sun: '#FFF7E6', sunI: 1.8 },
  gym: { sky: '#FFF8EE', ground: '#D9B48A', hemi: 1.6, sun: '#FFE9C7', sunI: 2.0 },
  chat: { sky: '#FFFFFF', ground: '#E7D6BF', hemi: 1.7, sun: '#FFF1D6', sunI: 1.9 }
};

const Lights: React.FC<{ set: string }> = ({ set }) => {
  const l = LIGHT[set] ?? LIGHT.soccer;
  return (
    <>
      <hemisphereLight args={[l.sky, l.ground, l.hemi]} />
      <directionalLight
        position={[-4, 9, 6]}
        intensity={l.sunI}
        color={l.sun}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
      {l.fill && <pointLight position={[2.5, 2.5, 1.5]} color={l.fill} intensity={10} distance={9} />}
      {l.fill && <pointLight position={[-2.5, 2.2, 1.5]} color="#E879F9" intensity={8} distance={9} />}
    </>
  );
};

/* ---------- 무대 ---------- */

const SetPiece: React.FC<{ cast: QuestCast }> = ({ cast }) => {
  switch (cast.set) {
    case 'soccer':
      return <SoccerSet />;
    case 'online':
      return <OnlineSet />;
    case 'classroom':
      return <ClassroomSet board={cast.board ?? ['과학 탐구 발표 D-1', '모둠별 자료 조사 확인!']} desks={cast.desks} />;
    case 'corridor':
      return <CorridorSet />;
    case 'gym':
      return <GymSet mat={cast.mat} />;
    case 'chat':
      return <ClassroomSet board={['쉬는 시간', '다음 시간: 국어']} chat />;
    default:
      return null;
  }
};

/** 바닥 원판: 무대 가장자리를 둥글게 정리해 모형처럼 보이게 */
const Floor: React.FC<{ map: THREE.Texture; r?: number; edge: string }> = ({ map, r = 7.5, edge }) => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[r, 64]} />
      <meshStandardMaterial map={map} roughness={0.95} />
    </mesh>
    <mesh position={[0, -0.18, 0]}>
      <cylinderGeometry args={[r, r - 0.15, 0.36, 64, 1, true]} />
      <meshStandardMaterial color={edge} roughness={0.9} side={THREE.DoubleSide} />
    </mesh>
  </group>
);

const SoccerSet: React.FC = () => {
  const grass = useCanvasTexture(1024, 1024, (ctx) => {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#7CC46F' : '#86CC79';
      ctx.fillRect(0, i * 64, 1024, 64);
    }
    // 잔디 얼룩
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = `rgba(${60 + Math.random() * 40},${140 + Math.random() * 50},${70 + Math.random() * 30},0.25)`;
      ctx.beginPath();
      ctx.arc(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 7;
    // 골대 앞 페널티 박스(골대는 화면 안쪽)
    ctx.strokeRect(300, 150, 424, 190);
    ctx.strokeRect(410, 150, 204, 80);
    ctx.beginPath();
    ctx.arc(512, 340, 90, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 150);
    ctx.lineTo(1024, 150);
    ctx.stroke();
  });
  return (
    <group>
      <Floor map={grass} edge="#5E9C55" />
      <SoccerGoal x={0.6} z={-4.85} rotY={-Math.PI / 2} />
      <Ball x={-1.75} z={1.15} color="#FFFFFF" r={0.16} />
      <TrafficCone x={-3.8} z={-1.6} />
      <TrafficCone x={4.2} z={-0.9} color="#FBBF24" />
      <Tree x={-5.2} z={-5.6} s={1.3} kind="round" />
      <Tree x={5.4} z={-5.2} s={1.2} kind="autumn" />
      <Tree x={-6.3} z={-2.6} s={1.0} kind="pine" />
      <Tree x={6.4} z={-2.2} s={1.05} kind="yellow" />
    </group>
  );
};

const OnlineSet: React.FC = () => {
  const grid = useCanvasTexture(1024, 1024, (ctx) => {
    const g = ctx.createRadialGradient(512, 512, 60, 512, 512, 520);
    g.addColorStop(0, '#312E81');
    g.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(34,211,238,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }
  });
  const screen = useCanvasTexture(1024, 440, (ctx) => {
    ctx.fillStyle = '#0B1026';
    ctx.fillRect(0, 0, 1024, 440);
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 8;
    roundRectPath(ctx, 8, 8, 1008, 424, 28);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F43F5E';
    ctx.font = `900 150px ${FONT}`;
    ctx.fillText('DEFEAT', 512, 200);
    ctx.fillStyle = '#C7D2FE';
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText('패배 · 3연패', 512, 280);
    ctx.fillStyle = '#22D3EE';
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText('🎧 음성 채팅 연결됨 (5명)', 512, 370);
  });
  const ring = M('#22D3EE', { emissive: '#22D3EE', emissiveIntensity: 1.4 });
  const ring2 = M('#E879F9', { emissive: '#E879F9', emissiveIntensity: 1.4 });
  const gems = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (gems.current) gems.current.children.forEach((c, i) => {
      c.rotation.y = st.clock.elapsedTime * (0.6 + i * 0.1);
      c.position.y = 2.2 + Math.sin(st.clock.elapsedTime * 1.2 + i) * 0.25 + (i % 3) * 0.6;
    });
  });
  return (
    <group>
      <Floor map={grid} edge="#4338CA" />
      {[
        [-1.05, 0.35, ring],
        [1.05, 0.1, ring2]
      ].map(([x, z, m], i) => (
        <mesh key={i} position={[x as number, 0.02, z as number]} rotation={[-Math.PI / 2, 0, 0]} material={m as THREE.Material}>
          <ringGeometry args={[0.55, 0.66, 40]} />
        </mesh>
      ))}
      <mesh position={[0, 3.0, -4.2]}>
        <planeGeometry args={[5.6, 2.4]} />
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      <group ref={gems}>
        {[
          [-4.2, -2.6, '#22D3EE'],
          [4.0, -2.2, '#E879F9'],
          [-3.0, -4.6, '#FBBF24'],
          [3.4, -4.4, '#34D399'],
          [-5.4, -0.6, '#A78BFA']
        ].map(([x, z, c], i) => (
          <mesh key={i} position={[x as number, 2.4, z as number]} material={M(c as string, { emissive: c as string, emissiveIntensity: 0.9, flatShading: true })}>
            <octahedronGeometry args={[0.28, 0]} />
          </mesh>
        ))}
      </group>
    </group>
  );
};

const woodFloor = (ctx: CanvasRenderingContext2D, base = '#E2B983') => {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 32; row++) {
    const y = row * 32;
    let x = (row % 4) * -90;
    while (x < 1024) {
      const w = 220 + ((row * 37 + x) % 90);
      const shade = 0.06 + ((row * 13 + x) % 7) * 0.012;
      ctx.fillStyle = `rgba(120,70,20,${shade})`;
      ctx.fillRect(x + 2, y + 2, w - 4, 28);
      x += w;
    }
    ctx.fillStyle = 'rgba(110,60,20,0.25)';
    ctx.fillRect(0, y, 1024, 2);
  }
};

const Desk: React.FC<{ x: number; z: number; rot?: number; stuff?: boolean }> = ({ x, z, rot = 0, stuff }) => {
  const top = M('#D9A86C', { roughness: 0.6 });
  const metal = M('#64748B', { roughness: 0.5, metalness: 0.3 });
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh material={top} position={[0, 0.92, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.06, 0.72]} />
      </mesh>
      <mesh material={metal} position={[0, 0.72, -0.05]}>
        <boxGeometry args={[1.0, 0.24, 0.5]} />
      </mesh>
      {[
        [-0.5, -0.3],
        [0.5, -0.3],
        [-0.5, 0.3],
        [0.5, 0.3]
      ].map(([lx, lz], i) => (
        <mesh key={i} material={metal} position={[lx, 0.45, lz]}>
          <cylinderGeometry args={[0.025, 0.025, 0.9, 6]} />
        </mesh>
      ))}
      {stuff && (
        <>
          <mesh material={M('#FFFFFF')} position={[-0.2, 0.96, 0.05]} rotation={[0, 0.3, 0]}>
            <boxGeometry args={[0.32, 0.02, 0.44]} />
          </mesh>
          <mesh material={M('#2563EB')} position={[0.28, 0.99, -0.05]} rotation={[0, -0.2, 0]} castShadow>
            <boxGeometry args={[0.26, 0.08, 0.36]} />
          </mesh>
        </>
      )}
    </group>
  );
};

const BackWall: React.FC<{ z: number; color: string; trim: string; h?: number; w?: number }> = ({ z, color, trim, h = 4.4, w = 16 }) => (
  <group>
    <mesh position={[0, h / 2, z]} receiveShadow>
      <boxGeometry args={[w, h, 0.2]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
    <mesh position={[0, 0.5, z + 0.11]}>
      <boxGeometry args={[w, 1.0, 0.04]} />
      <meshStandardMaterial color={trim} roughness={0.8} />
    </mesh>
  </group>
);

const ClassroomSet: React.FC<{ board: [string, string]; chat?: boolean; desks?: QuestCast['desks'] }> = ({ board, chat, desks }) => {
  const floor = useCanvasTexture(1024, 1024, (ctx) => woodFloor(ctx, '#E8C391'));
  const boardTex = useCanvasTexture(1024, 400, (ctx) => {
    ctx.fillStyle = '#24533F';
    ctx.fillRect(0, 0, 1024, 400);
    ctx.strokeStyle = '#B7793C';
    ctx.lineWidth = 22;
    ctx.strokeRect(0, 0, 1024, 400);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    ctx.font = `800 84px ${FONT}`;
    ctx.fillText(board[0], 512, 170);
    ctx.font = `600 54px ${FONT}`;
    ctx.fillStyle = 'rgba(253,230,138,0.92)';
    ctx.fillText(board[1], 512, 280);
  }, [board[0], board[1]]);
  const glass = M('#BFE3F5', { emissive: '#DDF2FB', emissiveIntensity: 0.35, roughness: 0.2 });
  return (
    <group>
      <Floor map={floor} edge="#B98A57" />
      <BackWall z={-3.6} color="#F6EFE4" trim="#9CC9B4" />
      <mesh position={[0.2, 2.35, -3.48]}>
        <planeGeometry args={[4.2, 1.64]} />
        <meshStandardMaterial map={boardTex} roughness={0.8} />
      </mesh>
      {[-5.2, 4.6].map((x) => (
        <group key={x} position={[x, 2.35, -3.47]}>
          <mesh material={M('#FFFFFF')}>
            <boxGeometry args={[1.9, 1.7, 0.05]} />
          </mesh>
          <mesh material={glass} position={[0, 0, 0.03]}>
            <planeGeometry args={[1.7, 1.5]} />
          </mesh>
          <mesh material={M('#FFFFFF')} position={[0, 0, 0.05]}>
            <boxGeometry args={[0.05, 1.5, 0.02]} />
          </mesh>
        </group>
      ))}
      {desks ? (
        desks.map((d, i) => <Desk key={i} x={d.x} z={d.z} rot={d.rot} stuff={d.stuff} />)
      ) : !chat ? (
        <>
          <Desk x={0.75} z={-1.05} stuff />
          <Desk x={1.9} z={-1.05} />
          <Desk x={-3.3} z={-1.75} rot={0.4} />
        </>
      ) : (
        <>
          <Desk x={1.55} z={-1.55} rot={-0.5} />
          <Desk x={-2.6} z={-1.5} rot={0.3} stuff />
        </>
      )}
    </group>
  );
};

const CorridorSet: React.FC = () => {
  const floor = useCanvasTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = '#E7E2DA';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        ctx.fillStyle = (i + j) % 2 ? 'rgba(160,150,135,0.10)' : 'rgba(255,255,255,0.25)';
        ctx.fillRect(i * 128, j * 128, 128, 128);
      }
    ctx.strokeStyle = 'rgba(140,130,115,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 1024; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }
  });
  const poster = useCanvasTexture(400, 560, (ctx) => {
    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(0, 0, 400, 560);
    ctx.fillStyle = '#10B981';
    ctx.fillRect(0, 0, 400, 130);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = `900 56px ${FONT}`;
    ctx.fillText('어울림', 200, 88);
    ctx.fillStyle = '#065F46';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('장난도', 200, 240);
    ctx.fillText('상대가 싫으면', 200, 300);
    ctx.fillStyle = '#E11D48';
    ctx.fillText('멈춰!', 200, 380);
    drawEmblem(ctx, 122, 490, 40);
    ctx.fillStyle = '#64748B';
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText('영천중학교', 216, 500);
  });
  const plaque = useCanvasTexture(256, 96, (ctx) => {
    ctx.fillStyle = '#1F2937';
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText('1 - 3', 128, 68);
  });
  const locker = M('#7C93B0', { roughness: 0.5, metalness: 0.15 });
  const lockerDark = M('#5E7595', { roughness: 0.5 });
  return (
    <group>
      <Floor map={floor} edge="#A8A096" />
      <BackWall z={-3.2} color="#F5EFE3" trim="#CFC6B8" />
      {/* 사물함 줄 */}
      {Array.from({ length: 9 }, (_, i) => -5.6 + i * 0.75).map((x) => (
        <group key={x} position={[x, 0.85, -2.98]}>
          <mesh material={locker} castShadow>
            <boxGeometry args={[0.72, 1.7, 0.4]} />
          </mesh>
          {[0.45, 0.35, 0.25].map((y) => (
            <mesh key={y} material={lockerDark} position={[0, y, 0.205]}>
              <boxGeometry args={[0.42, 0.03, 0.01]} />
            </mesh>
          ))}
          <mesh material={M('#E2E8F0', { metalness: 0.5 })} position={[0.25, -0.05, 0.21]}>
            <boxGeometry args={[0.05, 0.16, 0.02]} />
          </mesh>
        </group>
      ))}
      {/* 교실 창문 */}
      {[-4.4, -1.8].map((x) => (
        <group key={x} position={[x, 2.75, -3.08]}>
          <mesh material={M('#FFFFFF')}>
            <boxGeometry args={[2.2, 1.1, 0.05]} />
          </mesh>
          <mesh material={M('#BFE3F5', { emissive: '#DDF2FB', emissiveIntensity: 0.3 })} position={[0, 0, 0.03]}>
            <planeGeometry args={[2.0, 0.92]} />
          </mesh>
        </group>
      ))}
      {/* 교실 문과 반 표지 */}
      <mesh material={M('#B07A4A', { roughness: 0.7 })} position={[2.9, 1.25, -3.05]} castShadow>
        <boxGeometry args={[1.3, 2.5, 0.08]} />
      </mesh>
      <mesh material={M('#BFE3F5', { emissive: '#DDF2FB', emissiveIntensity: 0.3 })} position={[2.9, 1.85, -3.0]}>
        <planeGeometry args={[0.8, 0.7]} />
      </mesh>
      <mesh position={[2.9, 2.85, -3.0]}>
        <planeGeometry args={[0.8, 0.3]} />
        <meshBasicMaterial map={plaque} toneMapped={false} />
      </mesh>
      <mesh position={[5.0, 2.2, -3.08]}>
        <planeGeometry args={[1.0, 1.4]} />
        <meshStandardMaterial map={poster} roughness={0.8} />
      </mesh>
    </group>
  );
};

const GymSet: React.FC<{ mat?: boolean }> = ({ mat }) => {
  const floor = useCanvasTexture(1024, 1024, (ctx) => {
    woodFloor(ctx);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.lineTo(1024, 470);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(512, 470, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(16,185,129,0.85)';
    ctx.strokeRect(120, 160, 784, 640);
  });
  const sign = useCanvasTexture(1024, 220, (ctx) => {
    ctx.fillStyle = '#1F2B5E';
    roundRectPath(ctx, 0, 0, 1024, 220, 40);
    ctx.fill();
    drawEmblemBadge(ctx, 120, 110, 72);
    drawEmblemBadge(ctx, 904, 110, 72);
    ctx.fillStyle = '#FBBF24';
    ctx.textAlign = 'center';
    ctx.font = `900 110px ${FONT}`;
    ctx.fillText('탁 마 관', 512, 128);
    ctx.fillStyle = '#C7D2FE';
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText('영천중학교', 512, 192);
  });
  // 왼쪽 뒤에 세운 세로 배너: 벽 간판이 화면 위로 잘려도 체육관 이름이 보이게
  const stand = useCanvasTexture(256, 640, (ctx) => {
    ctx.fillStyle = '#1F2B5E';
    roundRectPath(ctx, 0, 0, 256, 640, 22);
    ctx.fill();
    ctx.fillStyle = '#10B981';
    ctx.fillRect(0, 122, 256, 10);
    drawEmblemBadge(ctx, 128, 50, 32);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E0E7FF';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('영천중학교', 128, 102);
    ctx.fillStyle = '#FBBF24';
    ctx.font = `900 124px ${FONT}`;
    ['탁', '마', '관'].forEach((c, i) => ctx.fillText(c, 128, 210 + i * 140));
    ctx.fillStyle = '#C7D2FE';
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText('어울림 한마당', 128, 600);
  });
  const pole = M('#CBD5E1', { metalness: 0.3, roughness: 0.4 });
  return (
    <group>
      <Floor map={floor} edge="#B8875A" />
      {mat && (
        <group position={[0.05, 0, 0.3]}>
          {[
            [-0.95, '#3B82C4'],
            [0.95, '#2E9E6A']
          ].map(([x, c]) => (
            <mesh key={x as number} material={M(c as string, { roughness: 0.8 })} position={[x as number, 0.03, 0]} receiveShadow>
              <boxGeometry args={[1.86, 0.06, 2.1]} />
            </mesh>
          ))}
        </group>
      )}
      <group position={[-3.5, 0, -3.5]} rotation={[0, 0.38, 0]}>
        <mesh position={[0, 1.2, 0]} castShadow>
          <planeGeometry args={[0.8, 2.0]} />
          <meshBasicMaterial map={stand} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        {[-0.43, 0.43].map((x) => (
          <mesh key={x} material={pole} position={[x, 1.15, -0.01]}>
            <cylinderGeometry args={[0.025, 0.025, 2.3, 8]} />
          </mesh>
        ))}
        <mesh material={pole} position={[0, 0.03, 0]}>
          <boxGeometry args={[1.1, 0.06, 0.4]} />
        </mesh>
      </group>
      <BackWall z={-4.6} color="#EFE6D8" trim="#3F8F6B" h={5} />
      <mesh position={[0, 3.6, -4.48]}>
        <planeGeometry args={[3.6, 0.78]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
      {[-5.5, -3, 3, 5.5].map((x) => (
        <mesh key={x} material={M('#D9CFC0')} position={[x, 2.5, -4.4]}>
          <boxGeometry args={[0.4, 5, 0.3]} />
        </mesh>
      ))}
      {/* 체육 시간 축구 팀 나누기: 축구공 */}
      <SoccerBall x={-2.6} z={-1.2} />
      <SoccerBall x={3.4} z={0.9} />
      <SoccerBall x={-3.5} z={0.6} r={0.18} />
      <TrafficCone x={-5.2} z={-2.2} />
      <TrafficCone x={5.6} z={-1.4} color="#10B981" />
    </group>
  );
};
