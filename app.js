import * as THREE from "https://esm.sh/three@0.160.0";
import { PointerLockControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/PointerLockControls.js";

// --- 0. UI OVERLAY ---
const creditText = document.createElement('div');
creditText.innerHTML = "Created by Dresucas";
creditText.style.position = 'absolute';
creditText.style.bottom = '20px';
creditText.style.left = '50%';
creditText.style.transform = 'translateX(-50%)';
creditText.style.color = 'white';
creditText.style.fontFamily = 'Arial, sans-serif';
creditText.style.fontSize = '18px';
creditText.style.textShadow = '2px 2px 4px rgba(0,0,0,0.5)';
creditText.style.pointerEvents = 'none';
document.body.appendChild(creditText);

// --- 1. CORE SETUP ---
const scene = new THREE.Scene();
const skyColor = 0xcccccc; 
scene.background = new THREE.Color(skyColor); 

const fogColor = 0xddeeff; 
const defaultFog = new THREE.FogExp2(fogColor, 0.003); 
scene.fog = defaultFog;

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.far = 5000; 
camera.updateProjectionMatrix();
camera.position.y = 100;

// --- AUDIO SETUP ---
const listener = new THREE.AudioListener();
camera.add(listener);

const audioLoader = new THREE.AudioLoader();
const textureLoader = new THREE.TextureLoader(); 

const windAmbient = new THREE.Audio(listener);
const waterAmbient = new THREE.Audio(listener);
const shoreAmbient = new THREE.Audio(listener);

const SOUNDS = {
    wind: './winterOut.mp3',
    underwater: './underwater.mp3',
    shore: './lake.mp3'
};

audioLoader.load(SOUNDS.wind, (buffer) => {
    windAmbient.setBuffer(buffer);
    windAmbient.setLoop(true);
    windAmbient.setVolume(0.5);
    windAmbient.play();
});

audioLoader.load(SOUNDS.underwater, (buffer) => {
    waterAmbient.setBuffer(buffer);
    waterAmbient.setLoop(true);
    waterAmbient.setVolume(0);
    waterAmbient.play();
});

audioLoader.load(SOUNDS.shore, (buffer) => {
    shoreAmbient.setBuffer(buffer);
    shoreAmbient.setLoop(true);
    shoreAmbient.setVolume(0);
    shoreAmbient.play();
});

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

// --- 2. LIGHTING ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6); 
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffffff, 0.8); 
sunLight.position.set(50, 100, 50);
scene.add(sunLight);

// --- 3. THE WORLD ---
const hash = (x, z) => {
  const dot = x * 12.9898 + z * 78.233;
  const s = Math.sin(dot) * 43758.5453123;
  return s - Math.floor(s);
};

const noise = (x, z) => {
  const i = Math.floor(x); const f = x - i;
  const j = Math.floor(z); const g = z - j;
  const a = hash(i, j); const b = hash(i + 1, j);
  const c = hash(i, j + 1); const d = hash(i + 1, j + 1);
  const ux = f * f * (3 - 2 * f); const uz = g * g * (3 - 2 * g);
  return a * (1 - ux) + b * ux + (c - a) * uz * (1 - ux) + (d - b) * ux * uz;
};

const fbm = (x, z) => {
  let value = 0; let amp = 30; let freq = 0.02;
  for (let i = 0; i < 5; i++) {
    value += amp * noise(x * freq, z * freq);
    amp *= 0.5; freq *= 2.0;
  }
  return value;
};

const worldSize = 1000;
const segments = 200;
const floorGeometry = new THREE.PlaneGeometry(worldSize, worldSize, segments, segments);
const vertices = floorGeometry.attributes.position.array;
const colors = new Float32Array(vertices.length);

for (let i = 0; i < vertices.length; i += 3) {
  const x = vertices[i];
  const z = vertices[i + 1];
  let mask = Math.pow(noise(x * 0.002, z * 0.002), 1); 
  const ruggedHeight = fbm(x, z) * 15;
  const baseVariation = noise(x * 0.01, z * 0.1) * 2;
  const h = ruggedHeight * mask + baseVariation;
  vertices[i + 2] = h;

  const snowRandomness = noise(x * 0.005, z * 0.005) * 20;
  const color = new THREE.Color();
  if (h > (180 + snowRandomness*5)) color.setHex(0xffffff); 
  else if (h > (50 + snowRandomness * 0.5)) color.setHex(0x444455); 
  else if (h > 50) color.setHex(0x2d3e2d); 
  else color.setHex(0x1a1a1a);

  colors[i] = color.r; colors[i + 1] = color.g; colors[i + 2] = color.b;
}

floorGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
floorGeometry.computeVertexNormals();
const floor = new THREE.Mesh(floorGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

// --- 3.5 WATER ---
const waterLevel = 40; 
const water = new THREE.Mesh(
    new THREE.PlaneGeometry(10000, 10000),
    new THREE.MeshStandardMaterial({ 
        color: 0x223344, 
        transparent: true, 
        opacity: 0.6, 
        roughness: 0.1, 
        metalness: 0.1 
    })
);
water.rotation.x = -Math.PI / 2;
water.position.y = waterLevel; 
scene.add(water);

const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 64, 64), new THREE.MeshBasicMaterial({ color: skyColor, side: THREE.BackSide }));
scene.add(sky);

// --- 3.9 WEATHER ---
const partCount = 5000;
const weatherPositions = new Float32Array(partCount * 3);
const weatherVelocities = new Float32Array(partCount); 

for (let i = 0; i < partCount; i++) {
    weatherPositions[i * 3] = (Math.random() - 0.5) * 1200;
    weatherPositions[i * 3 + 1] = Math.random() * 600;
    weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 1200;
    weatherVelocities[i] = 1.5 + Math.random() * 2.5;
}

const weatherGeo = new THREE.BufferGeometry();
weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPositions, 3));

const spriteMap = textureLoader.load('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAACXBIWXMAAAsTAAALEwEAmpwYAAABp0lEQVR42u2Xv0vDUBDH90uLFAdnB0cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB2cHZwdHB6cHZwdHB2cHZwdHB2cH/8A3AAMA8rXvXv8AAAAASUVORK5CYII=');

const weatherMat = new THREE.PointsMaterial({
    size: 2,
    map: spriteMap,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const weatherSystem = new THREE.Points(weatherGeo, weatherMat);
scene.add(weatherSystem);

const snowCount = 3000;
const snowPositions = new Float32Array(snowCount * 3);
const snowVelocities = new Float32Array(snowCount);
for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 1200;
    snowPositions[i * 3 + 1] = Math.random() * 600;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 1200;
    snowVelocities[i] = 0.5 + Math.random() * 1.0; 
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
const snowMat = new THREE.PointsMaterial({
    size: 3,
    map: spriteMap,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xffffff
});
const snowSystem = new THREE.Points(snowGeo, snowMat);
scene.add(snowSystem);

// --- 4. PLAYER CONTROLS ---
const controls = new PointerLockControls(camera, document.body);
const overlay = document.getElementById("overlay");
if(overlay) {
    overlay.addEventListener("click", () => {
        if (listener.context.state === 'suspended') {
            listener.context.resume(); 
        }
        controls.lock();
    });
}
controls.addEventListener("lock", () => { if(overlay) overlay.style.display = "none"; });
controls.addEventListener("unlock", () => { if(overlay) overlay.style.display = "flex"; });

let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false, moveUp = false, moveDown = false, canJump = false;
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const raycaster = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 10);

document.addEventListener("keydown", (e) => {
  if (e.code === "KeyW") moveForward = true;
  if (e.code === "KeyS") moveBackward = true;
  if (e.code === "KeyA") moveLeft = true;
  if (e.code === "KeyD") moveRight = true;
  if (e.code === "Space") moveUp = true;
  if (e.code === "ShiftLeft") moveDown = true;
});

document.addEventListener("keyup", (e) => {
  if (e.code === "KeyW") moveForward = false;
  if (e.code === "KeyS") moveBackward = false;
  if (e.code === "KeyA") moveLeft = false;
  if (e.code === "KeyD") moveRight = false;
  if (e.code === "Space") moveUp = false;
  if (e.code === "ShiftLeft") moveDown = false;
});

// --- 5. ANIMATION LOOP ---
let prevTime = performance.now();

function animate() {
  const time = performance.now();
  const delta = Math.min((time - prevTime) / 1000, 0.1);
  const elapsedTime = time / 1000;
  
  const currentWaterHeight = waterLevel + Math.sin(elapsedTime * 0.5) * 1;
  water.position.y = currentWaterHeight;

  // WEATHER DYNAMICS
  weatherSystem.position.set(camera.position.x, 0, camera.position.z);
  snowSystem.position.set(camera.position.x, 0, camera.position.z);
  
  const pArr = weatherSystem.geometry.attributes.position.array;
  const sArr = snowSystem.geometry.attributes.position.array;
  const isHighAlt = camera.position.y > 100;
  const isUnderwater = camera.position.y < (currentWaterHeight - 0.5);

  // --- SOUND LOGIC ---
  const fadeSpeed = 2.0 * delta;
  if (isUnderwater) {
      waterAmbient.setVolume(THREE.MathUtils.lerp(waterAmbient.getVolume(), 1.0, fadeSpeed));
      windAmbient.setVolume(THREE.MathUtils.lerp(windAmbient.getVolume(), 0.1, fadeSpeed));
      shoreAmbient.setVolume(THREE.MathUtils.lerp(shoreAmbient.getVolume(), 0.0, fadeSpeed));
  } else {
      waterAmbient.setVolume(THREE.MathUtils.lerp(waterAmbient.getVolume(), 0.0, fadeSpeed));
      windAmbient.setVolume(THREE.MathUtils.lerp(windAmbient.getVolume(), 0.5, fadeSpeed));
      
      const distToSurface = camera.position.y - currentWaterHeight;
      if (distToSurface < 15) {
          shoreAmbient.setVolume(THREE.MathUtils.lerp(shoreAmbient.getVolume(), 0.8, fadeSpeed));
      } else {
          shoreAmbient.setVolume(THREE.MathUtils.lerp(shoreAmbient.getVolume(), 0.0, fadeSpeed));
      }
  }

  weatherSystem.visible = !isUnderwater;
  snowSystem.visible = !isUnderwater;

  weatherMat.color.setHex(isHighAlt ? 0xffffff : 0xaabbcc); 
  weatherMat.size = isHighAlt ? 3.0 : 1.2; 
  weatherMat.opacity = isHighAlt ? 0.7 : 0.5;

  const windX = Math.sin(elapsedTime * 0.2) * 5;

  for (let i = 0; i < partCount; i++) {
    const idx = i * 3;
    if (isHighAlt) {
      pArr[idx + 1] -= weatherVelocities[i] * 12 * delta; 
      pArr[idx] += (Math.sin(elapsedTime + i) * 0.2) + (windX * delta); 
    } else {
      pArr[idx + 1] -= weatherVelocities[i] * 80 * delta; 
      pArr[idx] += windX * 0.5 * delta;
    }
    if (pArr[idx + 1] < -100) pArr[idx + 1] = 500;
  }
  weatherSystem.geometry.attributes.position.needsUpdate = true;

  for (let i = 0; i < snowCount; i++) {
    const idx = i * 3;
    sArr[idx + 1] -= snowVelocities[i] * 20 * delta; 
    sArr[idx] += (Math.cos(elapsedTime * 0.5 + i) * 0.15) + (windX * delta); 
    if (sArr[idx + 1] < -100) sArr[idx + 1] = 500;
  }
  snowSystem.geometry.attributes.position.needsUpdate = true;

  if (controls.isLocked) {
    if (isUnderwater) {
        velocity.x -= velocity.x * 8.0 * delta;
        velocity.z -= velocity.z * 8.0 * delta;
        velocity.y -= velocity.y * 4.0 * delta; 
        velocity.y -= 9.8 * 1.2 * delta; 
        scene.fog.color.setHex(0x0a1a2a);
        scene.fog.density = 0.01; 
        scene.background.setHex(0x050a15);
        camera.position.y += Math.sin(elapsedTime * 2) * 0.02;
    } else {
        velocity.x -= velocity.x * 6.0 * delta;
        velocity.z -= velocity.z * 6.0 * delta;
        velocity.y -= 9.8 * 50.0 * delta; 
        scene.fog.color.setHex(fogColor);
        scene.fog.density = 0.003; 
        scene.background.setHex(skyColor);
    }

    direction.z = Number(moveForward) - Number(moveBackward);
    direction.x = Number(moveRight) - Number(moveLeft);
    direction.normalize();

    const speed = isUnderwater ? 250.0 : 400.0;
    if (moveForward || moveBackward) velocity.z -= direction.z * speed * delta;
    if (moveLeft || moveRight) velocity.x -= direction.x * speed * delta;

    if (isUnderwater) {
        if (moveUp) {
            velocity.y += 220.0 * delta;
            if (camera.position.y > currentWaterHeight - 2) velocity.y += 100 * delta * 60;
        }
        if (moveDown) velocity.y -= 180.0 * delta;
    } else if (moveUp && canJump) {
        // Jump height balanced for gravity -9.8 * 50
        velocity.y += 220; 
        canJump = false;
    }

    controls.moveRight(-velocity.x * delta);
    controls.moveForward(-velocity.z * delta);
    camera.position.y += velocity.y * delta;

    raycaster.set(camera.position, new THREE.Vector3(0, -1, 0));
    const intersects = raycaster.intersectObject(floor);
    if (intersects.length > 0) {
      const terrainHeight = intersects[0].point.y;
      if (camera.position.y < terrainHeight + 5) {
        velocity.y = 0; camera.position.y = terrainHeight + 5; canJump = true;
      }
    } else {
      canJump = false;
    }

    if (camera.position.y < -100) { camera.position.set(0, 100, 0); velocity.set(0, 0, 0); }
  }
  prevTime = time;
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();