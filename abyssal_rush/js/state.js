export const GAME_STATE = { MENU: 0, PLAYING: 1, DEAD: 2, VICTORY: 3, TRANSITION: 4 };

export const DIFFICULTY = {
    EASY: { hp: 1.5, speed: 1.2, damage: 0.7, name: 'APPRENTICE' },
    NORMAL: { hp: 1.0, speed: 1.0, damage: 1.0, name: 'WARRIOR' },
    HARD: { hp: 0.7, speed: 0.9, damage: 1.5, name: 'SLAYER' }
};

export const state = {
    currentState: GAME_STATE.MENU,
    currentBossIndex: 0,
    difficulty: DIFFICULTY.NORMAL,
    player: null,
    currentBoss: null,
    projectiles: []
};
