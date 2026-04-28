import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

let scene, camera, renderer, composer;
let player, tunnelGroup;
let isPlaying = false;
let isGameOver = false;

// Game State
let speed = 40;
let gravity = -80; // pulls down
let isGravityFlipped = false;
let playerYVel = 0;
let score = 0;
let multiplier = 1;
let distance = 0;
let lastTime = 0;

// Arrays
let obstacles = [];
let orbs = [];

// Geometries & Materials
const playerGeo = new THREE.IcosahedronGeometry(0.8, 2);
const playerMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });

const spikeGeo = new THREE.ConeGeometry(0.8, 3, 4);
const spikeMat = new THREE.MeshStandardMaterial({ color: 0xff00ff, emissive: 0x550055 });

const orbGeo = new THREE.OctahedronGeometry(0.5);
const orbMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });

function init() {
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030105, 0.008);

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    document.body.appendChild(renderer.domElement);

    // Post-Processing
    const renderScene = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 2.0, 0.5, 0.1);
    composer = new EffectComposer(renderer);
    composer.addPass(renderScene);
    composer.addPass(bloomPass);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.2);
    scene.add(ambientLight);
    const pointLight = new THREE.PointLight(0x00ffff, 2, 20);
    scene.add(pointLight);

    // Tunnel / Environment
    tunnelGroup = new THREE.Group();
    scene.add(tunnelGroup);

    const gridGeo = new THREE.PlaneGeometry(40, 1000, 10, 100);
    const gridMat = new THREE.MeshBasicMaterial({ color: 0x0055aa, wireframe: true, transparent: true, opacity: 0.3 });
    
    const floor = new THREE.Mesh(gridGeo, gridMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3;
    tunnelGroup.add(floor);

    const ceiling = new THREE.Mesh(gridGeo, gridMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3;
    tunnelGroup.add(ceiling);

    // Player
    player = new THREE.Mesh(playerGeo, playerMat);
    scene.add(player);
    pointLight.position.copy(player.position);

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', flipGravity);

    document.getElementById('start-btn').addEventListener('click', startGame);
    document.getElementById('restart-btn').addEventListener('click', startGame);

    requestAnimationFrame(animate);
}

function startGame() {
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('game-over-screen').style.display = 'none';
    
    // Reset state
    speed = 40;
    score = 0;
    multiplier = 1;
    distance = 0;
    isGravityFlipped = false;
    playerYVel = 0;
    player.position.set(0, -2.2, 0);
    
    // Clear arrays
    obstacles.forEach(o => scene.remove(o));
    orbs.forEach(o => scene.remove(o));
    obstacles = [];
    orbs = [];

    updateUI();
    isPlaying = true;
    isGameOver = false;
    lastTime = performance.now();
    
    // Initial spawn
    for(let i=0; i<10; i++) spawnChunk(-50 - i*40);
}

function flipGravity(e) {
    if (!isPlaying || isGameOver) return;
    if (e && e.type === 'mousedown' && e.target.closest('#ui-layer')) return;
    
    // Only flip if touching floor or ceiling
    if (player.position.y <= -2.19 || player.position.y >= 2.19) {
        isGravityFlipped = !isGravityFlipped;
        playerYVel = 0;
    }
}

function onKeyDown(e) {
    if (e.code === 'Space') {
        flipGravity();
    }
}

function spawnChunk(zPos) {
    // 50% chance to spawn obstacle
    if (Math.random() > 0.3) {
        const obs = new THREE.Mesh(spikeGeo, spikeMat);
        const onCeiling = Math.random() > 0.5;
        obs.position.set((Math.random() - 0.5) * 10, onCeiling ? 1.5 : -1.5, zPos);
        obs.rotation.x = onCeiling ? Math.PI : 0;
        scene.add(obs);
        obstacles.push(obs);
    }
    
    // 30% chance to spawn orb
    if (Math.random() > 0.5) {
        const orb = new THREE.Mesh(orbGeo, orbMat);
        const onCeiling = Math.random() > 0.5;
        orb.position.set((Math.random() - 0.5) * 8, onCeiling ? 2 : -2, zPos - 10);
        scene.add(orb);
        orbs.push(orb);
    }
}

function gameOver() {
    isPlaying = false;
    isGameOver = true;
    document.getElementById('game-over-screen').style.display = 'flex';
    document.getElementById('final-score').innerText = Math.floor(score);
    
    // Explode effect
    player.scale.set(0.1, 0.1, 0.1);
}

function updateGame(dt) {
    // Movement
    distance += speed * dt;
    player.position.z -= speed * dt;
    speed += dt * 0.5; // gradually increase speed

    // Camera follow
    camera.position.x = player.position.x * 0.5;
    camera.position.y = player.position.y * 0.2 + (isGravityFlipped ? -2 : 2);
    camera.position.z = player.position.z + 15;
    camera.lookAt(0, 0, player.position.z - 20);

    // Physics
    const targetGravity = isGravityFlipped ? Math.abs(gravity) : -Math.abs(gravity);
    playerYVel += targetGravity * dt;
    player.position.y += playerYVel * dt;

    // Bounds
    if (player.position.y <= -2.2) {
        player.position.y = -2.2;
        playerYVel = 0;
    } else if (player.position.y >= 2.2) {
        player.position.y = 2.2;
        playerYVel = 0;
    }

    // Roll animation
    player.rotation.x -= speed * dt * 0.5 * (isGravityFlipped ? -1 : 1);

    // Chunk generation
    if (-player.position.z % 40 < speed * dt) {
        spawnChunk(player.position.z - 200);
    }

    // Cleanup & Collision
    for (let i = obstacles.length - 1; i >= 0; i--) {
        const obs = obstacles[i];
        if (obs.position.z > player.position.z + 20) {
            scene.remove(obs);
            obstacles.splice(i, 1);
        } else if (Math.abs(obs.position.z - player.position.z) < 1.5 && Math.abs(obs.position.y - player.position.y) < 2) {
            // Collision roughly based on radius
            const dist = player.position.distanceTo(obs.position);
            if (dist < 1.8) {
                gameOver();
            }
        }
    }

    for (let i = orbs.length - 1; i >= 0; i--) {
        const orb = orbs[i];
        orb.rotation.y += dt * 5;
        if (orb.position.z > player.position.z + 20) {
            scene.remove(orb);
            orbs.splice(i, 1);
            multiplier = 1; // reset multiplier if missed
        } else {
            const dist = player.position.distanceTo(orb.position);
            if (dist < 2.0) {
                scene.remove(orb);
                orbs.splice(i, 1);
                multiplier++;
                score += 100 * multiplier;
            }
        }
    }

    score += speed * dt * multiplier * 0.1;
    updateUI();

    // Tunnel wrap
    tunnelGroup.position.z = player.position.z;
}

function updateUI() {
    document.getElementById('score-val').innerText = Math.floor(score);
    document.getElementById('mult-val').innerText = 'x' + multiplier;
}

function animate(time) {
    requestAnimationFrame(animate);
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    if (isPlaying) {
        updateGame(dt);
    } else if (player && !isGameOver) {
        // Idle animation
        player.rotation.y += dt;
        player.position.y = -2.2 + Math.sin(time / 500) * 0.5;
    }

    composer.render();
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
}

init();
