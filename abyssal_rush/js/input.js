import { state, GAME_STATE } from './state.js';

export const keys = { w: false, a: false, s: false, d: false, shift: false, space: false };
export const mouse = { left: false, right: false };
export const cameraRotation = { x: 0, y: Math.PI / 6 };

export function initInput() {
    document.addEventListener('keydown', (e) => {
        if (e.code === 'KeyW') keys.w = true;
        if (e.code === 'KeyA') keys.a = true;
        if (e.code === 'KeyS') keys.s = true;
        if (e.code === 'KeyD') keys.d = true;
        if (e.code === 'ShiftLeft') keys.shift = true;
        if (e.code === 'Space' && !keys.space) {
            keys.space = true;
            if (state.player) state.player.roll();
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.code === 'KeyW') keys.w = false;
        if (e.code === 'KeyA') keys.a = false;
        if (e.code === 'KeyS') keys.s = false;
        if (e.code === 'KeyD') keys.d = false;
        if (e.code === 'ShiftLeft') keys.shift = false;
        if (e.code === 'Space') keys.space = false;
    });

    document.addEventListener('contextmenu', e => e.preventDefault());

    document.addEventListener('mousedown', (e) => {
        if (state.currentState !== GAME_STATE.PLAYING) return;
        if (e.button === 0) {
            mouse.left = true;
            if (state.player) state.player.attack('light');
        }
        if (e.button === 2) {
            mouse.right = true;
            if (state.player) state.player.attack('heavy');
        }
    });

    document.addEventListener('mouseup', (e) => {
        if (e.button === 0) mouse.left = false;
        if (e.button === 2) mouse.right = false;
    });

    document.addEventListener('mousemove', (e) => {
        if (document.pointerLockElement === document.body && state.currentState === GAME_STATE.PLAYING) {
            cameraRotation.x -= e.movementX * 0.002;
            cameraRotation.y -= e.movementY * 0.002;
            cameraRotation.y = Math.max(-Math.PI / 4, Math.min(Math.PI / 2, cameraRotation.y));
        }
    });
}
