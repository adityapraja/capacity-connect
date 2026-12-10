'use client';

import { useEffect, useRef } from 'react';

const VERT_SRC = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  uniform vec2 u_resolution;
  uniform float u_time;

  float sdOctahedron(vec3 p, float s) {
    p = abs(p);
    return (p.x + p.y + p.z - s) * 0.57735027;
  }

  mat2 rot(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  // Matches earthy warm-paper palette (#d8cebe / #6e7a67 / #5c3822)
  vec3 hueRotateSepia(vec3 base, float phase) {
    vec3 warm = vec3(0.847, 0.808, 0.745);
    vec3 sage = vec3(0.431, 0.478, 0.404);
    vec3 mahogany = vec3(0.361, 0.220, 0.133);
    float t = 0.5 + 0.5 * sin(phase);
    return mix(mix(warm, sage, t), mahogany, 0.18 * (0.5 + 0.5 * cos(phase * 0.7)));
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
    float drift = sin(uv.x * 2.0 + u_time * 0.18) * cos(uv.y * 2.0 - u_time * 0.14);

    vec3 p1 = vec3(uv - vec2(0.48, 0.22), 0.0);
    p1.xy *= rot(u_time * 0.16);
    p1.xz *= rot(u_time * 0.12 + drift * 0.2);

    vec3 p2 = vec3(uv + vec2(0.52, 0.26), 0.0);
    p2.xy *= rot(-u_time * 0.14);
    p2.yz *= rot(u_time * 0.11);

    float pulse = 0.22 + 0.02 * sin(u_time * 0.6);
    float d1 = sdOctahedron(p1, pulse);
    float d2 = sdOctahedron(p2, pulse * 0.85);

    float ring1 = smoothstep(0.022, 0.0, abs(d1)) * 0.22;
    float ring2 = smoothstep(0.02, 0.0, abs(d2)) * 0.18;
    float fill = smoothstep(0.18, -0.08, min(d1, d2)) * 0.08;

    vec3 tint = hueRotateSepia(vec3(1.0), u_time * 0.25 + drift);
    float alpha = clamp(ring1 + ring2 + fill, 0.0, 0.28);
    gl_FragColor = vec4(tint, alpha);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function AmbientCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    let gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true });
    } catch {
      return undefined;
    }
    if (!gl) return undefined;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) return undefined;

    const program = gl.createProgram();
    if (!program) return undefined;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const timeLoc = gl.getUniformLocation(program, 'u_time');

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const start = performance.now();
    const render = now => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, (now - start) * 0.001);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      id="bg-canvas"
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}

export default AmbientCanvas;
