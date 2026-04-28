import * as THREE from 'three';
import { scene, camera, renderer, setupEnvironment, trackPath } from './core.js';
import { Bike } from './bike.js';
import { state, RIDERS, BIKES, ROUTES } from './state.js';
import { keys } from './input.js';
import { initAudio, updateEngineSound } from './audio.js';

let bike;
let aiBikes = [];
let lastTime = 0;
let minimapCanvas, ctx;

function init() {
    updateMenuUI();

    document.getElementById('prev-rider').addEventListener('click', () => { state.currentRiderIdx = (state.currentRiderIdx - 1 + RIDERS.length) % RIDERS.length; updateMenuUI(); });
    document.getElementById('next-rider').addEventListener('click', () => { state.currentRiderIdx = (state.currentRiderIdx + 1) % RIDERS.length; updateMenuUI(); });
    
    document.getElementById('prev-bike').addEventListener('click', () => { state.currentBikeIdx = (state.currentBikeIdx - 1 + BIKES.length) % BIKES.length; updateMenuUI(); });
    document.getElementById('next-bike').addEventListener('click', () => { state.currentBikeIdx = (state.currentBikeIdx + 1) % BIKES.length; updateMenuUI(); });

    document.getElementById('prev-route').addEventListener('click', () => { state.currentRouteIdx = (state.currentRouteIdx - 1 + ROUTES.length) % ROUTES.length; updateMenuUI(); });
    document.getElementById('next-route').addEventListener('click', () => { state.currentRouteIdx = (state.currentRouteIdx + 1) % ROUTES.length; updateMenuUI(); });

    document.getElementById('start-btn').addEventListener('click', startGame);
    document.getElementById('return-menu-btn').addEventListener('click', () => {
        document.getElementById('leaderboard-screen').style.display = 'none';
        document.getElementById('main-menu').style.display = 'flex';
    });

    window.addEventListener('resize', onWindowResize);
    requestAnimationFrame(animate);
}

function updateMenuUI() {
    const rider = RIDERS[state.currentRiderIdx];
    document.getElementById('rider-name').innerText = rider.name;
    document.getElementById('rider-bio').innerText = rider.bio;
    document.getElementById('stat-handling').innerText = rider.handling;
    document.getElementById('stat-aggression').innerText = rider.aggression;

    const bikeData = BIKES[state.currentBikeIdx];
    document.getElementById('bike-name').innerText = bikeData.name;
    document.getElementById('stat-speed').innerText = bikeData.speed;
    document.getElementById('stat-accel').innerText = bikeData.accel;

    const routeData = ROUTES[state.currentRouteIdx];
    document.getElementById('route-name').innerText = routeData.name;
    document.getElementById('route-desc').innerText = routeData.desc;
}

function startGame() {
    setupEnvironment(ROUTES[state.currentRouteIdx].type);
    
    initAudio();
    document.getElementById('main-menu').style.display = 'none';
    document.getElementById('game-ui').style.display = 'block';

    if (!minimapCanvas) {
        minimapCanvas = document.getElementById('minimap');
        ctx = minimapCanvas.getContext('2d');
    }

    if (bike) {
        scene.remove(bike.group);
    }
    aiBikes.forEach(ai => scene.remove(ai.group));
    aiBikes = [];
    
    bike = new Bike(BIKES[state.currentBikeIdx], RIDERS[state.currentRiderIdx]);
    
    // Spawn 4 AI opponents
    for(let i=0; i<4; i++) {
        const randomBike = BIKES[Math.floor(Math.random() * BIKES.length)];
        const randomRider = RIDERS[Math.floor(Math.random() * RIDERS.length)];
        const ai = new Bike(randomBike, randomRider, true);
        ai.progress = 0.005 + i * 0.005; // Slightly ahead
        aiBikes.push(ai);
    }
    
    state.isPlaying = true;
    state.lap = 1;
    state.speed = 0;
    
    document.body.requestPointerLock();
}

function updateCamera() {
    if (!bike) return;
    
    const target = bike.group.position;
    
    if (state.viewMode === '3RD_PERSON') {
        const backOffset = bike.group.localToWorld(new THREE.Vector3(0, 2, -6)).sub(target);
        camera.position.copy(target).add(backOffset);
        camera.lookAt(target.clone().add(new THREE.Vector3(0, 1, 0)));
    } else { // 1ST_PERSON
        // Position camera at helmet
        const helmetWorldPos = new THREE.Vector3();
        bike.helmet.getWorldPosition(helmetWorldPos);
        camera.position.copy(helmetWorldPos);
        
        // Look slightly forward and down
        const forward = bike.group.localToWorld(new THREE.Vector3(0, 1.5, 5));
        camera.lookAt(forward);
    }
}

function updateUI() {
    if (!bike) return;

    // Calculate display speed (km/h) based on internal units
    // Internal max speed is ~150, we want it to display ~300 km/h
    const displaySpeed = Math.floor(bike.speed * 2);
    document.getElementById('speed').innerText = displaySpeed;

    // Simple RPM and Gear logic
    let gear = 1;
    let rpm = 1000;
    
    if (displaySpeed > 0) {
        gear = Math.min(6, Math.max(1, Math.ceil(displaySpeed / 50)));
        // Fake RPM bouncing based on speed within current gear
        const speedInGear = displaySpeed - ((gear - 1) * 50);
        rpm = 4000 + (speedInGear / 50) * 10000;
    }
    if (displaySpeed === 0) gear = 'N';
    
    if (keys.w && displaySpeed > 0 && rpm < 13500) {
        rpm += 500; // Rev up sound
    }

    state.gear = gear;
    state.rpm = rpm;

    document.getElementById('gear').innerText = gear;
    const revPercent = Math.min(100, (rpm / 14000) * 100);
    document.getElementById('rev-bar').style.width = revPercent + '%';

    document.getElementById('lap-counter').innerText = Math.min(3, bike.lap) + '/3';

    // Finish logic
    if (bike.lap > 3) {
        finishRace();
    }
}

function finishRace() {
    state.isPlaying = false;
    document.exitPointerLock();
    document.getElementById('game-ui').style.display = 'none';
    
    // Sort bikes by progress
    const allBikes = [bike, ...aiBikes];
    allBikes.sort((a, b) => {
        const scoreA = a.lap * 10 + a.progress;
        const scoreB = b.lap * 10 + b.progress;
        return scoreB - scoreA;
    });

    let html = '';
    allBikes.forEach((b, index) => {
        const color = b === bike ? '#00ffff' : '#aaa';
        const label = b === bike ? 'YOU' : b.riderData.name;
        html += `<div style="color:${color}; font-size:1.5rem; margin-bottom:10px;">${index + 1}. ${label}</div>`;
    });

    document.getElementById('ranking-list').innerHTML = html;
    document.getElementById('leaderboard-screen').style.display = 'flex';
}

function drawMinimap() {
    if (!ctx || !trackPath) return;
    
    ctx.clearRect(0, 0, 200, 200);
    
    // Transform parameters to fit track onto 200x200 canvas
    // Track bounds are approx -200 to 200
    const scale = 200 / 440;
    const offset = 100;

    // Draw Track
    ctx.beginPath();
    const pts = trackPath.getPoints(50);
    for(let i=0; i<pts.length; i++) {
        const px = pts[i].x * scale + offset;
        const py = pts[i].z * scale + offset;
        if(i===0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#333';
    ctx.stroke();
    
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#555';
    ctx.stroke();

    // Draw AI Bikes
    aiBikes.forEach(ai => {
        const x = ai.group.position.x * scale + offset;
        const y = ai.group.position.z * scale + offset;
        ctx.fillStyle = '#ff3333';
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI*2);
        ctx.fill();
    });

    // Draw Player
    if (bike) {
        const x = bike.group.position.x * scale + offset;
        const y = bike.group.position.z * scale + offset;
        ctx.fillStyle = '#00ffff';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI*2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}

function animate(time) {
    requestAnimationFrame(animate);

    const dt = (time - lastTime) / 1000;
    lastTime = time;

    if (dt > 0.1) return; // Ignore large jumps

    if (state.isPlaying && bike) {
        bike.update(dt, keys);
        aiBikes.forEach(ai => ai.update(dt, {}));
        updateCamera();
        updateUI();
        drawMinimap();
        updateEngineSound(state.rpm, true);
    } else {
        updateEngineSound(1000, false);
    }

    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

init();
