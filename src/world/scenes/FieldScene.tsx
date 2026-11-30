import React, { useMemo } from 'react';
import * as THREE from 'three';
import { COURT, FIELD_TREES } from '../data';
import { BadmintonCourt } from '../badminton';
import { Beacon, Bush, Cloud, DioramaBase, Flowers, FONT, Hoop, M, Rock, roundRectPath, SoccerGoal, Tree, TrafficCone, useCanvasTexture } from '../props';
import { drawEmblem, drawEmblemBadge } from '../schoolEmblem';

/*
 * 입체 운동장 (영천중학교 배치를 게임 그림체로)
 * 뒤: 붉은 벽돌 본관 + 민트 차양 스탠드 / 가운데: 붉은 트랙 흙 운동장
 * 왼쪽 위: 파란 지붕 체육관 / 왼쪽 아래: 남색 농구장 + 수석 전시대 / 오른쪽 앞: 정문, 배움터 지킴이실
 */

const W = 40;
const D = 28;
const PX = 40;

const X = (x: number) => (x + W / 2) * PX;
const Z = (z: number) => (z + D / 2) * PX;

const drawGround = (ctx: CanvasRenderingContext2D) => {
  ctx.save();
  roundRectPath(ctx, 0, 0, W * PX, D * PX, 2.4 * PX);
  ctx.clip();

  // 잔디
  ctx.fillStyle = '#A3D68C';
  ctx.fillRect(0, 0, W * PX, D * PX);
  for (let i = 0; i < 260; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 12543.123) % 1;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(60,120,60,0.08)';
    ctx.beginPath();
    ctx.arc(Math.abs(x) * W * PX, Math.abs(y) * D * PX, 10 + (i % 7) * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 본관·스탠드 앞 보도와 정문 쪽 초록 보도블록
  ctx.fillStyle = '#D9D6CC';
  ctx.fillRect(X(-8.2), Z(-10.6), (19.8 + 8.2) * PX, 3.2 * PX);
  ctx.fillStyle = '#93C7A8';
  roundRectPath(ctx, X(10.2), Z(8.2), 9.2 * PX, 5.6 * PX, 0.8 * PX);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let gx = 10.6; gx < 19.4; gx += 0.6) {
    ctx.beginPath();
    ctx.moveTo(X(gx), Z(8.2));
    ctx.lineTo(X(gx), Z(13.8));
    ctx.stroke();
  }
  // 체육관 앞마당
  ctx.fillStyle = '#D9D6CC';
  roundRectPath(ctx, X(-19.6), Z(-6.6), 10.6 * PX, 2.8 * PX, 0.6 * PX);
  ctx.fill();
  // 정문에서 운동장, 체육관으로 이어지는 흙길
  ctx.strokeStyle = '#E9D9B4';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5 * PX;
  ctx.beginPath();
  ctx.moveTo(X(14), Z(12.5));
  ctx.quadraticCurveTo(X(13), Z(9.5), X(10.5), Z(7.6));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(X(-12.2), Z(-4.6));
  ctx.quadraticCurveTo(X(-11.2), Z(-3.6), X(-10.2), Z(-3.4));
  ctx.stroke();

  // 트랙
  const cx = 3.5;
  const cz = 0.8;
  ctx.fillStyle = '#D2603F';
  roundRectPath(ctx, X(cx - 13.5), Z(cz - 6.2), 27 * PX, 12.4 * PX, 3.4 * PX);
  ctx.fill();
  // 흙 운동장
  ctx.fillStyle = '#E8D4A8';
  roundRectPath(ctx, X(cx - 12.2), Z(cz - 4.9), 24.4 * PX, 9.8 * PX, 2.2 * PX);
  ctx.fill();
  for (let i = 0; i < 160; i++) {
    const x = Math.abs((Math.sin(i * 3.17) * 9731.31) % 1);
    const y = Math.abs((Math.sin(i * 7.77) * 4521.77) % 1);
    ctx.fillStyle = i % 3 ? 'rgba(170,130,80,0.05)' : 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.arc(X(cx - 12 + x * 24), Z(cz - 4.7 + y * 9.4), 6 + (i % 5) * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // 트랙 레인
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  [0.45, 0.88].forEach((o) => {
    roundRectPath(ctx, X(cx - 12.2 - o), Z(cz - 4.9 - o), (24.4 + o * 2) * PX, (9.8 + o * 2) * PX, (2.2 + o) * PX);
    ctx.stroke();
  });
  // 출발선
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(X(10), Z(cz + 4.9));
  ctx.lineTo(X(10), Z(cz + 6.2));
  ctx.stroke();
  // 운동장 흰 선
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(X(cx), Z(cz - 4.6));
  ctx.lineTo(X(cx), Z(cz + 4.6));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(cx), Z(cz), 1.8 * PX, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(X(cx - 11.6), Z(cz - 2.4), 2.4 * PX, 4.8 * PX);
  ctx.strokeRect(X(cx + 9.2), Z(cz - 2.4), 2.4 * PX, 4.8 * PX);

  // 트랙 아래 잔디밭 배드민턴 코트
  {
    const { netX, cz, half, halfW } = COURT;
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(X(netX - half), Z(cz - halfW), half * 2 * PX, halfW * 2 * PX);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(X(netX - half), Z(cz - halfW), half * 2 * PX, halfW * 2 * PX);
    ctx.beginPath();
    [-1.3, 1.3].forEach((d) => {
      ctx.moveTo(X(netX + d), Z(cz - halfW));
      ctx.lineTo(X(netX + d), Z(cz + halfW));
    });
    ctx.moveTo(X(netX - half), Z(cz));
    ctx.lineTo(X(netX - 1.3), Z(cz));
    ctx.moveTo(X(netX + 1.3), Z(cz));
    ctx.lineTo(X(netX + half), Z(cz));
    ctx.stroke();
  }

  // 농구장(남색) + 초록 테두리
  ctx.fillStyle = '#5E9E80';
  ctx.fillRect(X(-19), Z(-4.2), 7.6 * PX, 12.8 * PX);
  ctx.fillStyle = '#2C4A7E';
  ctx.fillRect(X(-18.4), Z(-3.6), 6.3 * PX, 11.6 * PX);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(X(-18.2), Z(-3.4), 5.9 * PX, 11.2 * PX);
  ctx.beginPath();
  ctx.moveTo(X(-18.2), Z(2.2));
  ctx.lineTo(X(-12.3), Z(2.2));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(-15.25), Z(2.2), 1.0 * PX, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(X(-16.25), Z(-3.4), 2 * PX, 2.4 * PX);
  ctx.strokeRect(X(-16.25), Z(5.4), 2 * PX, 2.4 * PX);
  ctx.beginPath();
  ctx.arc(X(-15.25), Z(-2.9), 2.7 * PX, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(-15.25), Z(7.3), 2.7 * PX, 1.15 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
};

/* ---------- 건물 ---------- */

const MainBuilding: React.FC = () => {
  const x0 = -8;
  const x1 = 19.4;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const cz = -12.3;
  const h = 6.2;
  const sign = useCanvasTexture(1024, 160, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, 4, 4, 1016, 152, 30);
    ctx.fill();
    // 영천중학교 교표
    drawEmblem(ctx, 96, 80, 118);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1E3A8A';
    ctx.font = `900 104px ${FONT}`;
    ctx.fillText('영천중학교', 580, 86);
  });

  // 창문(인스턴스로 한 번에)
  const windows = useMemo(() => {
    const list: [number, number][] = [];
    for (let f = 0; f < 4; f++) {
      for (let x = x0 + 0.9; x < x1 - 0.5; x += 1.25) {
        if (x > 3.1 && x < 7.6 && f === 0) continue; // 현관
        list.push([x, 0.95 + f * 1.4]);
      }
    }
    return list;
  }, [x0, x1]);
  const winMesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.9, 0.8, 0.08);
    const mesh = new THREE.InstancedMesh(geo, M('#5F7F92', { roughness: 0.2, metalness: 0.2 }), windows.length);
    const m4 = new THREE.Matrix4();
    windows.forEach(([x, y], i) => {
      m4.makeTranslation(x, y, cz + 1.72);
      mesh.setMatrixAt(i, m4);
    });
    return mesh;
  }, [windows, cz]);
  const frameMesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(1.04, 0.94, 0.05);
    const mesh = new THREE.InstancedMesh(geo, M('#F1F5F9'), windows.length);
    const m4 = new THREE.Matrix4();
    windows.forEach(([x, y], i) => {
      m4.makeTranslation(x, y, cz + 1.69);
      mesh.setMatrixAt(i, m4);
    });
    return mesh;
  }, [windows, cz]);

  return (
    <group>
      <mesh material={M('#A6533F')} position={[cx, h / 2, cz]} castShadow receiveShadow>
        <boxGeometry args={[w, h, 3.4]} />
      </mesh>
      {/* 가운데 밝은 벽 */}
      <mesh material={M('#ECE4D6')} position={[5.4, h / 2, cz + 0.1]} castShadow>
        <boxGeometry args={[4.6, h + 0.2, 3.5]} />
      </mesh>
      {/* 층 띠 */}
      {[1.55, 2.95, 4.35, 5.75].map((y) => (
        <mesh key={y} material={M('#E5E1DA')} position={[cx, y, cz + 1.73]}>
          <boxGeometry args={[w + 0.06, 0.12, 0.06]} />
        </mesh>
      ))}
      <primitive object={frameMesh} />
      <primitive object={winMesh} />
      {/* 지붕 */}
      <mesh material={M('#C9CDD3')} position={[cx, h + 0.12, cz]} castShadow>
        <boxGeometry args={[w + 0.4, 0.25, 3.8]} />
      </mesh>
      <mesh material={M('#AEB4BC')} position={[11, h + 0.65, cz - 0.6]} castShadow>
        <boxGeometry args={[3, 0.9, 1.6]} />
      </mesh>
      {/* 현관 */}
      <mesh material={M('#1E3A8A')} position={[5.4, 1.6, cz + 2.2]} castShadow>
        <boxGeometry args={[4.4, 0.18, 1.2]} />
      </mesh>
      <mesh material={M('#7FA6BA', { roughness: 0.2 })} position={[5.4, 0.75, cz + 1.78]}>
        <boxGeometry args={[3.2, 1.5, 0.06]} />
      </mesh>
      {/* 학교 이름 */}
      <mesh position={[5.4, h + 0.95, cz + 1.2]}>
        <planeGeometry args={[6.4, 1.0]} />
        <meshBasicMaterial map={sign} transparent />
      </mesh>
    </group>
  );
};

// 민트색 줄무늬 차양 스탠드
const Stands: React.FC = () => {
  const stripes = useCanvasTexture(256, 16, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#F0FBF7' : '#7DD3BA';
      ctx.fillRect(i * 32, 0, 32, 16);
    }
  });
  const arch = useMemo(() => {
    const s = new THREE.Shape();
    const rx = 1.45;
    const ry = 0.7;
    const t = 0.07;
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI;
      const px = Math.cos(a) * (rx + t);
      const py = Math.sin(a) * (ry + t);
      if (i === 0) s.moveTo(px, py);
      else s.lineTo(px, py);
    }
    for (let i = 20; i >= 0; i--) {
      const a = (i / 20) * Math.PI;
      s.lineTo(Math.cos(a) * rx, Math.sin(a) * ry);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 4.7, bevelEnabled: false, curveSegments: 4 });
    g.rotateY(Math.PI / 2);
    return g;
  }, []);
  const segs = [-7, -1.9, 3.2, 8.3, 13.4];
  const canopyMat = useMemo(() => new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6, side: THREE.DoubleSide }), [stripes]);
  return (
    <group>
      {/* 계단식 좌석 */}
      {[
        { z: -8.45, h: 0.5 },
        { z: -9.2, h: 0.95 },
        { z: -9.95, h: 1.4 }
      ].map((st, i) => (
        <mesh key={i} material={M(i % 2 ? '#B7BCC4' : '#C8CCD2')} position={[5.5, st.h / 2, st.z]} castShadow receiveShadow>
          <boxGeometry args={[25.4, st.h, 0.78]} />
        </mesh>
      ))}
      {segs.map((x0) => (
        <group key={x0}>
          {[0.15, 4.55].map((dx) =>
            [-8.0, -10.3].map((pz) => (
              <mesh key={`${dx}${pz}`} material={M('#4B5563')} position={[x0 + dx, 1.55, pz]} castShadow>
                <cylinderGeometry args={[0.06, 0.06, 3.1, 6]} />
              </mesh>
            ))
          )}
          <mesh geometry={arch} material={canopyMat} position={[x0, 3.05, -9.15]} castShadow />
        </group>
      ))}
    </group>
  );
};

const GymBuilding: React.FC = () => {
  const cx = -14.5;
  const cz = -10.2;
  const w = 10.2;
  const d = 7.6;
  const sign = useCanvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#1E3A8A';
    roundRectPath(ctx, 0, 0, 512, 128, 24);
    ctx.fill();
    drawEmblemBadge(ctx, 66, 64, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 78px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('탁 마 관', 296, 68);
  });
  const roof = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 - 0.3, 0);
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI - (i / 24) * Math.PI;
      s.lineTo(Math.cos(a) * (w / 2 + 0.3), Math.sin(a) * 1.4);
    }
    s.lineTo(-w / 2 - 0.3, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d + 0.4, bevelEnabled: false, curveSegments: 12 });
    return g;
  }, [w, d]);
  return (
    <group>
      <mesh material={M('#EDE3D3')} position={[cx, 2.2, cz]} castShadow receiveShadow>
        <boxGeometry args={[w, 4.4, d]} />
      </mesh>
      <mesh material={M('#A6533F')} position={[cx, 0.75, cz + 0.02]} castShadow>
        <boxGeometry args={[w + 0.06, 1.5, d + 0.06]} />
      </mesh>
      {/* 파란 둥근 지붕 */}
      <mesh geometry={roof} material={M('#2F6FD6', { roughness: 0.5 })} position={[cx, 4.4, cz - d / 2 - 0.2]} castShadow />
      <mesh material={M('#1E3A8A')} position={[cx, 4.45, cz + d / 2 + 0.22]}>
        <boxGeometry args={[w + 0.7, 0.22, 0.12]} />
      </mesh>
      {/* 높은 창 */}
      {[-3.6, -1.8, 0, 1.8, 3.6].map((dx) => (
        <mesh key={dx} material={M('#7FA6BA', { roughness: 0.2 })} position={[cx + dx, 3.4, cz + d / 2 + 0.03]}>
          <boxGeometry args={[1.2, 0.8, 0.05]} />
        </mesh>
      ))}
      {/* 출입문 */}
      <group position={[-12.2, 0, cz + d / 2]}>
        <mesh material={M('#1E3A8A')} position={[0, 2.55, 0.5]} castShadow>
          <boxGeometry args={[2.8, 0.14, 1.1]} />
        </mesh>
        <mesh material={M('#475569')} position={[0, 1.2, 0.04]}>
          <boxGeometry args={[2.3, 2.4, 0.08]} />
        </mesh>
        <mesh material={M('#9CC3D3', { roughness: 0.1, emissive: '#9CC3D3', emissiveIntensity: 0.15 })} position={[-0.56, 1.25, 0.09]}>
          <boxGeometry args={[1.0, 2.1, 0.04]} />
        </mesh>
        <mesh material={M('#9CC3D3', { roughness: 0.1, emissive: '#9CC3D3', emissiveIntensity: 0.15 })} position={[0.56, 1.25, 0.09]}>
          <boxGeometry args={[1.0, 2.1, 0.04]} />
        </mesh>
        <mesh position={[0, 3.15, 0.06]}>
          <planeGeometry args={[2.6, 0.65]} />
          <meshBasicMaterial map={sign} transparent />
        </mesh>
      </group>
    </group>
  );
};

const GuardBooth: React.FC = () => {
  const sign = useCanvasTexture(512, 96, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#1E3A8A';
    ctx.font = `800 58px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('배움터 지킴이실', 256, 52);
  });
  return (
    <group position={[17.6, 0, 10.5]} rotation={[0, -0.25, 0]}>
      <mesh material={M('#D6D3CD')} position={[0, 1.0, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 2.0, 1.9]} />
      </mesh>
      <mesh material={M('#4B5563')} position={[0, 2.12, 0.15]} rotation={[0.12, 0, 0]} castShadow>
        <boxGeometry args={[2.6, 0.14, 2.4]} />
      </mesh>
      <mesh material={M('#7FA6BA', { roughness: 0.2 })} position={[0, 1.15, 0.97]}>
        <boxGeometry args={[1.6, 0.7, 0.04]} />
      </mesh>
      <mesh position={[0, 1.78, 0.97]}>
        <planeGeometry args={[1.9, 0.36]} />
        <meshBasicMaterial map={sign} />
      </mesh>
    </group>
  );
};

const GatePillar: React.FC<{ x: number; z: number }> = ({ x, z }) => (
  <group position={[x, 0, z]}>
    <mesh material={M('#C9C3B8')} position={[0, 0.7, 0]} castShadow>
      <boxGeometry args={[1.0, 1.4, 1.0]} />
    </mesh>
    <mesh material={M('#BDB6AA')} position={[0, 1.46, 0]}>
      <boxGeometry args={[1.15, 0.12, 1.15]} />
    </mesh>
    <mesh material={M('#D8D2C8')} position={[0, 1.78, 0]} castShadow>
      <sphereGeometry args={[0.38, 14, 10]} />
    </mesh>
  </group>
);

// 초록 펜스
const Fence: React.FC<{ from: [number, number]; to: [number, number]; h?: number; color?: string }> = ({ from, to, h = 1.1, color = '#2F9E5B' }) => {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const ang = Math.atan2(dz, dx);
  const n = Math.max(1, Math.round(len / 2.2));
  const meshMat = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, wireframe: true }), [color]);
  return (
    <group position={[from[0], 0, from[1]]} rotation={[0, -ang, 0]}>
      {Array.from({ length: n + 1 }, (_, i) => (
        <mesh key={i} material={M(color)} position={[(i / n) * len, h / 2, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, h, 6]} />
        </mesh>
      ))}
      <mesh material={M(color)} position={[len / 2, h, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.04, 0.04, len, 6]} />
      </mesh>
      <mesh material={meshMat} position={[len / 2, h / 2, 0]}>
        <planeGeometry args={[len, h, Math.round(len * 3), Math.round(h * 3)]} />
      </mesh>
    </group>
  );
};

// 수석 전시대
const StoneGarden: React.FC = () => (
  <group>
    {[9.5, 10.8, 12.1].map((z, r) =>
      [-10.4, -9.5, -8.6, -7.9].map((x, c) => (
        <group key={`${r}${c}`} position={[x, 0, z]}>
          <mesh material={M('#F1F0EC')} position={[0, 0.22 + r * 0.08, 0]} castShadow>
            <boxGeometry args={[0.55, 0.44 + r * 0.16, 0.5]} />
          </mesh>
          <Rock x={0} z={0} s={0.5 + ((r + c) % 3) * 0.12} color={['#4B5563', '#6B5E55', '#374151'][(r + c) % 3]} y={(0.62 + r * 0.16) / (0.5 + ((r + c) % 3) * 0.12)} />
        </group>
      ))
    )}
  </group>
);

const FlagPoles: React.FC = () => (
  <group position={[18.3, 0, 12.4]}>
    {[-0.8, 0, 0.8].map((dx, i) => (
      <group key={dx} position={[dx, 0, 0]}>
        <mesh material={M('#CBD5E1', { metalness: 0.5, roughness: 0.3 })} position={[0, 2.4, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.05, 4.8, 8]} />
        </mesh>
        <mesh material={M(['#FFFFFF', '#10B981', '#FBBF24'][i])} position={[0.36, 4.45, 0]}>
          <boxGeometry args={[0.7, 0.45, 0.02]} />
        </mesh>
      </group>
    ))}
  </group>
);

export const FieldScene: React.FC<{ beacon: { x: number; z: number } | null; onGround: (x: number, z: number) => void }> = ({ beacon, onGround }) => {
  const ground = useCanvasTexture(W * PX, D * PX, drawGround);
  return (
    <group>
      <DioramaBase w={W} d={D} top="#8DCB78" layers={['#C98B5B', '#A56E47']} />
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
        <meshStandardMaterial map={ground} roughness={0.95} transparent alphaTest={0.5} />
      </mesh>

      <MainBuilding />
      <Stands />
      <GymBuilding />
      <GuardBooth />
      <GatePillar x={12.4} z={12.9} />
      <GatePillar x={15.8} z={12.9} />
      <FlagPoles />
      <StoneGarden />

      <BadmintonCourt />
      <SoccerGoal x={-8.05} z={0.8} rotY={0} />
      <SoccerGoal x={15.05} z={0.8} rotY={Math.PI} />
      <Hoop x={-15.25} z={-3.3} rotY={0} />
      <Hoop x={-15.25} z={7.9} rotY={Math.PI} />

      <Fence from={[-19.2, -4.4]} to={[-19.2, 8.8]} h={2.6} color="#1F2937" />
      <Fence from={[-7.2, 13.2]} to={[11.8, 13.2]} />
      <Fence from={[19.5, -6.6]} to={[19.5, 9]} />

      {FIELD_TREES.map((t, i) => (
        <Tree key={i} x={t.x} z={t.z} s={t.s} kind={t.kind} />
      ))}
      <Bush x={-9} z={-5.4} s={0.9} />
      <Bush x={-19} z={-1.4} s={0.8} color="#4FAE5E" />
      <Bush x={9.4} z={9.6} s={0.7} />
      <Bush x={-6} z={11.6} s={0.8} color="#4FAE5E" />
      <Flowers x={-6.9} z={-6.9} />
      <Flowers x={8.6} z={11.4} />
      <Flowers x={-17.6} z={-5.6} colors={['#FDE047', '#FFFFFF']} />

      <TrafficCone x={1.2} z={-2.6} />
      <TrafficCone x={2.4} z={-2.6} color="#FACC15" />
      <TrafficCone x={3.6} z={-2.6} />
      {/* 볼라드 */}
      {[11.6, 11.0].map((x, i) => (
        <mesh key={i} material={M('#1E3A8A')} position={[x, 0.35, 11.2 + i * 0.6]} castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.7, 8]} />
        </mesh>
      ))}

      <Cloud x={-24} y={-2.4} z={-6} s={1.6} />
      <Cloud x={25} y={-1.6} z={4} s={1.8} speed={0.4} />
      <Cloud x={-18} y={-3.2} z={17} s={1.4} speed={0.5} />
      <Cloud x={14} y={7.5} z={-18} s={1.6} speed={0.2} />
      <Cloud x={-8} y={9} z={-20} s={1.3} speed={0.35} />

      {beacon && <Beacon x={beacon.x} z={beacon.z} />}
    </group>
  );
};
