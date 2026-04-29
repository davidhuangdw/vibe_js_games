import * as THREE from 'three';

export const CELL_SIZE = 2;
export const grid = new Map();

export function getGridKey(x, z) {
    return `${Math.round(x)},${Math.round(z)}`;
}

export function worldToGrid(x, z) {
    return {
        gx: Math.round(x / CELL_SIZE),
        gz: Math.round(z / CELL_SIZE)
    };
}

export function gridToWorld(gx, gz) {
    return {
        wx: gx * CELL_SIZE,
        wz: gz * CELL_SIZE
    };
}

export function updateConnectivity() {
    grid.forEach(node => node.connected = false);

    const core = grid.get(getGridKey(0, 0));
    if (!core) return;

    const queue = [core];
    core.connected = true;

    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];

    while (queue.length > 0) {
        const current = queue.shift();
        for (const d of dirs) {
            const nKey = getGridKey(current.gx + d[0], current.gz + d[1]);
            if (grid.has(nKey)) {
                const neighbor = grid.get(nKey);
                if (!neighbor.connected) {
                    neighbor.connected = true;
                    queue.push(neighbor);
                }
            }
        }
    }
}
