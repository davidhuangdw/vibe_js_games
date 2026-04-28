import { state } from './state.js';

let audioCtx = null;
let engineOsc = null;
let engineGain = null;

export function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    engineOsc = audioCtx.createOscillator();
    engineOsc.type = 'sawtooth';
    
    // LPF to make it sound more like an engine rumble
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;

    engineGain = audioCtx.createGain();
    engineGain.gain.value = 0;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(audioCtx.destination);

    engineOsc.start();
}

export function updateEngineSound(rpm, isPlaying) {
    if (!audioCtx) return;
    if (!isPlaying) {
        engineGain.gain.value = 0;
        return;
    }
    
    // Map RPM (1000 - 14000) to frequency (e.g. 50Hz to 300Hz)
    const freq = 50 + (rpm / 14000) * 250;
    engineOsc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
    
    // Volume based on RPM
    const vol = 0.1 + (rpm / 14000) * 0.15;
    engineGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
}

export function playSkid() {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 800 + Math.random() * 200;
    
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
}
