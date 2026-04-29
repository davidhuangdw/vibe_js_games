import * as THREE from 'three';
import { grid, getGridKey, updateConnectivity, gridToWorld } from './grid.js';

export const state = {
    energy: 150,
    wave: 0,
    coreHealth: 100,
    gameOver: false,
    isPlaying: false,
    nodes: [],
    enemies: [],
    projectiles: [],
    effects: [],
    scene: null
};

export const difficulty = {
    multiplier: 0.7,
    energyGen: 1.5,
    enemyHp: 0.8
};

export const NODE_TYPES = {
    core: { cost: 0, hp: 100, color: 0x00f0ff, range: 0, damage: 0 },
    blaster: { cost: 50, hp: 30, color: 0xff3366, range: 10, damage: 10, fireRate: 1 },
    generator: { cost: 100, hp: 20, color: 0x33ffcc, range: 0, damage: 0 },
    wall: { cost: 25, hp: 150, color: 0xcccccc, range: 0, damage: 0 },
    sniper: { cost: 150, hp: 20, color: 0xffaa00, range: 30, damage: 80, fireRate: 3.5 },
    pulse: { cost: 120, hp: 50, color: 0xaa33ff, range: 7, damage: 5, fireRate: 0.5 },
    strike: { cost: 300 }
};

const boxGeo = new THREE.BoxGeometry(1.8, 1, 1.8);
const enemyGeo = new THREE.ConeGeometry(0.6, 1.5, 4);
enemyGeo.rotateX(Math.PI / 2);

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
        if (type === 'core') matArgs.emissive = new THREE.Color(this.stats.color);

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
            return;
        }
        this.mesh.material.opacity = 0.9;

        if (this.type === 'blaster' || this.type === 'sniper') {
            this.fireTimer -= dt;
            if (this.fireTimer <= 0) {
                let target = null;
                let minDist = this.stats.range * this.stats.range;
                for (const e of state.enemies) {
                    if (e.dead) continue;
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
                const rangeSq = this.stats.range * this.stats.range;
                let hasTarget = false;
                for (const e of state.enemies) {
                    if (e.dead) continue;
                    if (this.mesh.position.distanceToSquared(e.mesh.position) < rangeSq) {
                        shootProjectile(this.mesh.position, e, this.stats.damage, this.stats.color);
                        hasTarget = true;
                    }
                }
                if (hasTarget) {
                    const ringGeo = new THREE.RingGeometry(0.1, this.stats.range, 32);
                    const ringMat = new THREE.MeshBasicMaterial({
                        color: this.stats.color, side: THREE.DoubleSide, transparent: true, opacity: 0.3, depthWrite: false
                    });
                    const ring = new THREE.Mesh(ringGeo, ringMat);
                    ring.rotation.x = -Math.PI / 2;
                    ring.position.copy(this.mesh.position);
                    ring.position.y = 0.2;
                    state.scene.add(ring);
                    state.effects.push({ mesh: ring, life: 0.4, maxLife: 0.4, type: 'ring' });
                }
            }
        } else if (this.type === 'generator') {
            this.genTimer -= dt;
            if (this.genTimer <= 0) {
                this.genTimer = 1.0;
                state.energy += 5 * difficulty.energyGen;
            }
        }
    }

    takeDamage(dmg) {
        this.hp -= dmg;
        if (this.hp <= 0) this.destroy();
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
        this.maxHp = hp;
        this.speed = speed;
        this.damage = 10;
        this.attackTimer = 0;
        this.targetNode = null;
        this.dead = false;

        const mat = new THREE.MeshStandardMaterial({ color: 0xff00ff, roughness: 0.5, emissive: 0x330033 });
        this.mesh = new THREE.Mesh(enemyGeo, mat);
        this.mesh.position.set(x, 0.5, z);
        this.mesh.castShadow = true;

        state.scene.add(this.mesh);
        state.enemies.push(this);
    }

    update(dt) {
        if (this.dead) return;
        this.attackTimer -= dt;

        let closestNodeToAttack = null;
        let minDistSqToAttack = 3.0;
        let globalMinDistSq = Infinity;
        let generalTarget = null;

        for (const node of state.nodes) {
            const distSq = this.mesh.position.distanceToSquared(node.mesh.position);
            if (distSq < minDistSqToAttack) {
                minDistSqToAttack = distSq;
                closestNodeToAttack = node;
            }
            if (node.connected && distSq < globalMinDistSq) {
                globalMinDistSq = distSq;
                generalTarget = node;
            }
        }

        this.targetNode = generalTarget;

        if (closestNodeToAttack) {
            this.mesh.lookAt(closestNodeToAttack.mesh.position);
            if (this.attackTimer <= 0) {
                this.attackTimer = 1.0;
                closestNodeToAttack.takeDamage(this.damage);
            }
        } else if (this.targetNode) {
            const targetPos = this.targetNode.mesh.position;
            this.mesh.lookAt(targetPos);
            const dir = new THREE.Vector3().subVectors(targetPos, this.mesh.position).normalize();
            this.mesh.position.addScaledVector(dir, this.speed * dt);
        }
    }

    takeDamage(dmg) {
        if (this.dead) return;
        this.hp -= dmg;
        if (this.hp <= 0) {
            this.dead = true;
            state.scene.remove(this.mesh);
            const idx = state.enemies.indexOf(this);
            if (idx > -1) state.enemies.splice(idx, 1);
            state.energy += 2 * difficulty.energyGen;

            const burstGeo = new THREE.SphereGeometry(0.1, 8, 8);
            const burstMat = new THREE.MeshBasicMaterial({ color: 0xff00ff });
            for (let i = 0; i < 6; i++) {
                const p = new THREE.Mesh(burstGeo, burstMat);
                p.position.copy(this.mesh.position);
                state.scene.add(p);
                const vel = new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8);
                state.effects.push({ mesh: p, life: 0.6, maxLife: 0.6, type: 'particle', vel });
            }
        }
    }
}

export function triggerOrbitalStrike(wx, wz) {
    const strikePos = new THREE.Vector3(wx, 0.5, wz);
    const radius = 15;
    const radiusSq = radius * radius;

    for (let i = state.enemies.length - 1; i >= 0; i--) {
        const e = state.enemies[i];
        if (!e.dead && e.mesh.position.distanceToSquared(strikePos) < radiusSq) {
            e.takeDamage(9999);
        }
    }

    const ringGeo = new THREE.RingGeometry(0.1, radius, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffaa00, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(strikePos);
    ring.position.y = 1;
    state.scene.add(ring);
    state.effects.push({ mesh: ring, life: 1.0, maxLife: 1.0, type: 'ring' });

    const flashGeo = new THREE.SphereGeometry(2, 16, 16);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.8 });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.copy(strikePos);
    flash.position.y = 3;
    state.scene.add(flash);
    state.effects.push({ mesh: flash, life: 0.5, maxLife: 0.5, type: 'flash' });
}

export function updateEffects(dt) {
    for (let i = state.effects.length - 1; i >= 0; i--) {
        const e = state.effects[i];
        e.life -= dt;
        const progress = 1 - (e.life / e.maxLife);

        if (e.type === 'ring') {
            e.mesh.material.opacity = 0.8 * (1 - progress);
            const scale = 1 + progress * 0.5;
            e.mesh.scale.set(scale, scale, scale);
        } else if (e.type === 'flash') {
            e.mesh.material.opacity = 0.8 * (1 - progress);
            e.mesh.scale.setScalar(1 + progress * 3);
        } else if (e.type === 'particle') {
            e.mesh.position.addScaledVector(e.vel, dt);
            e.vel.y -= 15 * dt;
            e.mesh.material.opacity = 1 - progress;
            e.mesh.scale.setScalar(1 - progress * 0.5);
        }

        if (e.life <= 0) {
            state.scene.remove(e.mesh);
            if (e.mesh.geometry) e.mesh.geometry.dispose();
            if (e.mesh.material) e.mesh.material.dispose();
            state.effects.splice(i, 1);
        }
    }
}

function shootProjectile(fromPos, targetEnemy, damage, colorHex) {
    const projMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.8 });
    const geo = new THREE.BufferGeometry().setFromPoints([fromPos.clone(), fromPos.clone()]);
    const line = new THREE.Line(geo, projMat);
    state.scene.add(line);

    state.projectiles.push({
        mesh: line,
        pos: fromPos.clone(),
        target: targetEnemy,
        damage,
        life: 0.12,
        hit: false
    });
}

export function updateProjectiles(dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const p = state.projectiles[i];
        p.life -= dt;

        if (p.life > 0 && p.target && !p.target.dead) {
            const pts = [p.pos, p.target.mesh.position.clone()];
            p.mesh.geometry.setFromPoints(pts);
        } else {
            if (!p.hit && p.target && !p.target.dead) {
                p.target.takeDamage(p.damage);
                p.hit = true;
            }
            state.scene.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mesh.material.dispose();
            state.projectiles.splice(i, 1);
        }
    }
}
