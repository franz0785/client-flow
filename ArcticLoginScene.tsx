import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, Float } from '@react-three/drei';
import * as THREE from 'three';

function detectWebGl(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

class SceneErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function GoogleCssFallback() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#F8F9FA]">
      <div className="arctic-float-slow absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#4285F4]/12 border border-[#4285F4]/20" />
      <div className="arctic-float-slow absolute bottom-12 left-[14%] h-72 w-72 rounded-full bg-[#34A853]/12 border border-[#34A853]/20" />
      <div className="arctic-spin-slow absolute top-[18%] left-[18%] h-80 w-80 rounded-full border border-[#DADCE0] border-t-[#EA4335]/60" />
      <div className="arctic-spin-slow absolute top-[24%] left-[22%] h-56 w-56 rounded-full border border-[#DADCE0] border-b-[#FBBC04]/70" />
    </div>
  );
}

function createDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function GoogleParticles({ count = 90 }: { count?: number }) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, texture } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#4285F4'),
      new THREE.Color('#EA4335'),
      new THREE.Color('#FBBC04'),
      new THREE.Color('#34A853'),
    ];

    for (let i = 0; i < count; i++) {
      const r = 3.1 + ((i * 19.37) % 6.8);
      const theta = i * 2.3999632;
      const y = (((i * 7.13) % 100) / 100 - 0.5) * 8.5;
      pos[i * 3] = Math.cos(theta) * r - 1.2;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(theta) * r - 1.8;

      const pick = palette[i % palette.length];
      cols[i * 3] = pick.r;
      cols[i * 3 + 1] = pick.g;
      cols[i * 3 + 2] = pick.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return { geometry: geo, texture: createDotTexture() };
  }, [count]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      texture.dispose();
    };
  }, [geometry, texture]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.04;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        size={0.18}
        map={texture}
        vertexColors
        transparent
        opacity={0.72}
        depthWrite={false}
      />
    </points>
  );
}

function GoogleSculptureRig({
  isSoftwareGl,
  pointerRef,
}: {
  isSoftwareGl: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const rigRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    if (rigRef.current) {
      rigRef.current.rotation.y = THREE.MathUtils.damp(
        rigRef.current.rotation.y,
        pointerRef.current.x * 0.24,
        2.5,
        delta
      );
      rigRef.current.rotation.x = THREE.MathUtils.damp(
        rigRef.current.rotation.x,
        -pointerRef.current.y * 0.14,
        2.5,
        delta
      );
    }
    if (ringARef.current) ringARef.current.rotation.z += delta * 0.18;
    if (ringBRef.current) {
      ringBRef.current.rotation.x += delta * 0.15;
      ringBRef.current.rotation.y -= delta * 0.1;
    }
  });

  const softMaterial = (color: string) =>
    isSoftwareGl
      ? { color, roughness: 0.22, metalness: 0.06, transparent: true, opacity: 0.92 }
      : { color, roughness: 0.18, metalness: 0.05, clearcoat: 0.85, clearcoatRoughness: 0.12 };

  return (
    <group ref={rigRef} position={[-2.1, 0.0, 0]}>
      {/* Central Google Blue sphere + orbital rings */}
      <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.5}>
        <group>
          <mesh>
            <sphereGeometry args={[1.28, 48, 48]} />
            <meshPhysicalMaterial {...softMaterial('#4285F4')} />
          </mesh>
          <mesh ref={ringARef} rotation={[Math.PI * 0.34, 0.22, 0]}>
            <torusGeometry args={[1.95, 0.036, 18, 96]} />
            <meshStandardMaterial color="#DADCE0" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh ref={ringBRef} rotation={[-Math.PI * 0.26, -0.42, 0.25]}>
            <torusGeometry args={[2.42, 0.028, 16, 96]} />
            <meshStandardMaterial color="#BDC1C6" metalness={0.55} roughness={0.32} />
          </mesh>
        </group>
      </Float>

      {/* Google Red floating sphere */}
      <Float speed={2.0} rotationIntensity={0.3} floatIntensity={0.85}>
        <mesh position={[-2.15, 1.45, -1.0]}>
          <sphereGeometry args={[0.56, 36, 36]} />
          <meshPhysicalMaterial {...softMaterial('#EA4335')} />
        </mesh>
      </Float>

      {/* Google Yellow floating sphere */}
      <Float speed={1.7} rotationIntensity={0.25} floatIntensity={0.75}>
        <mesh position={[2.05, -1.45, -0.7]}>
          <sphereGeometry args={[0.62, 36, 36]} />
          <meshPhysicalMaterial {...softMaterial('#FBBC04')} />
        </mesh>
      </Float>

      {/* Google Green floating sphere */}
      <Float speed={1.9} rotationIntensity={0.3} floatIntensity={0.8}>
        <mesh position={[-1.95, -1.65, -1.4]}>
          <sphereGeometry args={[0.46, 36, 36]} />
          <meshPhysicalMaterial {...softMaterial('#34A853')} />
        </mesh>
      </Float>

      {/* Subtle accent shapes */}
      <Float speed={2.2} rotationIntensity={0.6} floatIntensity={0.9}>
        <mesh position={[1.85, 1.65, -1.8]} rotation={[0.4, 0.6, 0.2]}>
          <octahedronGeometry args={[0.34, 0]} />
          <meshPhysicalMaterial {...softMaterial('#34A853')} />
        </mesh>
      </Float>
      <Float speed={1.5} rotationIntensity={0.5} floatIntensity={0.65}>
        <mesh position={[3.35, 0.35, -2.6]} rotation={[0.2, 0.4, 0.1]}>
          <dodecahedronGeometry args={[0.32, 0]} />
          <meshPhysicalMaterial {...softMaterial('#4285F4')} />
        </mesh>
      </Float>
    </group>
  );
}

export function ArcticLoginScene() {
  const [env] = useState(() => detectWebGl());
  const pointerRef = useRef({ x: 0, y: 0 });
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerRef.current.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  if (!env.supported || prefersReducedMotion) {
    return <GoogleCssFallback />;
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#F8F9FA]">
      <SceneErrorBoundary fallback={<GoogleCssFallback />}>
        <Canvas
          camera={{ position: [0, 0, 7.6], fov: 44 }}
          dpr={env.isSoftwareGl ? 1 : [1, 1.75]}
          gl={{
            antialias: !env.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
        >
          <fog attach="fog" args={['#F8F9FA', 10, 24]} />
          <hemisphereLight args={['#FFFFFF', '#E8EAED', 1.4]} />
          <directionalLight position={[6, 6, 5]} intensity={1.8} color="#FFFFFF" />
          <directionalLight position={[-6, -3, 3]} intensity={0.7} color="#E8F0FE" />

          <Environment resolution={128} frames={1}>
            <Lightformer form="rect" intensity={2.2} position={[0, 8, 4]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 14, 1]} color="#FFFFFF" />
            <Lightformer form="rect" intensity={1.5} position={[-6, 3, 2]} rotation={[0, Math.PI / 2, 0]} scale={[8, 6, 1]} color="#E8F0FE" />
            <Lightformer form="rect" intensity={1.2} position={[6, -2, 3]} rotation={[0, -Math.PI / 2, 0]} scale={[6, 6, 1]} color="#F1F3F4" />
          </Environment>

          <GoogleSculptureRig isSoftwareGl={env.isSoftwareGl} pointerRef={pointerRef} />
          <GoogleParticles count={env.isSoftwareGl ? 60 : 110} />
        </Canvas>
      </SceneErrorBoundary>
    </div>
  );
}
