import * as THREE from 'three';

export const CELL_SIZE = 2;
export const grid = new Map(); // key: "x,z", value: Node object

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

// Check if a node is connected to the Core (0,0)
export function updateConnectivity() {
    // Reset all
    grid.forEach(node => node.connected = false);
    
    const coreKey = getGridKey(0, 0);
    const core = grid.get(coreKey);
    if (!core) return;
    
    // BFS
    const queue = [core];
    core.connected = true;
    
    const dirs = [[0,1], [1,0], [0,-1], [-1,0]];
    
    while(queue.length > 0) {
        const current = queue.shift();
        
        for(let d of dirs) {
            const nx = current.gx + d[0];
            const nz = current.gz + d[1];
            const nKey = getGridKey(nx, nz);
            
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

export function getNearestConnectedNode(gx, gz) {
    let minDist = Infinity;
    let target = null;
    grid.forEach(node => {
        if (!node.connected) return;
        const dist = Math.abs(node.gx - gx) + Math.abs(node.gz - gz);
        if (dist < minDist) {
            minDist = dist;
            target = node;
        }
    });
    return target;
}
