import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { grid, worldToGrid, getGridKey, updateConnectivity, CELL_SIZE, gridToWorld } from './grid.js';
import { state, Node, Enemy, updateProjectiles, NODE_TYPES, difficulty, triggerOrbitalStrike } from './entities.js';

let scene, camera, renderer, composer;
let raycaster, mouse;
let gridHelper, hoverMesh;
let lastTime = 0;
let spawnTimer = 0;

let currentBuildType = 'blaster';

function init() {
    scene = new THREE.Scene();
    state.scene = scene;
    scene.background = new THREE.Color(0x0a0a12);
    scene.fog = new THREE.FogExp2(0x0a0a12, 0.015);

    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 30, 30);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    document.body.appendChild(renderer.domElement);

    // Post-Processing (Bloom)
    const renderScene = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
    bloomPass.threshold = 0.2;
    bloomPass.strength = 1.2; // Neon glow strength
    bloomPass.radius = 0.5;

    composer = new EffectComposer(renderer);
    composer.addPass(renderScene);
    composer.addPass(bloomPass);

    // Lights
    const amb = new THREE.AmbientLight(0x555566, 1.5);
    scene.add(amb);
    const dir = new THREE.DirectionalLight(0xffffff, 2.0);
    dir.position.set(20, 50, 20);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 1024;
    dir.shadow.mapSize.height = 1024;
    scene.add(dir);

    // Visual Grid
    gridHelper = new THREE.GridHelper(200, 100, 0x00f0ff, 0x222233);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);
    
    // Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x050508 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Hover Mesh
    hoverMesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 1.9), new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.5 }));
    scene.add(hoverMesh);

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('resize', onResize);

    setupUI();

    document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const diff = btn.dataset.diff;
            if (diff === 'easy') { difficulty.multiplier = 0.7; difficulty.energyGen = 1.5; difficulty.enemyHp = 0.8; }
            if (diff === 'normal') { difficulty.multiplier = 1.0; difficulty.energyGen = 1.0; difficulty.enemyHp = 1.0; }
            if (diff === 'hard') { difficulty.multiplier = 1.3; difficulty.energyGen = 0.8; difficulty.enemyHp = 1.5; }
            
            updateCostsUI();
        });
    });

    document.getElementById('start-btn').addEventListener('click', () => {
        document.getElementById('start-screen').style.display = 'none';
        updateCostsUI();
        startGame();
    });

    document.getElementById('restart-btn').addEventListener('click', () => {
        location.reload();
    });

    requestAnimationFrame(animate);
}

function setupUI() {
    document.querySelectorAll('.build-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.build-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentBuildType = btn.dataset.type;
        });
    });
}

function updateCostsUI() {
    ['blaster', 'generator', 'wall', 'sniper', 'pulse', 'strike'].forEach(type => {
        const costEl = document.getElementById(`cost-${type}`);
        if (costEl) {
            const scaledCost = Math.floor(NODE_TYPES[type].cost * difficulty.multiplier);
            costEl.innerText = `${scaledCost} E`;
        }
    });
}

function startGame() {
    new Node(0, 0, 'core');
    updateConnectivity();
    state.isPlaying = true;
    lastTime = performance.now();
}

function onMouseMove(e) {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    if (e.buttons === 2) { // Right click drag to rotate camera
        const dx = e.movementX;
        const dy = e.movementY;
        const target = new THREE.Vector3(0,0,0);
        camera.position.sub(target);
        const radius = camera.position.length();
        let theta = Math.atan2(camera.position.x, camera.position.z);
        let phi = Math.acos(camera.position.y / radius);
        
        theta -= dx * 0.01;
        phi -= dy * 0.01;
        phi = Math.max(0.1, Math.min(Math.PI/2 - 0.1, phi));
        
        camera.position.x = radius * Math.sin(phi) * Math.sin(theta);
        camera.position.y = radius * Math.cos(phi);
        camera.position.z = radius * Math.sin(phi) * Math.cos(theta);
        camera.lookAt(target);
    }

    // Update hover
    raycaster.setFromCamera(mouse, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, target);
    
    if (target) {
        if (currentBuildType === 'strike') {
            hoverMesh.position.set(target.x, 0.1, target.z); // Free placing, not grid snapped
            hoverMesh.scale.set(15, 0.1, 15); // Show radius
            hoverMesh.material.color.setHex(state.energy >= Math.floor(NODE_TYPES.strike.cost * difficulty.multiplier) ? 0xffaa00 : 0xff3333);
        } else {
            hoverMesh.scale.set(1, 1, 1);
            const { gx, gz } = worldToGrid(target.x, target.z);
            hoverMesh.position.set(gx * CELL_SIZE, 0.1, gz * CELL_SIZE);
            
            // Color based on validity
            const key = getGridKey(gx, gz);
            if (currentBuildType === 'delete') {
                hoverMesh.material.color.setHex(grid.has(key) && grid.get(key).type !== 'core' ? 0xff3333 : 0x555555);
            } else {
                const cost = Math.floor(NODE_TYPES[currentBuildType].cost * difficulty.multiplier);
                if (!grid.has(key) && state.energy >= cost) {
                    hoverMesh.material.color.setHex(0x00f0ff);
                } else {
                    hoverMesh.material.color.setHex(0xff3333);
                }
            }
        }
    }
}

function onMouseDown(e) {
    if (e.button !== 0 || !state.isPlaying || state.gameOver) return; // Only Left click
    if (e.target.closest('#ui-layer')) return; // Clicked on UI

    if (currentBuildType === 'strike') {
        const cost = Math.floor(NODE_TYPES.strike.cost * difficulty.multiplier);
        if (state.energy >= cost) {
            state.energy -= cost;
            triggerOrbitalStrike(hoverMesh.position.x, hoverMesh.position.z);
        }
        return;
    }

    const { gx, gz } = worldToGrid(hoverMesh.position.x, hoverMesh.position.z);
    const key = getGridKey(gx, gz);

    if (currentBuildType === 'delete') {
        const node = grid.get(key);
        if (node && node.type !== 'core') {
            state.energy += Math.floor(NODE_TYPES[node.type].cost * difficulty.multiplier / 2);
            node.destroy();
        }
    } else {
        const cost = Math.floor(NODE_TYPES[currentBuildType].cost * difficulty.multiplier);
        if (!grid.has(key) && state.energy >= cost) {
            state.energy -= cost;
            new Node(gx, gz, currentBuildType);
            updateConnectivity();
        }
    }
}

function updateGame(dt) {
    if (state.gameOver) {
        document.getElementById('game-over-screen').style.display = 'flex';
        document.getElementById('final-wave').innerText = `Wave ${state.wave}`;
        return;
    }

    // Wave spawning
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        state.wave++;
        spawnTimer = Math.max(2, 10 - state.wave * 0.2); // gets faster
        
        const count = 1 + Math.floor(state.wave / 3);
        for(let i=0; i<count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = 30 + Math.random() * 10;
            const x = Math.cos(angle) * dist;
            const z = Math.sin(angle) * dist;
            const hp = (20 + state.wave * 5) * difficulty.enemyHp;
            const speed = 2 + Math.random() * (state.wave * 0.1);
            new Enemy(x, z, hp, speed);
        }
    }

    state.nodes.forEach(n => n.update(dt));
    state.enemies.forEach(e => e.update(dt));
    updateProjectiles(dt);

    // Update UI
    document.getElementById('energy-val').innerText = Math.floor(state.energy);
    document.getElementById('wave-val').innerText = state.wave;
    
    const coreNode = grid.get("0,0");
    if (coreNode) {
        state.coreHealth = coreNode.hp;
    }
    document.getElementById('health-val').innerText = Math.max(0, state.coreHealth) + '%';
}

function animate(time) {
    requestAnimationFrame(animate);
    const dt = (time - lastTime) / 1000;
    lastTime = time;

    if (dt < 0.2 && state.isPlaying) {
        updateGame(dt);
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
