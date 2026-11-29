import React, { useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/*
 * 이름표·말풍선 아이콘을 3D 장면 위에 띄우는 가벼운 레이어.
 * 이름표 DOM은 앱의 React 트리에 그대로 두고, 매 프레임 3D 위치를 화면 좌표로 바꿔 옮기기만 함
 * (따로 React 루트를 만들지 않아 장면을 나갈 때 DOM 정리 오류가 나지 않음)
 */

export type AnchorFn = (out: THREE.Vector3) => boolean;

export interface LabelRegistry {
  anchors: Map<string, AnchorFn>;
  els: Map<string, HTMLDivElement>;
}

export const useLabelRegistry = (): LabelRegistry => useState<LabelRegistry>(() => ({ anchors: new Map(), els: new Map() }))[0];

/** Canvas 안 맨 마지막에 둠(카메라가 움직인 다음에 계산되도록) */
export const LabelProjector: React.FC<{ reg: LabelRegistry }> = ({ reg }) => {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    camera.updateMatrixWorld();
    reg.els.forEach((el, id) => {
      const anchor = reg.anchors.get(id);
      if (!anchor || !anchor(v)) {
        el.style.visibility = 'hidden';
        return;
      }
      v.project(camera);
      if (v.z > 1 || v.z < -1) {
        el.style.visibility = 'hidden';
        return;
      }
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.visibility = 'visible';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    });
  });
  return null;
};

export interface LabelItem {
  id: string;
  node: React.ReactNode;
}

/** Canvas 바깥(같은 컨테이너)에 둠 */
export const LabelLayer: React.FC<{ reg: LabelRegistry; items: LabelItem[] }> = ({ reg, items }) => (
  <div className="absolute inset-0 z-[15] pointer-events-none overflow-hidden" aria-hidden="true">
    {items.map((it) => (
      <div
        key={it.id}
        ref={(el) => {
          if (el) reg.els.set(it.id, el);
          else reg.els.delete(it.id);
        }}
        className="absolute left-0 top-0"
        style={{ visibility: 'hidden', willChange: 'transform' }}
      >
        {it.node}
      </div>
    ))}
  </div>
);
