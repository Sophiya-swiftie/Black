import { Component, type ReactNode } from 'react';
import LightGlobe from './LightGlobe';
import { NODES, edgeById } from '../data/topology';
// Canvas shell: camera rig, adaptive quality, restrained post-processing.

import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { EarthGlobe } from './Earth';
import { Network } from './Network';
import { OrbitLayer } from './OrbitLayer';
import { latLonToVec3 } from './geo';
import { scenarioTargets } from '../data/scenarios';
import { useBlackout } from '../state/store';

const Fx = lazy(() => import('./Fx').then((m) => ({ default: m.Fx })));

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const context = c.getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}

class RenderBoundary extends Component<{ children: ReactNode; fail: () => void }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function FirstFrame({ ready }: { ready: () => void }) {
  const sent = useRef(false);
  useFrame(() => {
    if (!sent.current) {
      sent.current = true;
      requestAnimationFrame(ready);
    }
  });
  return null;
}
export function GlobeView({trace}:{trace?:string[]}) {
  const [lite, setLite] = useState(
    () => new URLSearchParams(location.search).has('lite') || !webglAvailable(),
  );
  const [ready, setReady] = useState(false);
  const fallback = () => setLite(true);
  const labels = useRef<HTMLDivElement>(null);

  const snapshot = useBlackout((s) => s.snapshot);
  const orbit = useBlackout((s) => s.orbit);
  const failures = useBlackout((s) => s.failures);
  const layers = useBlackout((s) => s.layers);
  const view = useBlackout((s) => s.view);
  const selection = useBlackout((s) => s.selection);
  const hoverScenarioId = useBlackout((s) => s.hoverScenarioId);
  const scenarioId = useBlackout((s) => s.scenarioId);
  const projected = useBlackout((s) => s.armed !== null);
  const reducedMotion = useBlackout((s) => s.reducedMotion);
  const quality = useBlackout((s) => s.quality);
  const focus = useBlackout((s) => s.focus);
  const select = useBlackout((s) => s.select);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const [tier, setTier] = useState<'high' | 'low'>(quality === 'low' ? 'low' : 'high');

  // Hover previews the scenario's routes; the armed scenario keeps its rail
  // visible until the first failure lands. Never touches the simulation.
  const previewKey =
    (hoverScenarioId !== scenarioId ? hoverScenarioId : null) ?? (projected ? scenarioId : null);
  const previewTargets = useMemo(() => {
    if (!previewKey) return null;
    return scenarioTargets(previewKey);
  }, [previewKey]);

  useEffect(() => {
    if (quality !== 'auto') setTier(quality);
  }, [quality]);

  const low = tier === 'low';
  return (
    <div
      id="bo-gl"
      className="bo-gl"
      data-state={projected ? 'projected' : 'live'}
      aria-label="Interactive 3D globe of simulated Internet infrastructure"
    >
      {(projected || previewKey) && (
        <span className="bo-scene-mode">
          ◇ {projected ? 'Projected impact' : 'Scenario preview'}
        </span>
      )}
      <div className="places" ref={labels} aria-hidden="true" />
      {(lite || !ready) && <LightGlobe trace={trace} interact={fallback} />}
      {!lite && (
        <RenderBoundary fail={fallback}>
          <Canvas
            dpr={low ? 1 : Math.min(window.devicePixelRatio || 1, 2)}
            camera={{ position: [2.82, 1.04, -1.47], fov: 42, near: 0.1, far: 60 }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl, raycaster }) => {
              (raycaster.params as unknown as { Line: { threshold: number } }).Line = {
                threshold: 0.018,
              };
              gl.domElement.addEventListener('webglcontextlost', fallback, { once: true });
              gl.setClearColor('#060e20', 1);
            }}
            onPointerMissed={() => select(null)}
          >
            <Suspense fallback={null}>
              <Landmarks container={labels} />
              <CameraRig focus={focus} reducedMotion={reducedMotion} />
              <ambientLight intensity={0.4} />
              <EarthGlobe />
              <FirstFrame ready={() => setReady(true)} />
              <Network trace={trace}
                snapshot={snapshot}
                failures={failures}
                layers={layers}
                selection={selection}
                reducedMotion={reducedMotion}
                onSelect={select}
                hoverEdge={hoverEdge}
                onHoverEdge={setHoverEdge}
                previewEdges={previewTargets?.edges ?? null}
                previewNodes={previewTargets?.nodes ?? null}
                projected={projected}
                dimmed={view === 'orbit'}
              />
              <OrbitLayer
                orbit={orbit}
                reducedMotion={reducedMotion}
                view={view}
                projected={projected}
              />
              {!low && !reducedMotion && (
                <Stars
                  radius={40}
                  depth={12}
                  count={1400}
                  factor={2.2}
                  saturation={0}
                  fade
                  speed={0.4}
                />
              )}
              {!low && (
                <Suspense fallback={null}>
                  <Fx />
                </Suspense>
              )}
              {quality === 'auto' && <QualityProbe onDecide={setTier} />}
            </Suspense>
          </Canvas>
        </RenderBoundary>
      )}
    </div>
  );
}

function CameraRig({
  focus,
  reducedMotion,
}: {
  focus: { lon: number; lat: number; nonce: number } | null;
  reducedMotion: boolean;
}) {
  const controls = useRef<OrbitControlsImpl>(null!);
  const { camera } = useThree();
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; k: number } | null>(null);
  const [interacted, setInteracted] = useState(false);
  const seenNonce = useRef(0);

  useEffect(() => {
    if (!focus || focus.nonce === seenNonce.current) return;
    seenNonce.current = focus.nonce;
    const dest = latLonToVec3(focus.lat, focus.lon, 3.15);
    setInteracted(true);
    if (reducedMotion) {
      camera.position.copy(dest);
      controls.current?.update();
    } else {
      anim.current = { from: camera.position.clone(), to: dest, k: 0 };
    }
  }, [focus, reducedMotion, camera]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    if (anim.current) {
      anim.current.k = Math.min(1, anim.current.k + dt / 1.1);
      const e = 1 - Math.pow(1 - anim.current.k, 3);
      camera.position
        .lerpVectors(anim.current.from, anim.current.to, e)
        .setLength(THREE.MathUtils.lerp(anim.current.from.length(), anim.current.to.length(), e));
      if (anim.current.k >= 1) anim.current = null;
    }
    c.autoRotate = !reducedMotion && !interacted && !anim.current;
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={1.7}
      maxDistance={5.2}
      rotateSpeed={0.55}
      autoRotateSpeed={reducedMotion ? 0 : 0.5}
      onStart={() => {
        setInteracted(true);
        anim.current = null;
      }}
    />
  );
}

/** FPS probe: drop to the low tier if the GPU can't hold up. */
function QualityProbe({ onDecide }: { onDecide: (t: 'high' | 'low') => void }) {
  const frames = useRef(0);
  const acc = useRef(0);
  const done = useRef(false);
  useFrame((_, dt) => {
    if (done.current) return;
    frames.current++;
    acc.current += dt;
    if (frames.current >= 150) {
      done.current = true;
      const fps = frames.current / acc.current;
      onDecide(fps < 38 ? 'low' : 'high');
    }
  });
  return null;
}

function Landmarks({ container }: { container: React.RefObject<HTMLDivElement | null> }) {
  const selection = useBlackout((s) => s.selection);
  const latest = useBlackout(
    (state) => state.failures.filter((f) => f.at <= state.simT).at(-1)?.id,
  );
  const marks = useMemo(() => {
    const route = edgeById(selection?.id ?? latest ?? '');
    const ids = [
      selection?.id ?? latest,
      route?.from,
      route?.to,
      'london',
      'mumbai',
      'lagos',
      'nairobi',
      'dubai',
      'capetown',
      'newyork',
      'saopaulo',
      'seattle',
      'mexico',
      'santiago',
      'singapore',
      'tokyo',
      'sydney',
      'perth',
      'cairo',
      'delhi',
      'fortaleza',
      'chicago',
      'lima',
      'auckland',
    ];
    return [...new Set(ids)].flatMap((id) => {
      const n = NODES.find((v) => v.id === id);
      if (!n) return [];
      const label = document.createElement('span');
      label.textContent = n.label.split(' · ')[0].replace(/ (Landing|Exchange|Hub)$/, '');
      return [{ label, point: latLonToVec3(n.lat, n.lon) }];
    });
  }, [selection, latest]);
  useEffect(() => {
    const root = container.current;
    if (!root || !root.closest('.world')) return;
    root.replaceChildren(...marks.map((m) => m.label));
    return () => root.replaceChildren();
  }, [container, marks]);
  useFrame(({ camera, size }) => {
    if (!container.current?.childElementCount) return;
    const visible: { x: number; y: number }[] = [];
    const max = size.width < 550 ? 4 : 7;
    for (const { label, point } of marks) {
      const pos = point.clone().project(camera);
      const x = ((pos.x + 1) * size.width) / 2,
        y = ((1 - pos.y) * size.height) / 2;
      const show =
        point.dot(camera.position) > 1.2 &&
        x > 50 &&
        x < size.width - 50 &&
        y > 34 &&
        y < size.height - 38 &&
        visible.length < max &&
        !visible.some((m) => Math.abs(x - m.x) < 100 && Math.abs(y - m.y) < 52);
      label.hidden = !show;
      if (show) {
        label.style.transform =
          'translate(' + Math.round(x) + 'px,' + Math.round(y + 9) + 'px) translateX(-50%)';
        visible.push({ x, y });
      }
    }
  });
  return null;
}
