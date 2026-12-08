"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function Hero3DCanvas({ className }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isSmallMobile =
      typeof window !== "undefined" && window.innerWidth < 640;

    if (prefersReduced || isSmallMobile) {
      container.innerHTML =
        '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;"><div style="width:132px;height:132px;border-radius:9999px;background:radial-gradient(circle at 35% 35%, rgba(45,212,191,0.35), rgba(13,148,136,0.12) 60%, transparent 75%);border:1px dashed rgba(20,184,166,0.45);"></div></div>';
      return;
    }

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 5.2;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Core wireframe icosahedron in FETA Teal
    const icoGeo = new THREE.IcosahedronGeometry(1.45, 1);
    const icoMat = new THREE.MeshStandardMaterial({
      color: 0x0d9488,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });
    const icosahedron = new THREE.Mesh(icoGeo, icoMat);
    scene.add(icosahedron);

    // Inner glowing core
    const coreGeo = new THREE.OctahedronGeometry(0.82, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      roughness: 0.25,
      metalness: 0.6,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    scene.add(core);

    // Orbiting particles
    const particleCount = 140;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const radius = 2.05 + (Math.random() - 0.5) * 0.55;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 1.1;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x2dd4bf,
      size: 0.055,
      transparent: true,
      opacity: 0.85,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Lights
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);
    const point = new THREE.PointLight(0x14b8a6, 2.2);
    point.position.set(3, 3, 4);
    scene.add(point);

    let mouseX = 0;
    let mouseY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.7;
      mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.7;
    };
    container.addEventListener("pointermove", onPointerMove);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      icosahedron.rotation.y += 0.0045;
      icosahedron.rotation.x += 0.002;
      core.rotation.y -= 0.007;
      core.rotation.z += 0.004;
      particles.rotation.y += 0.003;

      scene.rotation.y += (mouseX - scene.rotation.y) * 0.05;
      scene.rotation.x += (mouseY - scene.rotation.x) * 0.05;

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("pointermove", onPointerMove);
      icoGeo.dispose();
      icoMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={className}
      aria-label="Interactive 3D FETA Academy Geometry"
    />
  );
}
