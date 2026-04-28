import { state } from './state.js';

export const keys = {
    w: false, a: false, s: false, d: false
};

window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (keys.hasOwnProperty(k)) keys[k] = true;
    
    // Toggle camera view
    if (k === 'c' && state.isPlaying) {
        state.viewMode = state.viewMode === '3RD_PERSON' ? '1ST_PERSON' : '3RD_PERSON';
    }
});

window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (keys.hasOwnProperty(k)) keys[k] = false;
});
