import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const STAR_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aPhase;
  attribute float aTwinkleSpeed;
  attribute float aSparkle;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vColor = aColor;
    vSparkle = aSparkle;
    float twinkle = 0.58 + 0.42 * sin(uTime * aTwinkleSpeed + aPhase);
    vAlpha = twinkle;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (34.0 / max(-mvPosition.z, 5.5));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const STAR_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float glow = smoothstep(0.5, 0.02, dist);
    float core = smoothstep(0.2, 0.0, dist) * 0.85;

    // Subtle 4-point optical glint for brighter hero stars only
    float crossGlint = 0.0;
    if (vSparkle > 0.5) {
      float rayX = exp(-abs(uv.y) * 28.0) * smoothstep(0.48, 0.0, abs(uv.x));
      float rayY = exp(-abs(uv.x) * 28.0) * smoothstep(0.48, 0.0, abs(uv.y));
      crossGlint = (rayX + rayY) * 0.45;
    }

    float alpha = clamp((glow * 0.95 + core + crossGlint) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(vColor, alpha);
  }
`;

/**
 * Generates a soft procedural nebula cloud texture once on startup (zero frame allocations).
 */
function createNebulaTexture(innerColor, midColor, outerColor) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.38, midColor);
  grad.addColorStop(0.74, outerColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a small irregular low-poly asteroid geometry using deterministic noise
 * so geometry can be reused across asteroid instances without allocating every frame.
 */
function createAsteroidGeometry(seedOffset) {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const noise =
      0.78 +
      0.28 * Math.sin(x * 3.7 + seedOffset) * Math.cos(y * 4.1 - seedOffset) +
      0.14 * Math.sin(z * 5.3 + seedOffset * 1.7);
    pos.setXYZ(i, x * noise, y * noise, z * noise);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Interactive 3D cosmic background rendered ONLY on the FocusTube Home Screen.
 * Features noticeable layered blue atmospheric lighting, varied twinkling stars,
 * slowly floating low-poly asteroids, distant cosmic objects, and click repulsion.
 */
export function CosmicBackground() {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || typeof WebGLRenderingContext === 'undefined') return undefined;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(motionQuery?.matches);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      return undefined;
    }

    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;
    const isCompactDevice =
      width < 768 ||
      (typeof navigator !== 'undefined' &&
        typeof navigator.hardwareConcurrency === 'number' &&
        navigator.hardwareConcurrency <= 4);

    const pixelRatio = Math.min(window.devicePixelRatio || 1, isCompactDevice ? 1.5 : 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fov = 50;
    const cameraZ = 26;
    const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
    camera.position.set(0, 0, cameraZ);

    let halfH = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * cameraZ;
    let halfW = halfH * (width / height);

    // Subtle blue atmospheric lighting & cool rim fill for asteroids & distant planetoids
    const ambientLight = new THREE.AmbientLight(0x93c5fd, 1.15);
    const keyLight = new THREE.DirectionalLight(0xdbeafe, 2.05);
    keyLight.position.set(14, 16, 18);
    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 0.85);
    rimLight.position.set(-14, -10, 8);
    scene.add(ambientLight);
    scene.add(keyLight);
    scene.add(rimLight);

    // --- 1. Layered Atmospheric Cosmic Clouds (70-80% more noticeable depth) ---
    const nebulaTextures = [
      createNebulaTexture(
        'rgba(59, 130, 246, 0.30)',
        'rgba(37, 99, 235, 0.16)',
        'rgba(29, 78, 216, 0.045)'
      ),
      createNebulaTexture(
        'rgba(124, 58, 237, 0.22)',
        'rgba(91, 33, 182, 0.11)',
        'rgba(59, 130, 246, 0.035)'
      ),
    ].filter(Boolean);

    const nebulaPlanes = [];
    const nebulaGeometry = new THREE.PlaneGeometry(1, 1);
    const nebulaMaterials = [];

    const nebulaConfigs = isCompactDevice
      ? [
          { x: -5.2, y: 3.4, z: -14, scaleX: 25, scaleY: 17, tex: 0, rot: 0.2, speed: 0.035 },
          { x: 5.2, y: -3.0, z: -11, scaleX: 23, scaleY: 16, tex: 1, rot: -0.35, speed: 0.028 },
        ]
      : [
          { x: -8.0, y: 4.0, z: -15, scaleX: 30, scaleY: 20, tex: 0, rot: 0.2, speed: 0.035 },
          { x: 7.0, y: -3.4, z: -12, scaleX: 27, scaleY: 18, tex: 1, rot: -0.35, speed: 0.028 },
          { x: 1.5, y: 4.5, z: -10, scaleX: 22, scaleY: 15, tex: 0, rot: 0.55, speed: 0.042 },
          { x: -3.5, y: -4.2, z: -13, scaleX: 24, scaleY: 15, tex: 1, rot: -0.15, speed: 0.03 },
        ];

    nebulaConfigs.forEach((cfg, idx) => {
      const texture = nebulaTextures[cfg.tex % nebulaTextures.length];
      if (!texture) return;
      const mat = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.96,
      });
      nebulaMaterials.push(mat);

      const mesh = new THREE.Mesh(nebulaGeometry, mat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.scale.set(cfg.scaleX, cfg.scaleY, 1);
      mesh.rotation.z = cfg.rot;
      scene.add(mesh);

      nebulaPlanes.push({
        mesh,
        origX: cfg.x,
        origY: cfg.y,
        phase: idx * 1.7,
        speed: cfg.speed,
      });
    });

    // --- 2. Distant Cosmic Objects (ringed planetoid + distant icy moonlet) ---
    const distantSphereGeo = new THREE.SphereGeometry(1, 24, 24);
    const distantSphereMat = new THREE.MeshStandardMaterial({
      color: 0x4b638e,
      roughness: 0.78,
      metalness: 0.18,
    });
    const distantMoon = new THREE.Mesh(distantSphereGeo, distantSphereMat);
    const moonDepthScale = (cameraZ - -14) / cameraZ;
    distantMoon.position.set(
      halfW * 0.6 * moonDepthScale,
      halfH * 0.44 * moonDepthScale,
      -14
    );
    distantMoon.scale.setScalar(0.78);
    scene.add(distantMoon);

    const distantHaloGeo = new THREE.RingGeometry(1.12, 1.32, 64);
    const distantHaloMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const distantHalo = new THREE.Mesh(distantHaloGeo, distantHaloMat);
    distantHalo.position.copy(distantMoon.position);
    distantHalo.rotation.set(1.18, 0.4, 0.22);
    scene.add(distantHalo);

    const secondaryMoonMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85,
      metalness: 0.1,
    });
    const secondaryMoon = new THREE.Mesh(distantSphereGeo, secondaryMoonMat);
    const moon2Scale = (cameraZ - -16) / cameraZ;
    secondaryMoon.position.set(
      -halfW * 0.64 * moon2Scale,
      -halfH * 0.48 * moon2Scale,
      -16
    );
    secondaryMoon.scale.setScalar(0.36);
    scene.add(secondaryMoon);

    // --- 3. Highly Noticeable Multi-Depth Starfield ---
    const starCount = isCompactDevice ? 320 : 640;
    const starPositions = new Float32Array(starCount * 3);
    const starOrigins = new Float32Array(starCount * 3);
    const starVelocities = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);
    const starTwinkleSpeeds = new Float32Array(starCount);
    const starSparkles = new Float32Array(starCount);
    const starDriftRates = new Float32Array(starCount * 2);
    const starAngleJitter = new Float32Array(starCount);
    const starSpeedJitter = new Float32Array(starCount);

    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xe0f2fe),
      new THREE.Color(0xbfdbfe),
      new THREE.Color(0x93c5fd),
      new THREE.Color(0xddd6fe),
    ];

    for (let i = 0; i < starCount; i += 1) {
      const i3 = i * 3;
      const z = -13 + Math.random() * 17;
      const depthScale = (cameraZ - z) / cameraZ;
      const x = (Math.random() * 2 - 1) * halfW * depthScale * 1.16;
      const y = (Math.random() * 2 - 1) * halfH * depthScale * 1.16;

      starOrigins[i3] = x;
      starOrigins[i3 + 1] = y;
      starOrigins[i3 + 2] = z;

      starPositions[i3] = x;
      starPositions[i3 + 1] = y;
      starPositions[i3 + 2] = z;

      const color = palette[Math.floor(Math.random() * palette.length)];
      const isHeroStar = Math.random() < 0.16;
      const isCrossStar = isHeroStar && Math.random() < 0.4;
      const brightness = isHeroStar ? 0.96 + Math.random() * 0.04 : 0.78 + Math.random() * 0.22;

      starColors[i3] = color.r * brightness;
      starColors[i3 + 1] = color.g * brightness;
      starColors[i3 + 2] = color.b * brightness;

      starSizes[i] = isHeroStar ? 4.2 + Math.random() * 2.2 : 1.9 + Math.random() * 2.7;
      starSparkles[i] = isCrossStar ? 1.0 : 0.0;
      starPhases[i] = Math.random() * Math.PI * 2;
      starTwinkleSpeeds[i] = 0.65 + Math.random() * 1.6;
      starDriftRates[i * 2] = 0.09 + Math.random() * 0.16;
      starDriftRates[i * 2 + 1] = 0.08 + Math.random() * 0.15;
      starAngleJitter[i] = (Math.random() - 0.5) * 0.45;
      starSpeedJitter[i] = 0.78 + Math.random() * 0.48;
    }

    const starGeometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(starPositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    starGeometry.setAttribute('position', posAttr);
    starGeometry.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
    starGeometry.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeometry.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    starGeometry.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(starTwinkleSpeeds, 1));
    starGeometry.setAttribute('aSparkle', new THREE.BufferAttribute(starSparkles, 1));

    const starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };

    const starMaterial = new THREE.ShaderMaterial({
      uniforms: starUniforms,
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const starPoints = new THREE.Points(starGeometry, starMaterial);
    scene.add(starPoints);

    // --- 4. Small Asteroids Slowly Floating Across the Scene ---
    const asteroidGeometries = [
      createAsteroidGeometry(1.1),
      createAsteroidGeometry(2.8),
    ];
    const asteroidMaterials = [
      new THREE.MeshStandardMaterial({
        color: 0x71717a,
        roughness: 0.82,
        metalness: 0.16,
        flatShading: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.78,
        metalness: 0.22,
        flatShading: true,
      }),
    ];

    const asteroidCount = isCompactDevice ? 6 : 10;
    const asteroids = [];

    for (let i = 0; i < asteroidCount; i += 1) {
      const mesh = new THREE.Mesh(
        asteroidGeometries[i % asteroidGeometries.length],
        asteroidMaterials[i % asteroidMaterials.length]
      );
      const z = -6 + Math.random() * 8;
      const depthScale = (cameraZ - z) / cameraZ;
      const origX = (Math.random() * 2 - 1) * halfW * depthScale * 0.98;
      const origY = (Math.random() * 2 - 1) * halfH * depthScale * 0.9;
      const scale = 0.18 + Math.random() * 0.18;

      mesh.position.set(origX, origY, z);
      mesh.scale.setScalar(scale);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      scene.add(mesh);

      asteroids.push({
        mesh,
        origX,
        origY,
        origZ: z,
        vx: 0,
        vy: 0,
        mass: 1.8 + scale * 8,
        driftPhase: Math.random() * Math.PI * 2,
        travelSpeedX: (i % 2 === 0 ? 1 : -1) * (0.11 + Math.random() * 0.14),
        driftSpeedY: 0.06 + Math.random() * 0.06,
        rotX: (Math.random() - 0.5) * 0.24,
        rotY: (Math.random() - 0.5) * 0.28,
        rotBoost: 0,
      });
    }

    // --- 5. Pooled expanding circular click ripples ---
    const ripplePoolSize = 3;
    const rippleGeometry = new THREE.RingGeometry(0.92, 1.0, 64);
    const ripples = [];

    for (let i = 0; i < ripplePoolSize; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(rippleGeometry, mat);
      mesh.visible = false;
      scene.add(mesh);
      ripples.push({
        mesh,
        material: mat,
        active: false,
        x: 0,
        y: 0,
        currentRadius: 0.15,
        waveStrength: 0,
        age: 0,
        duration: 0.95,
        maxRadius: 6.5,
      });
    }

    let nextRippleIdx = 0;

    // --- 6. Click / tap radial repulsion ---
    const triggerCosmicPulse = (clientX, clientY) => {
      if (prefersReducedMotion || document.hidden) return;

      const currentW = window.innerWidth || 1;
      const currentH = window.innerHeight || 1;
      const ndcX = (clientX / currentW) * 2 - 1;
      const ndcY = -(clientY / currentH) * 2 + 1;
      const worldX = ndcX * halfW;
      const worldY = ndcY * halfH;

      const repulsionRadius = isCompactDevice ? 5.6 : 6.8;
      const maxStarImpulse = isCompactDevice ? 15 : 18;

      for (let i = 0; i < starCount; i += 1) {
        const i3 = i * 3;
        const px = starPositions[i3];
        const py = starPositions[i3 + 1];
        const pz = starPositions[i3 + 2];

        const depthScale = (cameraZ - pz) / cameraZ;
        const targetClickX = worldX * depthScale;
        const targetClickY = worldY * depthScale;

        const dx = px - targetClickX;
        const dy = py - targetClickY;
        const dist = Math.hypot(dx, dy);

        if (dist < repulsionRadius) {
          const normDist = dist / repulsionRadius;
          const falloff = Math.pow(1 - normDist, 1.35);
          const baseAngle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
          const angle = baseAngle + starAngleJitter[i];
          const impulse = maxStarImpulse * falloff * starSpeedJitter[i];

          starVelocities[i3] += Math.cos(angle) * impulse;
          starVelocities[i3 + 1] += Math.sin(angle) * impulse;
          starVelocities[i3 + 2] += (Math.random() - 0.5) * impulse * 0.22;
        }
      }

      const asteroidRadius = repulsionRadius * 1.1;
      for (let i = 0; i < asteroids.length; i += 1) {
        const ast = asteroids[i];
        const depthScale = (cameraZ - ast.origZ) / cameraZ;
        const dx = ast.mesh.position.x - worldX * depthScale;
        const dy = ast.mesh.position.y - worldY * depthScale;
        const dist = Math.hypot(dx, dy);

        if (dist < asteroidRadius) {
          const falloff = Math.pow(1 - dist / asteroidRadius, 1.4);
          const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
          const impulse = (7.5 * falloff) / ast.mass;

          ast.vx += Math.cos(angle) * impulse;
          ast.vy += Math.sin(angle) * impulse;
          ast.rotBoost = Math.min(ast.rotBoost + 1.4 * falloff, 2.2);
        }
      }

      const ripple = ripples[nextRippleIdx];
      nextRippleIdx = (nextRippleIdx + 1) % ripplePoolSize;
      ripple.active = true;
      ripple.x = worldX;
      ripple.y = worldY;
      ripple.currentRadius = 0.15;
      ripple.waveStrength = 8.0;
      ripple.age = 0;
      ripple.duration = 0.95;
      ripple.maxRadius = repulsionRadius * 0.95;
      ripple.mesh.position.set(worldX, worldY, 0.2);
      ripple.mesh.scale.setScalar(0.15);
      ripple.material.opacity = 0.42;
      ripple.mesh.visible = true;
    };

    let pointerStartX = 0;
    let pointerStartY = 0;
    let pointerActive = false;

    const handlePointerDown = (event) => {
      pointerStartX = event.clientX;
      pointerStartY = event.clientY;
      pointerActive = true;
    };

    const handlePointerUp = (event) => {
      if (!pointerActive) return;
      pointerActive = false;
      const moveDist = Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY);
      if (moveDist <= 10) {
        triggerCosmicPulse(event.clientX, event.clientY);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });

    const handleResize = () => {
      const nextW = window.innerWidth || 1280;
      const nextH = window.innerHeight || 720;
      const nextAspect = nextW / nextH;
      const nextPR = Math.min(window.devicePixelRatio || 1, isCompactDevice ? 1.5 : 2);

      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      halfH = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * cameraZ;
      halfW = halfH * nextAspect;

      starUniforms.uPixelRatio.value = nextPR;
      renderer.setPixelRatio(nextPR);
      renderer.setSize(nextW, nextH);
    };

    window.addEventListener('resize', handleResize);

    // --- 7. Animation Loop (spring + damping physics, zero frame allocations) ---
    let rafId = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const springStiffness = 3.2;
    const dampingRate = 3.6;

    const renderFrame = (now) => {
      rafId = null;
      if (document.hidden) return;

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (!prefersReducedMotion) {
        elapsed += dt;
        starUniforms.uTime.value = elapsed;

        for (let n = 0; n < nebulaPlanes.length; n += 1) {
          const neb = nebulaPlanes[n];
          neb.mesh.position.x = neb.origX + Math.sin(elapsed * neb.speed + neb.phase) * 0.9;
          neb.mesh.position.y = neb.origY + Math.cos(elapsed * neb.speed * 0.8 + neb.phase) * 0.6;
        }

        distantMoon.rotation.y += 0.04 * dt;
        distantHalo.rotation.z += 0.025 * dt;
        secondaryMoon.rotation.y -= 0.03 * dt;

        for (let r = 0; r < ripplePoolSize; r += 1) {
          const ripple = ripples[r];
          if (!ripple.active) continue;

          ripple.age += dt;
          const progress = Math.min(ripple.age / ripple.duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const currentRadius = 0.15 + eased * ripple.maxRadius;

          ripple.currentRadius = currentRadius;
          ripple.waveStrength = (1 - progress) * 8.0;
          ripple.mesh.scale.setScalar(currentRadius);
          ripple.material.opacity = 0.38 * Math.pow(1 - progress, 1.6);

          if (progress >= 1) {
            ripple.active = false;
            ripple.waveStrength = 0;
            ripple.mesh.visible = false;
            ripple.material.opacity = 0;
          }
        }

        const dampFactor = Math.exp(-dampingRate * dt);
        const rippleBandWidth = 1.15;

        for (let i = 0; i < starCount; i += 1) {
          const i3 = i * 3;
          const phase = starPhases[i];
          const driftX = Math.sin(elapsed * starDriftRates[i * 2] + phase) * 0.24;
          const driftY = Math.cos(elapsed * starDriftRates[i * 2 + 1] + phase) * 0.24;

          const targetX = starOrigins[i3] + driftX;
          const targetY = starOrigins[i3 + 1] + driftY;
          const targetZ = starOrigins[i3 + 2];

          let vx = starVelocities[i3];
          let vy = starVelocities[i3 + 1];
          let vz = starVelocities[i3 + 2];

          for (let r = 0; r < ripplePoolSize; r += 1) {
            const ripple = ripples[r];
            if (!ripple.active) continue;
            const depthScale = (cameraZ - starPositions[i3 + 2]) / cameraZ;
            const rx = starPositions[i3] - ripple.x * depthScale;
            const ry = starPositions[i3 + 1] - ripple.y * depthScale;
            const rDist = Math.hypot(rx, ry);
            const bandDist = Math.abs(rDist - ripple.currentRadius * depthScale);
            if (bandDist < rippleBandWidth && rDist > 0.01) {
              const bandFactor = 1 - bandDist / rippleBandWidth;
              const push = ripple.waveStrength * bandFactor * dt;
              vx += (rx / rDist) * push;
              vy += (ry / rDist) * push;
            }
          }

          vx += (targetX - starPositions[i3]) * springStiffness * dt;
          vy += (targetY - starPositions[i3 + 1]) * springStiffness * dt;
          vz += (targetZ - starPositions[i3 + 2]) * springStiffness * dt;

          vx *= dampFactor;
          vy *= dampFactor;
          vz *= dampFactor;

          starVelocities[i3] = vx;
          starVelocities[i3 + 1] = vy;
          starVelocities[i3 + 2] = vz;

          starPositions[i3] += vx * dt;
          starPositions[i3 + 1] += vy * dt;
          starPositions[i3 + 2] += vz * dt;
        }
        posAttr.needsUpdate = true;

        const astDamp = Math.exp(-2.8 * dt);
        for (let i = 0; i < asteroids.length; i += 1) {
          const ast = asteroids[i];
          const depthScale = (cameraZ - ast.origZ) / cameraZ;
          const wrapBoundX = halfW * depthScale * 1.15;

          ast.origX += ast.travelSpeedX * dt;
          if (ast.origX > wrapBoundX) {
            ast.origX = -wrapBoundX;
            ast.mesh.position.x = -wrapBoundX;
          } else if (ast.origX < -wrapBoundX) {
            ast.origX = wrapBoundX;
            ast.mesh.position.x = wrapBoundX;
          }

          const hoverY = Math.cos(elapsed * ast.driftSpeedY + ast.driftPhase) * 0.45;
          const targetX = ast.origX;
          const targetY = ast.origY + hoverY;

          ast.vx += (targetX - ast.mesh.position.x) * 2.1 * dt;
          ast.vy += (targetY - ast.mesh.position.y) * 2.1 * dt;

          ast.vx *= astDamp;
          ast.vy *= astDamp;

          ast.mesh.position.x += ast.vx * dt;
          ast.mesh.position.y += ast.vy * dt;

          ast.rotBoost *= Math.exp(-2.2 * dt);
          const rotFactor = 1 + ast.rotBoost;
          ast.mesh.rotation.x += ast.rotX * rotFactor * dt;
          ast.mesh.rotation.y += ast.rotY * rotFactor * dt;
        }
      }

      renderer.render(scene, camera);

      if (!prefersReducedMotion && !document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const startLoop = () => {
      if (rafId !== null || document.hidden) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleMotionChange = (event) => {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion) {
        stopLoop();
        renderer.render(scene, camera);
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery?.addEventListener?.('change', handleMotionChange);

    if (prefersReducedMotion) {
      renderer.render(scene, camera);
    } else {
      startLoop();
    }

    return () => {
      stopLoop();
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery?.removeEventListener?.('change', handleMotionChange);

      nebulaGeometry.dispose();
      nebulaMaterials.forEach((m) => m.dispose());
      nebulaTextures.forEach((t) => t.dispose());
      distantSphereGeo.dispose();
      distantSphereMat.dispose();
      secondaryMoonMat.dispose();
      distantHaloGeo.dispose();
      distantHaloMat.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
      rippleGeometry.dispose();
      ripples.forEach((r) => r.material.dispose());
      asteroidGeometries.forEach((g) => g.dispose());
      asteroidMaterials.forEach((m) => m.dispose());
      renderer.dispose();
      container.innerHTML = '';
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#04060e]"
    >
      {/* Richer deep-blue & subtle cosmic-purple atmospheric lighting */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 76% 56% at 16% 18%, rgba(37, 99, 235, 0.30) 0%, rgba(30, 64, 175, 0.12) 44%, transparent 74%), radial-gradient(ellipse 68% 52% at 84% 78%, rgba(109, 40, 217, 0.22) 0%, rgba(59, 130, 246, 0.10) 46%, transparent 76%), radial-gradient(ellipse 60% 45% at 50% 44%, rgba(56, 189, 248, 0.12) 0%, transparent 68%), radial-gradient(ellipse at top, #0d1c38 0%, #070b18 55%, #03050c 100%)',
        }}
      />

      <div ref={mountRef} className="relative w-full h-full" />

      {/* Occasional subtle shooting stars */}
      <span className="cosmic-shooting-star cosmic-shooting-star-1" />
      <span className="cosmic-shooting-star cosmic-shooting-star-2" />
    </div>
  );
}
