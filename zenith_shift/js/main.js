import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

let scene, camera, renderer, composer;
let player, tunnelGroup, pointLight;
let isPlaying = false;
let isGameOver = false;

let speed = 40;
const GRAVITY = 80;
const MOVE_SPEED = 12;
const TUNNEL_HALF_W = 16;
let isGravityFlipped = false;
let playerYVel = 0;
let playerXVel = 0;
let score = 0;
let multiplier = 1;
let distance = 0;
let lastTime = 0;
let comboTimer = 0;

const keys = { left: false, right: false };

let obstacles = [];
let orbs = [];
let effects = [];

const playerGeo = new THREE.IcosahedronGeometry(0.8, 2);
const playerMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });

const spikeGeo = new THREE.ConeGeometry(0.8, 3, 4);
const spikeMat = new THREE.MeshStandardMaterial({ color: 0xff00ff, emissive: 0x550055 });

const orbGeo = new THREE.OctahedronGeometry(0.5);
const orbMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });

let audioCtx = null;
function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return audioCtx;
}

function playSound(type) {
    try {
        const ctx = getAudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;

        switch (type) {
            case 'flip':
                osc.type = 'sine';
                osc.frequency.setValueAtTime(300, now);
                osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
                osc.start(now); osc.stop(now + 0.15);
                break;
            case 'collect':
                osc.type = 'sine';
                osc.frequency.setValueAtTime(500, now);
                osc.frequency.exponentialRampToValueAtTime(1000, now + 0.1);
                gain.gain.setValueAtTime(0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
                osc.start(now); osc.stop(now + 0.15);
                break;
            case 'die':
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(200, now);
                osc.frequency.exponentialRampToValueAtTime(30, now + 0.5);
                gain.gain.setValueAtTime(0.3, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
                osc.start(now); osc.stop(now + 0.5);
                break;
        }
    } catch (e) { /* audio not available */ }
}

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030105);
    scene.fog = new THREE.FogExp2(0x030105, 0.008);

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    document.body.appendChild(renderer.domElement);

    const renderScene = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 2.0, 0.5, 0.1);
    composer = new EffectComposer(renderer);
    composer.addPass(renderScene);
    composer.addPass(bloomPass);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.2);
    scene.add(ambientLight);

    pointLight = new THREE.PointLight(0x00ffff, 3, 25);
    scene.add(pointLight);

    tunnelGroup = new THREE.Group();
    scene.add(tunnelGroup);

    const gridGeo = new THREE.PlaneGeometry(TUNNEL_HALF_W * 2, 1000, 10, 100);
    const gridMat = new THREE.MeshBasicMaterial({ color: 0x0055aa, wireframe: true, transparent: true, opacity: 0.3 });

    const floor = new THREE.Mesh(gridGeo, gridMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3;
    tunnelGroup.add(floor);

    const ceiling = new THREE.Mesh(gridGeo, gridMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3;
    tunnelGroup.add(ceiling);

    const wallGeo = new THREE.PlaneGeometry(1000, 6, 100, 1);
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x003366, wireframe: true, transparent: true, opacity: 0.15 });
    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-TUNNEL_HALF_W, 0, 0);
    tunnelGroup.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(TUNNEL_HALF_W, 0, 0);
    tunnelGroup.add(rightWall);

    player = new THREE.Mesh(playerGeo, playerMat);
    scene.add(player);

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', (e) => {
        if (e.target.closest('#ui-layer')) return;
        flipGravity();
    });

    document.getElementById('start-btn').addEventListener('click', startGame);
    document.getElementById('restart-btn').addEventListener('click', startGame);

    requestAnimationFrame(animate);
}

function startGame() {
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('game-over-screen').style.display = 'none';

    speed = 40;
    score = 0;
    multiplier = 1;
    distance = 0;
    isGravityFlipped = false;
    playerYVel = 0;
    playerXVel = 0;
    comboTimer = 0;
    player.position.set(0, -2.2, 0);
    player.scale.set(1, 1, 1);

    obstacles.forEach(o => { scene.remove(o); o.geometry.dispose(); });
    orbs.forEach(o => { scene.remove(o); o.geometry.dispose(); });
    effects.forEach(e => { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); });
    obstacles = [];
    orbs = [];
    effects = [];
    keys.left = false;
    keys.right = false;

    updateUI();
    isPlaying = true;
    isGameOver = false;
    lastTime = performance.now();

    for (let i = 0; i < 10; i++) spawnChunk(-50 - i * 40);
}

function flipGravity() {
    if (!isPlaying || isGameOver) return;
    if (player.position.y <= -2.19 || player.position.y >= 2.19) {
        isGravityFlipped = !isGravityFlipped;
        playerYVel = 0;
        playSound('flip');
    }
}

function onKeyDown(e) {
    if (e.code === 'Space') {
        e.preventDefault();
        flipGravity();
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
}

function onKeyUp(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
}

function spawnChunk(zPos) {
    if (Math.random() > 0.3) {
        const obs = new THREE.Mesh(spikeGeo, spikeMat.clone());
        const onCeiling = Math.random() > 0.5;
        obs.position.set((Math.random() - 0.5) * 10, onCeiling ? 1.5 : -1.5, zPos);
        obs.rotation.x = onCeiling ? Math.PI : 0;
        scene.add(obs);
        obstacles.push(obs);
    }

    if (Math.random() > 0.5) {
        const orb = new THREE.Mesh(orbGeo, orbMat.clone());
        const onCeiling = Math.random() > 0.5;
        orb.position.set((Math.random() - 0.5) * 8, onCeiling ? 2 : -2, zPos - 10);
        scene.add(orb);
        orbs.push(orb);
    }
}

function spawnEffect(pos, color, count) {
    const geo = new THREE.SphereGeometry(0.15, 6, 6);
    for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        scene.add(mesh);
        const vel = new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 5);
        effects.push({ mesh, vel, life: 0.6, maxLife: 0.6 });
    }
}

function gameOver() {
    isPlaying = false;
    isGameOver = true;
    playSound('die');
    document.getElementById('game-over-screen').style.display = 'flex';
    document.getElementById('final-score').innerText = Math.floor(score);
    spawnEffect(player.position.clone(), 0x00ffff, 20);
    player.scale.set(0.1, 0.1, 0.1);
}

function updateGame(dt) {
    distance += speed * dt;
    player.position.z -= speed * dt;
    speed += dt * 0.5;

    if (keys.left) {
        playerXVel = Math.max(playerXVel - MOVE_SPEED * dt * 10, -MOVE_SPEED);
    } else if (keys.right) {
        playerXVel = Math.min(playerXVel + MOVE_SPEED * dt * 10, MOVE_SPEED);
    } else {
        playerXVel *= (1 - 5 * dt);
        if (Math.abs(playerXVel) < 0.1) playerXVel = 0;
    }

    player.position.x += playerXVel * dt;
    if (player.position.x < -TUNNEL_HALF_W + 1) {
        player.position.x = -TUNNEL_HALF_W + 1;
        playerXVel = 0;
    } else if (player.position.x > TUNNEL_HALF_W - 1) {
        player.position.x = TUNNEL_HALF_W - 1;
        playerXVel = 0;
    }

    pointLight.position.copy(player.position);
    pointLight.position.y += isGravityFlipped ? -1 : 1;

    camera.position.x = player.position.x * 0.5;
    camera.position.y = player.position.y * 0.2 + (isGravityFlipped ? -2 : 2);
    camera.position.z = player.position.z + 15;
    camera.lookAt(player.position.x * 0.3, 0, player.position.z - 20);

    const targetGravity = isGravityFlipped ? GRAVITY : -GRAVITY;
    playerYVel += targetGravity * dt;
    player.position.y += playerYVel * dt;

    if (player.position.y <= -2.2) {
        player.position.y = -2.2;
        playerYVel = 0;
    } else if (player.position.y >= 2.2) {
        player.position.y = 2.2;
        playerYVel = 0;
    }

    player.rotation.x -= speed * dt * 0.5 * (isGravityFlipped ? -1 : 1);
    player.rotation.z = -playerXVel * 0.05;

    if (-player.position.z % 40 < speed * dt) {
        spawnChunk(player.position.z - 200);
    }

    comboTimer -= dt;
    if (comboTimer <= 0 && multiplier > 1) {
        multiplier = Math.max(1, multiplier - 1);
        comboTimer = 3;
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
        const obs = obstacles[i];
        if (obs.position.z > player.position.z + 20) {
            scene.remove(obs);
            obs.geometry.dispose();
            obs.material.dispose();
            obstacles.splice(i, 1);
        } else {
            const dist = player.position.distanceTo(obs.position);
            if (dist < 1.8) {
                gameOver();
                return;
            }
        }
    }

    for (let i = orbs.length - 1; i >= 0; i--) {
        const orb = orbs[i];
        orb.rotation.y += dt * 5;
        if (orb.position.z > player.position.z + 20) {
            scene.remove(orb);
            orb.geometry.dispose();
            orb.material.dispose();
            orbs.splice(i, 1);
        } else {
            const dist = player.position.distanceTo(orb.position);
            if (dist < 2.0) {
                scene.remove(orb);
                orb.geometry.dispose();
                orb.material.dispose();
                orbs.splice(i, 1);
                multiplier++;
                comboTimer = 3;
                score += 100 * multiplier;
                playSound('collect');
                spawnEffect(orb.position.clone(), 0xffff00, 8);
            }
        }
    }

    for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i];
        e.life -= dt;
        e.mesh.position.addScaledVector(e.vel, dt);
        e.vel.y -= 10 * dt;
        e.mesh.material.opacity = e.life / e.maxLife;
        e.mesh.scale.setScalar(e.life / e.maxLife);
        if (e.life <= 0) {
            scene.remove(e.mesh);
            e.mesh.geometry.dispose();
            e.mesh.material.dispose();
            effects.splice(i, 1);
        }
    }

    score += speed * dt * multiplier * 0.1;
    updateUI();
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
        player.rotation.y += dt;
        player.position.y = -2.2 + Math.sin(time / 500) * 0.5;
        pointLight.position.copy(player.position);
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
