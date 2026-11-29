// 3D(WebGL)를 쓸 수 있는 기기인지 한 번만 확인
export const supportsWebGL = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
})();
