export const RIDERS = [
    { name: "Max 'Apex' Taylor", handling: 8, aggression: 9, bio: "A daring racer known for late braking and tight cornering." },
    { name: "Sarah 'Vortex' Lin", handling: 9, aggression: 6, bio: "Smooth and precise. Rarely makes mistakes under pressure." },
    { name: "Don 'The Wall' Cruz", handling: 6, aggression: 10, bio: "Aggressive riding style, fights for every inch of the track." }
];

export const BIKES = [
    { name: "R-Type Ninja", speed: 280, accel: 8, color: 0x00ff00 },
    { name: "Panigale V4", speed: 300, accel: 7, color: 0xff0000 },
    { name: "Thunderblade", speed: 270, accel: 10, color: 0x0044ff }
];

export const ROUTES = [
    { name: "Oval Circuit", type: 'oval', desc: "Simple high speed loop with slight elevation." },
    { name: "Mountain Pass", type: 'mountain', desc: "High elevation changes and complex corners." },
    { name: "Procedural", type: 'random', desc: "A completely new, randomly generated track." }
];

export const state = {
    currentRiderIdx: 0,
    currentBikeIdx: 0,
    currentRouteIdx: 0,
    isPlaying: false,
    viewMode: '3RD_PERSON', // '3RD_PERSON' or '1ST_PERSON'
    speed: 0,
    rpm: 1000,
    gear: 1,
    lap: 1
};
