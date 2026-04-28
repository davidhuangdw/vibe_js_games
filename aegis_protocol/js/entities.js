import * as THREE from 'three';
import { grid, getGridKey, updateConnectivity, gridToWorld } from './grid.js';

export const state = {
    energy: 150,
    wave: 1,
    coreHealth: 100,
    gameOver: false,
    nodes: [],
    enemies: [],
    projectiles: [],
    scene: null
};

export const difficulty = {
    multiplier: 0.7, // Cost multiplier (easy default)
    energyGen: 1.5,
    enemyHp: 0.8
};

// Node Types
export const NODE_TYPES = {
    core: { cost: 0, hp: 100, color: 0x00f0ff, range: 0, damage: 0 },
    blaster: { cost: 50, hp: 30, color: 0xff3366, range: 10, damage: 10, fireRate: 1 },
    generator: { cost: 100, hp: 20, color: 0x33ffcc, range: 0, damage: 0 },
    wall: { cost: 25, hp: 150, color: 0xcccccc, range: 0, damage: 0 },
    sniper: { cost: 150, hp: 20, color: 0xffaa00, range: 30, damage: 80, fireRate: 3.5 },
    pulse: { cost: 120, hp: 50, color: 0xaa33ff, range: 7, damage: 5, fireRate: 0.5 },
    strike: { cost: 300 } // Action, not a node
};

const boxGeo = new THREE.BoxGeometry(1.8, 1, 1.8);
const enemyGeo = new THREE.ConeGeometry(0.6, 1.5, 4);
enemyGeo.rotateX(Math.PI / 2); // point forward

export class Node {
    constructor(gx, gz, type) {
        this.gx = gx;
        this.gz = gz;
        this.type = type;
        this.stats = NODE_TYPES[type];
        this.hp = this.stats.hp;
        this.maxHp = this.stats.hp;
        this.connected = false;
        
        const pos = gridToWorld(gx, gz);
        
        let matArgs = { color: this.stats.color, transparent: true, opacity: 0.9 };
        if (type === 'core') matArgs.emissive = this.stats.color;
        
        const mat = new THREE.MeshStandardMaterial(matArgs);
        this.mesh = new THREE.Mesh(boxGeo, mat);
        this.mesh.position.set(pos.wx, 0.5, pos.wz);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        
        state.scene.add(this.mesh);
        grid.set(getGridKey(gx, gz), this);
        state.nodes.push(this);

        this.fireTimer = 0;
        this.genTimer = 0;
    }

    update(dt) {
        if (!this.connected) {
            this.mesh.material.opacity = 0.3;
            this.mesh.material.emissiveIntensity = 0;
            return;
        } else {
            this.mesh.material.opacity = 0.9;
            if (this.type === 'core') this.mesh.material.emissiveIntensity = 1;
        }

        if (this.type === 'blaster' || this.type === 'sniper') {
            this.fireTimer -= dt;
            if (this.fireTimer <= 0) {
                // Find target
                let target = null;
                let minDist = this.stats.range * this.stats.range;
                for (let e of state.enemies) {
                    const distSq = this.mesh.position.distanceToSquared(e.mesh.position);
                    if (distSq < minDist) {
                        minDist = distSq;
                        target = e;
                    }
                }
                
                if (target) {
                    this.fireTimer = this.stats.fireRate;
                    shootProjectile(this.mesh.position, target, this.stats.damage, this.stats.color);
                }
            }
        } else if (this.type === 'pulse') {
            this.fireTimer -= dt;
            if (this.fireTimer <= 0) {
                this.fireTimer = this.stats.fireRate;
                let fired = false;
                const rangeSq = this.stats.range * this.stats.range;
                for (let e of state.enemies) {
                    if (this.mesh.position.distanceToSquared(e.mesh.position) < rangeSq) {
                        shootProjectile(this.mesh.position, e, this.stats.damage, this.stats.color);
                        fired = true;
                    }
                }
                // Optional: create a visual pulse ring here
            }
        } else if (this.type === 'generator') {
            this.genTimer -= dt;
            if (this.genTimer <= 0) {
                this.genTimer = 1.0; // 1 sec
                state.energy += 5 * difficulty.energyGen; // Scaled by difficulty
            }
        }
    }

    takeDamage(dmg) {
        this.hp -= dmg;
        if (this.hp <= 0) {
            this.destroy();
        }
    }

    destroy() {
        state.scene.remove(this.mesh);
        grid.delete(getGridKey(this.gx, this.gz));
        const idx = state.nodes.indexOf(this);
        if (idx > -1) state.nodes.splice(idx, 1);
        
        if (this.type === 'core') {
            state.coreHealth = 0;
            state.gameOver = true;
        }
        updateConnectivity();
    }
}

export class Enemy {
    constructor(x, z, hp, speed) {
        this.hp = hp;
        this.speed = speed;
        this.damage = 10;
        this.attackTimer = 0;
        this.targetNode = null;

        const mat = new THREE.MeshStandardMaterial({ color: 0xff00ff, roughness: 0.5 });
        this.mesh = new THREE.Mesh(enemyGeo, mat);
        this.mesh.position.set(x, 0.5, z);
        this.mesh.castShadow = true;
        
        state.scene.add(this.mesh);
        state.enemies.push(this);
    }

    update(dt) {
        this.attackTimer -= dt;

        let closestNodeToAttack = null;
        let minDistSqToAttack = 3.0; // Distance ~1.73 (Node half-size 0.9 + Enemy half-size 0.6 = 1.5)
        
        let globalMinDistSq = Infinity;
        let generalTarget = null;

        // Scan all nodes
        for (let node of state.nodes) {
            const distSq = this.mesh.position.distanceToSquared(node.mesh.position);
            
            // Check if we bumped into ANY node (even disconnected ones or walls)
            if (distSq < minDistSqToAttack) {
                minDistSqToAttack = distSq;
                closestNodeToAttack = node;
            }
            
            // Find the closest CONNECTED node to path towards
            if (node.connected && distSq < globalMinDistSq) {
                globalMinDistSq = distSq;
                generalTarget = node;
            }
        }

        this.targetNode = generalTarget;

        if (closestNodeToAttack) {
            // Blocked by a node! Stop moving and attack it
            // Look at the blocking node
            this.mesh.lookAt(closestNodeToAttack.mesh.position);
            
            if (this.attackTimer <= 0) {
                this.attackTimer = 1.0;
                closestNodeToAttack.takeDamage(this.damage);
            }
        } else if (this.targetNode) {
            // Not blocked, move towards the general target
            const targetPos = this.targetNode.mesh.position;
            this.mesh.lookAt(targetPos);
            
            const dir = new THREE.Vector3().subVectors(targetPos, this.mesh.position).normalize();
            this.mesh.position.add(dir.multiplyScalar(this.speed * dt));
        }
    }

    takeDamage(dmg) {
        this.hp -= dmg;
        if (this.hp <= 0) {
            state.scene.remove(this.mesh);
            const idx = state.enemies.indexOf(this);
            if (idx > -1) state.enemies.splice(idx, 1);
            state.energy += 2 * difficulty.energyGen; // Reward scaled
        }
    }
}

export function triggerOrbitalStrike(wx, wz) {
    const strikePos = new THREE.Vector3(wx, 0.5, wz);
    const radius = 15;
    const radiusSq = radius * radius;
    
    // Kill everything in radius
    for (let i = state.enemies.length - 1; i >= 0; i--) {
        const e = state.enemies[i];
        if (e.mesh.position.distanceToSquared(strikePos) < radiusSq) {
            e.takeDamage(9999);
        }
    }
    
    // Visual Ring
    const ringGeo = new THREE.RingGeometry(0.1, radius, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(strikePos);
    ring.position.y = 1;
    state.scene.add(ring);
    
    // Animate ring fade
    let t = 0;
    const expand = () => {
        t += 0.05;
        if (t > 1) {
            state.scene.remove(ring);
        } else {
            ring.material.opacity = 0.8 * (1 - t);
            requestAnimationFrame(expand);
        }
    };
    expand();
}

function shootProjectile(fromPos, targetEnemy, damage, colorHex) {
    const projMat = new THREE.LineBasicMaterial({ color: colorHex });
    const geo = new THREE.BufferGeometry().setFromPoints([fromPos, fromPos]);
    const line = new THREE.Line(geo, projMat);
    state.scene.add(line);
    
    state.projectiles.push({
        mesh: line,
        pos: fromPos.clone(),
        target: targetEnemy,
        damage: damage,
        life: 0.1 // Just a flash
    });
}

export function updateProjectiles(dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const p = state.projectiles[i];
        p.life -= dt;
        
        if (p.life > 0 && p.target && p.target.hp > 0) {
            const pts = [p.pos, p.target.mesh.position.clone()];
            p.mesh.geometry.setFromPoints(pts);
        } else {
            if (p.target) p.target.takeDamage(p.damage);
            state.scene.remove(p.mesh);
            state.projectiles.splice(i, 1);
        }
    }
}
