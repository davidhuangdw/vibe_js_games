import * as THREE from 'three';
import { state, GAME_STATE, DIFFICULTY } from './state.js';
import { renderer, scene, camera, particles, telegraphs, composer, resizeComposer } from './core.js';
import { initInput } from './input.js';
import { Player } from './player.js';
import { Boss1, Boss2, Boss3, Boss4, Boss5 } from './bosses.js';

const bossList = [Boss1, Boss2, Boss3, Boss4, Boss5];
const clock = new THREE.Clock();
let bossTransitionTimer = 0;
let bossTransitionPending = false;

function spawnBoss() {
    if (state.currentBossIndex >= bossList.length) {
        victory();
        return;
    }
    state.player.pos.set(0, 0, 15);
    state.player.vel.set(0, 0, 0);
    state.currentBoss = new bossList[state.currentBossIndex]();
}

function initGame(startIndex = 0) {
    if (state.player) { scene.remove(state.player.group); }
    if (state.currentBoss) { scene.remove(state.currentBoss.group); }
    telegraphs.clearAll();
    state.projectiles.forEach(p => { scene.remove(p.mesh); p.dispose(); });
    state.projectiles = [];
    bossTransitionPending = false;

    state.player = new Player();
    state.currentBossIndex = startIndex;
    spawnBoss();

    state.currentState = GAME_STATE.PLAYING;
    document.body.requestPointerLock();

    document.getElementById('main-menu').style.display = 'none';
    document.getElementById('death-screen').style.display = 'none';
    document.getElementById('victory-screen').style.display = 'none';
    document.getElementById('player-ui').style.display = 'block';
}

function revive() {
    if (state.player) { scene.remove(state.player.group); }
    state.player = new Player();
    state.player.pos.set(0, 0, 15);

    state.currentState = GAME_STATE.PLAYING;
    document.body.requestPointerLock();

    document.getElementById('death-screen').style.display = 'none';
    document.getElementById('player-ui').style.display = 'block';
}

function victory() {
    state.currentState = GAME_STATE.VICTORY;
    document.exitPointerLock();
    document.getElementById('victory-screen').style.display = 'flex';
    document.getElementById('player-ui').style.display = 'none';
    document.getElementById('boss-ui').style.display = 'none';
}

function die() {
    if (state.currentState !== GAME_STATE.PLAYING) return;
    state.currentState = GAME_STATE.DEAD;
    document.exitPointerLock();
    document.getElementById('death-screen').style.display = 'flex';
    document.getElementById('player-ui').style.display = 'none';
    document.getElementById('boss-ui').style.display = 'none';
}

window.addEventListener('player-died', die);
window.addEventListener('boss-defeated', () => {
    bossTransitionPending = true;
    bossTransitionTimer = 3.0;
});

document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.difficulty = DIFFICULTY[btn.getAttribute('data-level')];
    });
});

document.getElementById('start-btn').addEventListener('click', () => initGame(0));
document.getElementById('retry-btn').addEventListener('click', () => initGame(0));
document.getElementById('revive-btn').addEventListener('click', revive);

document.querySelectorAll('.level-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const index = parseInt(btn.getAttribute('data-index'));
        initGame(index);
    });
});

const backToMenu = () => {
    document.getElementById('victory-screen').style.display = 'none';
    document.getElementById('death-screen').style.display = 'none';
    document.getElementById('main-menu').style.display = 'flex';
    state.currentState = GAME_STATE.MENU;
};

document.getElementById('menu-btn').addEventListener('click', backToMenu);
document.getElementById('menu-btn-dead').addEventListener('click', backToMenu);

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizeComposer();
});

initInput();

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);

    if (bossTransitionPending) {
        bossTransitionTimer -= dt;
        if (bossTransitionTimer <= 0) {
            bossTransitionPending = false;
            state.currentBossIndex++;
            spawnBoss();
        }
    }

    if (state.currentState === GAME_STATE.PLAYING) {
        if (state.player) state.player.update(dt);
        if (state.currentBoss) state.currentBoss.update(dt);
        state.projectiles = state.projectiles.filter(p => p.update(dt));
    }

    particles.update(dt);
    telegraphs.update(dt);
    composer.render();
}

animate();
