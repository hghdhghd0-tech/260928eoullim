import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Ball, Beacon, DioramaBase, FONT, Hoop, M, roundRectPath, SoccerBall, TrafficCone, useCanvasTexture } from '../props';
import { drawEmblem, drawEmblemBadge } from '../schoolEmblem';

/*
 * 실내 체육관 (앞쪽 벽을 걷어 낸 단면 모형)
 * 나무 바닥 + 농구 코트 선, 양쪽 이동식 농구대, 뒤쪽 무대(시상대), 오른쪽 2층 관람석,
 * 왼쪽 앞 매트(숨 고르기 자리), 오른쪽 앞 탁구대, 콘, 공 바구니
 */

const W = 28;
const D = 18;
const PX = 56;
const X = (x: number) => (x + W / 2) * PX;
const Z = (z: number) => (z + D / 2) * PX;

const drawFloor = (ctx: CanvasRenderingContext2D) => {
  // 나무 마루
  ctx.fillStyle = '#E2B47E';
  ctx.fillRect(0, 0, W * PX, D * PX);
  const plank = 0.28 * PX;
  for (let row = 0; row * plank < D * PX; row++) {
    const y = row * plank;
    const shade = ((row * 37) % 7) / 7;
    ctx.fillStyle = `rgba(${shade > 0.5 ? '255,240,210' : '150,95,40'},${0.06 + (shade % 0.3) * 0.12})`;
    ctx.fillRect(0, y, W * PX, plank);
    ctx.fillStyle = 'rgba(120,75,35,0.18)';
    ctx.fillRect(0, y, W * PX, 1.2);
    let x = ((row * 131) % 5) * 0.9 * PX;
    while (x < W * PX) {
      ctx.fillRect(x, y, 1.2, plank);
      x += (3.2 + ((row * 17 + x) % 3)) * PX;
    }
  }

  // 배구 코트(노랑), 배드민턴(초록)
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#E3A21A';
  ctx.strokeRect(X(-9), Z(-3.2), 18 * PX, 10 * PX);
  ctx.strokeStyle = '#2E9E5E';
  [-6.6, 6.6].forEach((cx) => {
    ctx.strokeRect(X(cx - 3), Z(-1.4), 6 * PX, 6.4 * PX);
    ctx.beginPath();
    ctx.moveTo(X(cx), Z(-1.4));
    ctx.lineTo(X(cx), Z(5));
    ctx.stroke();
  });

  // 농구 코트(흰 선)
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  const cz = 1.6;
  ctx.strokeRect(X(-12.6), Z(cz - 6.6), 25.2 * PX, 13.2 * PX);
  ctx.beginPath();
  ctx.moveTo(X(0), Z(cz - 6.6));
  ctx.lineTo(X(0), Z(cz + 6.6));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(0), Z(cz), 1.8 * PX, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(159,43,58,0.16)';
  ctx.fill();
  ctx.stroke();
  // 가운데 원 안 교표 + 체육관 이름(코트 로고처럼)
  drawEmblem(ctx, X(0), Z(cz) - 0.78 * PX, 1.05 * PX, 'rgba(60,68,200,0.8)');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(159,43,58,0.8)';
  ctx.font = `900 ${0.64 * PX}px ${FONT}`;
  ctx.fillText('탁마관', X(0), Z(cz) + 0.24 * PX);
  ctx.fillStyle = 'rgba(159,43,58,0.62)';
  ctx.font = `800 ${0.27 * PX}px ${FONT}`;
  ctx.fillText('영천중학교', X(0), Z(cz) + 0.86 * PX);
  [-1, 1].forEach((s) => {
    const edge = s * 12.6;
    const ft = s * 8.0;
    ctx.fillStyle = 'rgba(196,74,58,0.55)';
    ctx.fillRect(Math.min(X(edge), X(ft)), Z(cz - 2.4), Math.abs(X(edge) - X(ft)), 4.8 * PX);
    ctx.strokeRect(Math.min(X(edge), X(ft)), Z(cz - 2.4), Math.abs(X(edge) - X(ft)), 4.8 * PX);
    ctx.beginPath();
    ctx.arc(X(ft), Z(cz), 1.8 * PX, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    const hx = s * 11.6;
    if (s < 0) ctx.arc(X(hx), Z(cz), 6.2 * PX, -Math.PI * 0.42, Math.PI * 0.42);
    else ctx.arc(X(hx), Z(cz), 6.2 * PX, Math.PI * 0.58, Math.PI * 1.42);
    ctx.stroke();
  });
};

const Walls: React.FC = () => {
  const banner = useCanvasTexture(1024, 112, (ctx) => {
    ctx.fillStyle = '#9F2B3A';
    ctx.fillRect(0, 0, 1024, 112);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 8, 1024, 4);
    ctx.fillRect(0, 100, 1024, 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FDE68A';
    ctx.font = `900 74px ${FONT}`;
    ctx.fillText('탁 마 관', 512, 60);
    drawEmblemBadge(ctx, 62, 56, 40);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 36px ${FONT}`;
    ctx.fillText('영천중학교', 200, 60);
    ctx.fillText('어울림 한마당', 854, 60);
  });
  const screen = useCanvasTexture(512, 300, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 512, 300);
    ctx.fillStyle = '#10B981';
    ctx.font = `900 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('나도 지키고', 256, 118);
    ctx.fillText('관계도 지키는', 256, 190);
    ctx.fillStyle = '#334155';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('어울림 시상식', 256, 50);
  });
  const exitSign = useCanvasTexture(256, 96, (ctx) => {
    ctx.fillStyle = '#16A34A';
    roundRectPath(ctx, 0, 0, 256, 96, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 46px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('운동장 →', 128, 52);
  });
  const cream = M('#F2E6D3');
  const green = M('#8DBF98');
  const navy = M('#33415C');
  const wallH = 7.2;
  return (
    <group>
      {/* 뒷벽 */}
      <mesh material={cream} position={[0, wallH / 2, -9.15]} receiveShadow>
        <boxGeometry args={[W + 0.6, wallH, 0.3]} />
      </mesh>
      {/* 양쪽 벽 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={cream} position={[s * 14.15, wallH / 2, 0]} receiveShadow>
            <boxGeometry args={[0.3, wallH, D + 0.3]} />
          </mesh>
          <mesh material={green} position={[s * 13.98, 0.7, 0]}>
            <boxGeometry args={[0.06, 1.4, D]} />
          </mesh>
          {[-6.8, -2.3, 2.2, 6.7].map((z) => (
            <mesh key={z} material={M('#CFE7EF', { emissive: '#CFE7EF', emissiveIntensity: 0.35, roughness: 0.2 })} position={[s * 13.96, 5.6, z]}>
              <boxGeometry args={[0.06, 1.5, 3.2]} />
            </mesh>
          ))}
          {[-9, -4.5, 0, 4.5, 9].map((z) => (
            <mesh key={z} material={M('#FBF7F0')} position={[s * 13.85, wallH / 2, z]} castShadow>
              <boxGeometry args={[0.4, wallH, 0.5]} />
            </mesh>
          ))}
          <mesh material={navy} position={[s * 14.15, wallH + 0.12, 0]}>
            <boxGeometry args={[0.5, 0.24, D + 0.6]} />
          </mesh>
        </group>
      ))}
      <mesh material={navy} position={[0, wallH + 0.12, -9.15]}>
        <boxGeometry args={[W + 0.9, 0.24, 0.5]} />
      </mesh>
      {/* 뒷벽 높은 창 */}
      {[-11, -9, 9, 11].map((x) => (
        <mesh key={x} material={M('#CFE7EF', { emissive: '#CFE7EF', emissiveIntensity: 0.35 })} position={[x, 5.6, -8.98]}>
          <boxGeometry args={[1.4, 1.5, 0.05]} />
        </mesh>
      ))}

      {/* 무대 */}
      <mesh material={M('#8A5A3B')} position={[0, 0.55, -7.3]} castShadow receiveShadow>
        <boxGeometry args={[14, 1.1, 3.4]} />
      </mesh>
      <mesh material={M('#C99A6B')} position={[0, 1.105, -7.3]} receiveShadow>
        <boxGeometry args={[14, 0.02, 3.4]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={M('#A97650')} position={[s * 7.55, 0.27, -6.0]} castShadow>
            <boxGeometry args={[1.1, 0.54, 0.9]} />
          </mesh>
          <mesh material={M('#A97650')} position={[s * 7.55, 0.27, -6.9]} castShadow>
            <boxGeometry args={[1.1, 0.54, 0.9]} />
          </mesh>
          <mesh material={M('#7A2230')} position={[s * 6.6, 3.4, -8.4]} castShadow>
            <boxGeometry args={[1.4, 4.6, 0.25]} />
          </mesh>
          <mesh material={M('#6B4A33')} position={[s * 7.35, 3.75, -5.75]} castShadow>
            <boxGeometry args={[0.5, 5.3, 0.5]} />
          </mesh>
          <mesh material={M('#1F2937')} position={[s * 7.35, 5.2, -5.4]}>
            <boxGeometry args={[0.55, 0.8, 0.3]} />
          </mesh>
        </group>
      ))}
      <mesh material={M('#9F2B3A')} position={[0, 6.15, -5.75]} castShadow>
        <boxGeometry args={[15.2, 0.9, 0.3]} />
      </mesh>
      <mesh position={[0, 6.15, -5.58]}>
        <planeGeometry args={[7.4, 0.8]} />
        <meshBasicMaterial map={banner} />
      </mesh>
      <mesh position={[0, 3.4, -8.98]}>
        <planeGeometry args={[7.6, 3.5]} />
        <meshBasicMaterial map={screen} />
      </mesh>

      {/* 오른쪽 2층 관람석 */}
      <group>
        <mesh material={M('#D8CEBF')} position={[12.6, 4.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.8, 0.25, D - 0.6]} />
        </mesh>
        <mesh material={M('#9CA3AF', { transparent: true, opacity: 0.45 })} position={[11.25, 4.85, 0]}>
          <boxGeometry args={[0.04, 1.0, D - 0.6]} />
        </mesh>
        <mesh material={M('#475569')} position={[11.25, 5.38, 0]}>
          <boxGeometry args={[0.1, 0.08, D - 0.6]} />
        </mesh>
        {Array.from({ length: 13 }, (_, i) => -7.8 + i * 1.3).map((z) =>
          [12.1, 13.2].map((x, r) => (
            <mesh key={`${z}${x}`} material={M(r ? '#F59E0B' : '#FB923C')} position={[x, 4.55 + r * 0.25, z]} castShadow>
              <boxGeometry args={[0.6, 0.45 + r * 0.25, 0.7]} />
            </mesh>
          ))
        )}
        {[-6, -1, 4].map((z) => (
          <mesh key={z} material={M('#FBF7F0')} position={[13.4, 2.05, z]} castShadow>
            <boxGeometry args={[0.35, 4.1, 0.35]} />
          </mesh>
        ))}
      </group>

      {/* 오른쪽 벽 환풍기 */}
      {[-4, 1].map((z) => (
        <mesh key={z} material={M('#9CA3AF')} position={[13.95, 6.55, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.45, 0.45, 0.08, 16]} />
        </mesh>
      ))}

      {/* 운동장으로 나가는 문 */}
      <group position={[-13.98, 0, 7]}>
        <mesh material={M('#64748B')} position={[0.05, 1.3, 0]}>
          <boxGeometry args={[0.1, 2.6, 2.3]} />
        </mesh>
        <mesh material={M('#BFE3D6', { emissive: '#D9F99D', emissiveIntensity: 0.25, roughness: 0.2 })} position={[0.12, 1.25, -0.55]}>
          <boxGeometry args={[0.04, 2.2, 0.95]} />
        </mesh>
        <mesh material={M('#BFE3D6', { emissive: '#D9F99D', emissiveIntensity: 0.25, roughness: 0.2 })} position={[0.12, 1.25, 0.55]}>
          <boxGeometry args={[0.04, 2.2, 0.95]} />
        </mesh>
        <mesh position={[0.16, 3.0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[1.6, 0.6]} />
          <meshBasicMaterial map={exitSign} />
        </mesh>
      </group>

      {/* 벽시계 */}
      <group position={[10.5, 5.6, -8.97]}>
        <mesh material={M('#FFFFFF')} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 0.06, 24]} />
        </mesh>
        <mesh material={M('#1F2937')} position={[0, 0.12, 0.05]}>
          <boxGeometry args={[0.04, 0.3, 0.02]} />
        </mesh>
        <mesh material={M('#1F2937')} position={[0.1, 0, 0.05]}>
          <boxGeometry args={[0.24, 0.04, 0.02]} />
        </mesh>
      </group>
    </group>
  );
};

const Mats: React.FC = () => (
  <group>
    {[
      [-8.95, 3.25, '#5EC4A7'],
      [-6.65, 3.25, '#6E7CF0'],
      [-8.95, 5.35, '#6E7CF0'],
      [-6.65, 5.35, '#5EC4A7']
    ].map(([x, z, c], i) => (
      <mesh key={i} material={M(c as string, { roughness: 0.7 })} position={[x as number, 0.06, z as number]} receiveShadow castShadow>
        <boxGeometry args={[2.22, 0.12, 2.02]} />
      </mesh>
    ))}
    {/* 구석 매트 더미 */}
    {[0, 1, 2, 3].map((i) => (
      <mesh key={i} material={M(i % 2 ? '#6E7CF0' : '#5EC4A7')} position={[-12.8, 0.1 + i * 0.2, -7.6]} castShadow>
        <boxGeometry args={[1.1, 0.2, 2.0]} />
      </mesh>
    ))}
  </group>
);

const PingPong: React.FC<{ x: number; z: number }> = ({ x, z }) => (
  <group position={[x, 0, z]}>
    <mesh material={M('#3E58C9', { roughness: 0.5 })} position={[0, 0.76, 0]} castShadow receiveShadow>
      <boxGeometry args={[2.0, 0.06, 1.15]} />
    </mesh>
    <mesh material={M('#FFFFFF')} position={[0, 0.795, 0]}>
      <boxGeometry args={[2.0, 0.01, 0.03]} />
    </mesh>
    <mesh material={M('#F8FAFC', { transparent: true, opacity: 0.85 })} position={[0, 0.88, 0]}>
      <boxGeometry args={[0.03, 0.16, 1.25]} />
    </mesh>
    {[
      [-0.85, -0.45],
      [0.85, -0.45],
      [-0.85, 0.45],
      [0.85, 0.45]
    ].map(([lx, lz], i) => (
      <mesh key={i} material={M('#334155')} position={[lx, 0.37, lz]}>
        <boxGeometry args={[0.06, 0.74, 0.06]} />
      </mesh>
    ))}
  </group>
);

const BallCart: React.FC = () => (
  <group position={[12.5, 0, 7.5]}>
    {[
      [0, 0.55, -0.55, 1.6, 0.05, 0.05],
      [0, 0.55, 0.55, 1.6, 0.05, 0.05],
      [-0.78, 0.55, 0, 0.05, 0.05, 1.1],
      [0.78, 0.55, 0, 0.05, 0.05, 1.1],
      [0, 1.15, -0.55, 1.6, 0.05, 0.05],
      [0, 1.15, 0.55, 1.6, 0.05, 0.05],
      [-0.78, 1.15, 0, 0.05, 0.05, 1.1],
      [0.78, 1.15, 0, 0.05, 0.05, 1.1]
    ].map(([x, y, z, w, h, d], i) => (
      <mesh key={i} material={M('#22A35A')} position={[x, y, z]}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
    ))}
    {[
      [-0.78, -0.55],
      [0.78, -0.55],
      [-0.78, 0.55],
      [0.78, 0.55]
    ].map(([x, z], i) => (
      <mesh key={i} material={M('#22A35A')} position={[x, 0.6, z]}>
        <boxGeometry args={[0.05, 1.2, 0.05]} />
      </mesh>
    ))}
    {Array.from({ length: 10 }, (_, i) => (
      <Ball key={i} x={-0.5 + (i % 4) * 0.33} z={-0.3 + Math.floor(i / 4) * 0.3} y={0.75 + (i % 3) * 0.12} r={0.16} color={i % 3 ? '#F97316' : '#EA580C'} />
    ))}
  </group>
);

// 시상대와 트로피
const Podium: React.FC<{ final: boolean }> = ({ final }) => {
  const trophy = useRef<THREE.Group>(null);
  useFrame((st) => {
    if (trophy.current) {
      trophy.current.rotation.y = st.clock.elapsedTime * 0.8;
      trophy.current.position.y = 1.1 + 0.62 + 0.05 + Math.sin(st.clock.elapsedTime * 2) * 0.05;
    }
  });
  const gold = M('#FBBF24', { metalness: 0.6, roughness: 0.25, emissive: '#F59E0B', emissiveIntensity: 0.25 });
  return (
    <group>
      {[
        [0, 0.62, '#FBBF24'],
        [-1.0, 0.42, '#CBD5E1'],
        [1.0, 0.3, '#FDBA74']
      ].map(([x, h, c], i) => (
        <mesh key={i} material={M(c as string, { roughness: 0.5 })} position={[x as number, 1.1 + (h as number) / 2, -7.8]} castShadow>
          <boxGeometry args={[0.98, h as number, 0.9]} />
        </mesh>
      ))}
      {final && (
        <group ref={trophy} position={[0, 1.8, -7.8]}>
          <mesh material={gold} position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.16, 0.2, 0.12, 12]} />
          </mesh>
          <mesh material={gold} position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 0.22, 8]} />
          </mesh>
          <mesh material={gold} position={[0, 0.46, 0]}>
            <cylinderGeometry args={[0.22, 0.1, 0.32, 14]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={gold} position={[s * 0.24, 0.48, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.08, 0.022, 6, 12]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

// 시상대가 잠겨 있을 때 무대 앞 안내판
export const StageSign: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const tex = useCanvasTexture(512, 360, (ctx) => {
    ctx.fillStyle = '#FFFBEB';
    roundRectPath(ctx, 0, 0, 512, 360, 28);
    ctx.fill();
    ctx.fillStyle = '#B45309';
    ctx.font = `900 58px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('어울림 시상식', 256, 110);
    ctx.fillStyle = '#334155';
    ctx.font = `800 38px ${FONT}`;
    ctx.fillText('배지 4개를 모으면', 256, 205);
    ctx.fillText('무대가 열려요', 256, 260);
  });
  return (
    <group
      position={[-2.4, 0, -4.9]}
      rotation={[0, 0.15, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh material={M('#8B5E3C')} position={[0, 0.7, -0.05]} castShadow>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[1.5, 1.05, 0.06]} />
        <meshStandardMaterial attach="material-0" color="#8B5E3C" />
        <meshStandardMaterial attach="material-1" color="#8B5E3C" />
        <meshStandardMaterial attach="material-2" color="#8B5E3C" />
        <meshStandardMaterial attach="material-3" color="#8B5E3C" />
        <meshStandardMaterial attach="material-4" map={tex} />
        <meshStandardMaterial attach="material-5" color="#8B5E3C" />
      </mesh>
    </group>
  );
};

export const GymScene: React.FC<{
  beacon: { x: number; z: number; y?: number } | null;
  final: boolean;
  onGround: (x: number, z: number) => void;
  onSign: () => void;
}> = ({ beacon, final, onGround, onSign }) => {
  const floor = useCanvasTexture(W * PX, D * PX, drawFloor);
  const cones = useMemo(() => Array.from({ length: 6 }, (_, i) => ({ x: -3 + i * 1.2, z: 7.6, c: i % 2 ? '#FACC15' : '#F97316' })), []);
  return (
    <group>
      <DioramaBase w={W + 1.2} d={D + 1.2} top="#D7CBB8" layers={['#B9A88E', '#9A8870']} r={1.6} />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.005, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onGround(e.point.x, e.point.z);
        }}
      >
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={floor} roughness={0.55} />
      </mesh>
      {/* 무대 위를 눌러도 걸어갈 수 있게 */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 1.12, -7.3]}
        visible={false}
        onClick={(e) => {
          e.stopPropagation();
          onGround(e.point.x, e.point.z);
        }}
      >
        <planeGeometry args={[14, 3.4]} />
      </mesh>
      <Walls />
      <Mats />
      <Podium final={final} />
      {!final && <StageSign onClick={onSign} />}
      <Hoop x={-12.4} z={1.6} rotY={Math.PI / 2} portable pole="#2C5BD0" />
      <Hoop x={12.4} z={1.6} rotY={-Math.PI / 2} portable pole="#2C5BD0" />
      <PingPong x={7} z={4.2} />
      <PingPong x={10.6} z={4.2} />
      <BallCart />
      {cones.map((c, i) => (
        <TrafficCone key={i} x={c.x} z={c.z} color={c.c} />
      ))}
      <Ball x={3.2} z={2.6} />
      {/* 도윤이가 축구하다 들고 온 공 */}
      <SoccerBall x={-6.25} z={5.55} y={0.12 + 0.19} r={0.19} />
      <Ball x={-2.4} z={-1.2} color="#FDE047" r={0.13} />
      {beacon && <Beacon x={beacon.x} z={beacon.z} y={beacon.y ?? 0} />}
    </group>
  );
};
