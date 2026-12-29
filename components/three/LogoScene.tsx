"use client";

import { useEffect, useRef, useState } from "react";
import { LOGO_PIECES } from "@/lib/logo-geometry";

/**
 * Real-time 3D version of the ZERLAY mark. The two solid pieces of the logo are
 * extruded, lit and slide together on load ("zero delay"), then float and follow
 * the pointer. three.js is loaded lazily so it never blocks first paint.
 */
/** onDark: the logo sits on a dark panel in both themes, so it always uses its light (porcelain) colours. */
export function LogoScene({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        return; // No WebGL: the static logo fallback stays visible.
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
      camera.position.set(0, 0, 6.2);

      // Lights: violet key from the left, cool blue rim from the right
      const purple = new THREE.PointLight(0x9fb2d3, 34, 12);
      purple.position.set(-2.6, 1.2, 2.4);
      const blue = new THREE.PointLight(0x60a5fa, 14, 12);
      blue.position.set(2.8, -1.4, 1.8);
      const pink = new THREE.PointLight(0xb9afcf, 8, 10);
      pink.position.set(0.6, -2.4, -1.5);
      scene.add(purple, blue, pink, new THREE.AmbientLight(0xffffff, 0.15));

      const material = new THREE.MeshPhysicalMaterial({
        color: 0xeef1f7,
        metalness: 0.2,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        sheen: 0.4,
        sheenColor: new THREE.Color(0xb7c6e0),
      });

      const group = new THREE.Group();
      scene.add(group);

      const depth = 0.34;
      const meshes = LOGO_PIECES.map((pts) => {
        const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: true,
          bevelThickness: 0.045,
          bevelSize: 0.03,
          bevelSegments: 5,
          curveSegments: 1,
        });
        geo.translate(0, 0, -depth / 2);
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, material);
        group.add(m);
        return m;
      });
      // Piece 0 is the lower-left hook, piece 1 the upper-right hook
      const offsets = [new THREE.Vector3(-0.9, -0.7, -0.6), new THREE.Vector3(0.9, 0.7, 0.6)];

      // Small orbiting accents in the brand's secondary colours
      const orbit = new THREE.Group();
      scene.add(orbit);
      const accentColors = [0x9fb2d3, 0xb9afcf, 0xdce5ea, 0xe6eaf3];
      const sphereGeo = new THREE.SphereGeometry(1, 32, 32);
      const accents = accentColors.map((c, i) => {
        const s = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 1, emissive: c, emissiveIntensity: 0.18 }),
        );
        const size = [0.07, 0.055, 0.085, 0.06][i];
        s.scale.setScalar(size);
        orbit.add(s);
        return s;
      });

      // Thin orbit ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.004, 8, 160),
        new THREE.MeshBasicMaterial({ color: 0x9fb2d3, transparent: true, opacity: 0.25 }),
      );
      ring.rotation.x = Math.PI / 2.35;
      scene.add(ring);

      // Follow the page theme: a light porcelain mark on dark, a dark warm-ink mark on light.
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      const applyTheme = () => {
        const set = document.documentElement.dataset.theme;
        const light = !onDark && (set === "light" || (set !== "dark" && mq.matches));
        material.color.set(light ? 0x2c4565 : 0xeef1f7);
        material.sheenColor.set(light ? 0x4d6872 : 0xb7c6e0);
        (ring.material as import("three").MeshBasicMaterial).color.set(light ? 0x4d6872 : 0x9fb2d3);
        (ring.material as import("three").MeshBasicMaterial).opacity = light ? 0.35 : 0.25;
        if (reduced) renderFrame(10);
      };
      const themeObs = new MutationObserver(applyTheme);
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      mq.addEventListener("change", applyTheme);

      const resize = () => {
        const w = host.clientWidth || 1;
        const h = host.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // keep the mark comfortably in frame on narrow canvases
        camera.position.z = w / h < 0.9 ? 7.6 : 6.6;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
      const onPointer = (e: PointerEvent) => {
        pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
      io.observe(host);

      const clock = new THREE.Clock();
      const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
      let raf = 0;

      const renderFrame = (t: number) => {
        const assemble = reduced ? 1 : easeOut(Math.min(Math.max((t - 0.15) / 1.6, 0), 1));
        meshes.forEach((m, i) => {
          m.position.copy(offsets[i]).multiplyScalar(1 - assemble);
          m.rotation.z = (1 - assemble) * (i === 0 ? -0.35 : 0.35);
        });

        pointer.x += (pointer.tx - pointer.x) * 0.05;
        pointer.y += (pointer.ty - pointer.y) * 0.05;

        const idle = reduced ? 0 : t;
        group.rotation.y = Math.sin(idle * 0.45) * 0.42 + pointer.x * 0.35 - 0.25;
        group.rotation.x = Math.sin(idle * 0.35) * 0.08 + pointer.y * 0.2 + 0.08;
        group.position.y = Math.sin(idle * 0.9) * 0.06;

        accents.forEach((s, i) => {
          const a = idle * (0.35 + i * 0.07) + (i * Math.PI) / 2;
          const r = 1.5;
          s.position.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(Math.PI / 2 - Math.PI / 2.35) * 0.6, Math.sin(a) * r * 0.42);
        });
        ring.rotation.z = idle * 0.05;

        renderer.render(scene, camera);
      };

      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (!visible || document.hidden) return;
        renderFrame(clock.getElapsedTime());
      };

      applyTheme();
      if (reduced) {
        renderFrame(10);
      } else {
        loop();
      }
      setReady(true);

      cleanup = () => {
        cancelAnimationFrame(raf);
        themeObs.disconnect();
        mq.removeEventListener("change", applyTheme);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onPointer);
        meshes.forEach((m) => m.geometry.dispose());
        sphereGeo.dispose();
        accents.forEach((s) => (s.material as import("three").Material).dispose());
        ring.geometry.dispose();
        (ring.material as import("three").Material).dispose();
        material.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div className={`relative ${className}`}>
      {/* Static fallback shown until WebGL is ready (or if it is unavailable) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-700 ${ready ? "opacity-0" : "opacity-100"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/z-logo.svg" alt="" className="h-[52%] w-auto opacity-90 drop-shadow-[0_0_40px_rgba(159,178,211,0.6)]" />
      </div>
      <div ref={hostRef} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}
