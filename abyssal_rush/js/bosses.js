import * as THREE from 'three';
import { state, GAME_STATE } from './state.js';
import { scene, particles, telegraphs, ARENA_RADIUS, dirLight } from './core.js';
import { playSound } from './audio.js';

export class Boss {
    constructor(name, health, color) {
        this.name = name;
        this.health = health;
        this.maxHealth = health;
        this.color = color;
        this.pos = new THREE.Vector3(0, 0, -10);
        this.radius = 2;
        this.group = new THREE.Group();
        scene.add(this.group);
        this.state = 'idle';
        this.timer = 2;
        this.dead = false;
        this.lastAttack = '';
        document.getElementById('boss-ui').style.display = 'block';
        document.getElementById('boss-name').innerText = name;
        document.getElementById('boss-name').style.color = '#' + color.toString(16).padStart(6, '0');
        this.updateUI();
        playSound('boss_spawn');
    }

    updateUI() {
        document.getElementById('boss-health-bar').style.width = Math.max(0, (this.health / this.maxHealth) * 100) + '%';
    }

    takeDamage(amount) {
        if (this.dead) return;
        this.health -= amount;
        this.updateUI();
        if (this.health <= 0) this.die();
    }

    die() {
        if (this.dead) return;
        this.dead = true;
        playSound('boss_die');
        particles.emit(this.pos.clone().add(new THREE.Vector3(0, 2, 0)), this.color, 100, 10, 0.5, 2);
        scene.remove(this.group);
        telegraphs.clearAll();
        state.projectiles.forEach(p => { scene.remove(p.mesh); p.dispose(); });
        state.projectiles = [];
        state.currentBoss = null;
        document.getElementById('boss-ui').style.display = 'none';
        window.dispatchEvent(new CustomEvent('boss-defeated'));
    }

    dispose() {
        this.group.traverse(child => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
        });
    }

    update(dt) {}

    facePlayer(speed = 0.05) {
        if (!state.player) return;
        const dir = state.player.pos.clone().sub(this.pos);
        const targetRot = Math.atan2(dir.x, dir.z);
        let diff = targetRot - this.group.rotation.y;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.group.rotation.y += diff * speed;
    }

    moveTowardsPlayer(speed, dt) {
        if (!state.player) return;
        const dir = state.player.pos.clone().sub(this.pos).normalize();
        this.pos.addScaledVector(dir, speed * dt);
        this.clampToArena();
        this.group.position.copy(this.pos);
    }

    clampToArena() {
        const maxR = ARENA_RADIUS - this.radius;
        if (this.pos.length() > maxR) {
            this.pos.normalize().multiplyScalar(maxR);
        }
    }

    pickAttack(options) {
        let rand = Math.random();
        let pick = options[0].state;
        for (const opt of options) {
            if (opt.avoid === this.lastAttack && options.length > 1) continue;
            rand -= opt.weight;
            if (rand <= 0) { pick = opt.state; break; }
        }
        this.lastAttack = pick;
        return pick;
    }
}

export class Projectile {
    constructor(pos, vel, radius, damage, color) {
        this.pos = pos.clone();
        this.vel = vel.clone();
        this.radius = radius;
        this.damage = damage;
        const geo = new THREE.SphereGeometry(radius, 12, 12);
        const mat = new THREE.MeshBasicMaterial({ color });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.copy(this.pos);
        scene.add(this.mesh);
        this.life = 5;
    }
    update(dt) {
        this.pos.addScaledVector(this.vel, dt);
        this.mesh.position.copy(this.pos);
        this.life -= dt;
        if (state.player && this.pos.distanceTo(state.player.pos) < this.radius + state.player.radius) {
            state.player.takeDamage(this.damage * state.difficulty.damage);
            this.life = 0;
        }
        if (this.pos.y < -1 || this.life <= 0) {
            scene.remove(this.mesh);
            return false;
        }
        return true;
    }
    dispose() {
        if (this.mesh.geometry) this.mesh.geometry.dispose();
        if (this.mesh.material) this.mesh.material.dispose();
    }
}

export class Boss1 extends Boss {
    constructor() {
        super("Karn, The Blood-Soaked", 300, 0xff2222);
        const geo = new THREE.BoxGeometry(3, 4, 3);
        const mat = new THREE.MeshPhysicalMaterial({ color: 0xff2222, emissive: 0x440000, roughness: 0.1, metalness: 0.8 });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.y = 2;
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        for (let i = 0; i < 4; i++) {
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1, 4), mat);
            spike.position.set(i < 2 ? -1.6 : 1.6, 3.5, i % 2 === 0 ? -1 : 1);
            this.group.add(spike);
        }
        this.group.position.copy(this.pos);
    }
    update(dt) {
        if (this.dead) return;
        this.facePlayer();
        this.timer -= dt;
        if (this.timer <= 0) {
            if (this.state === 'idle') {
                const dist = this.pos.distanceTo(state.player.pos);
                const attack = this.pickAttack([
                    { state: 'leap_prep', weight: dist > 15 ? 0.5 : 0.2, avoid: 'leap_prep' },
                    { state: 'chasing', weight: 0.3 },
                    { state: 'attack_prep', weight: dist < 12 ? 0.5 : 0.2, avoid: 'attack_prep' }
                ]);
                if (attack === 'leap_prep') {
                    this.state = 'leap_prep';
                    this.timer = 1.2;
                    telegraphs.createCircle(state.player.pos, 5, 1.2, 0xff0000);
                    this.leapTarget = state.player.pos.clone();
                } else if (attack === 'chasing') {
                    this.state = 'chasing';
                    this.timer = 2;
                } else {
                    this.state = 'attack_prep';
                    this.timer = 1.0;
                    telegraphs.createCircle(this.pos, 7, 1.0, 0xff0000);
                }
            } else if (this.state === 'leap_prep') {
                particles.emit(this.pos, 0xff0000, 30, 10, 0.5, 0.5);
                this.pos.copy(this.leapTarget);
                this.clampToArena();
                this.group.position.copy(this.pos);
                particles.emit(this.pos, 0xff0000, 100, 20, 0.6, 0.8);
                if (this.pos.distanceTo(state.player.pos) < 5) state.player.takeDamage(40 * state.difficulty.damage);
                playSound('damage');
                this.state = 'idle';
                this.timer = 1.5;
            } else if (this.state === 'chasing') {
                this.state = 'idle';
                this.timer = 0.5;
            } else if (this.state === 'attack_prep') {
                if (this.pos.distanceTo(state.player.pos) < 7) state.player.takeDamage(30 * state.difficulty.damage);
                particles.emit(this.pos, 0xff0000, 50, 15, 0.4, 0.5);
                this.state = 'idle';
                this.timer = 2.0;
            }
        }
        if (this.state === 'chasing') this.moveTowardsPlayer(8, dt);
    }
}

export class Boss2 extends Boss {
    constructor() {
        super("Vesper, The Venomous", 350, 0x22ff22);
        const geo = new THREE.CylinderGeometry(1.5, 2.5, 5, 16);
        const mat = new THREE.MeshPhysicalMaterial({ color: 0x22ff22, emissive: 0x004400, metalness: 0.5, roughness: 0.1 });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.y = 2.5;
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        for (let i = 0; i < 3; i++) {
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00ff00 }));
            orb.position.set(Math.cos(i * 2) * 2, 4, Math.sin(i * 2) * 2);
            this.group.add(orb);
        }
        this.group.position.copy(this.pos);
        this.burstCount = 0;
    }
    update(dt) {
        if (this.dead) return;
        this.facePlayer(0.1);
        this.timer -= dt;
        if (this.timer <= 0) {
            if (this.state === 'idle') {
                const attack = this.pickAttack([
                    { state: 'shooting', weight: 0.4 },
                    { state: 'spread_shot', weight: 0.3, avoid: 'spread_shot' },
                    { state: 'relocating', weight: 0.3 }
                ]);
                if (attack === 'shooting') {
                    this.state = 'shooting';
                    this.burstCount = 3;
                    this.timer = 0.2;
                } else if (attack === 'spread_shot') {
                    this.state = 'spread_shot';
                    this.timer = 0.5;
                } else {
                    this.state = 'relocating';
                    const angle = Math.random() * Math.PI * 2;
                    const r = 10 + Math.random() * 15;
                    this.targetPos = new THREE.Vector3(Math.cos(angle) * r, 0, Math.sin(angle) * r);
                    this.timer = 2.0;
                }
            } else if (this.state === 'shooting') {
                const dir = state.player.pos.clone().sub(this.pos).normalize();
                dir.y = 0;
                state.projectiles.push(new Projectile(this.pos.clone().add(new THREE.Vector3(0, 2, 0)), dir.multiplyScalar(22), 0.5, 20, 0x22ff22));
                playSound('dodge');
                this.burstCount--;
                if (this.burstCount > 0) this.timer = 0.4;
                else { this.state = 'idle'; this.timer = 1.5; }
            } else if (this.state === 'spread_shot') {
                for (let i = -2; i <= 2; i++) {
                    const dir = state.player.pos.clone().sub(this.pos).normalize();
                    dir.y = 0;
                    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.3);
                    state.projectiles.push(new Projectile(this.pos.clone().add(new THREE.Vector3(0, 2, 0)), dir.multiplyScalar(18), 0.4, 15, 0x55ff55));
                }
                playSound('swing');
                this.state = 'idle';
                this.timer = 2.0;
            } else if (this.state === 'relocating') {
                this.state = 'idle';
                this.timer = 1.0;
            }
        }
        if (this.state === 'relocating') {
            const dir = this.targetPos.clone().sub(this.pos).normalize();
            this.pos.addScaledVector(dir, 15 * dt);
            this.clampToArena();
            this.group.position.copy(this.pos);
            if (this.pos.distanceTo(this.targetPos) < 1) this.timer = 0;
        }
    }
}

export class Boss3 extends Boss {
    constructor() {
        super("Aura, The Storm", 400, 0x2222ff);
        const geo = new THREE.SphereGeometry(2, 32, 32);
        const mat = new THREE.MeshPhysicalMaterial({ color: 0x2222ff, emissive: 0x000066, roughness: 0.1, metalness: 0.9 });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.y = 2;
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.1, 16, 64), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
        ring.rotation.x = Math.PI / 2;
        this.mesh.add(ring);
        this.group.position.copy(this.pos);
    }
    update(dt) {
        if (this.dead) return;
        this.mesh.rotation.z += dt * 2;
        this.timer -= dt;
        particles.emit(this.pos.clone().add(new THREE.Vector3(Math.cos(Date.now() * 0.005) * 3, 2, Math.sin(Date.now() * 0.005) * 3)), 0x4444ff, 2, 2, 0.2, 0.5);
        if (this.timer <= 0) {
            if (this.state === 'idle') {
                const attack = this.pickAttack([
                    { state: 'dash_prep', weight: 0.5 },
                    { state: 'lightning_prep', weight: 0.5, avoid: 'lightning_prep' }
                ]);
                if (attack === 'dash_prep') {
                    this.state = 'dash_prep';
                    this.dashDir = state.player.pos.clone().sub(this.pos).normalize();
                    this.dashDir.y = 0;
                    telegraphs.createCircle(this.pos, 3, 0.8, 0x2222ff);
                    this.timer = 0.8;
                } else {
                    this.state = 'lightning_prep';
                    this.timer = 1.5;
                    this.strikePos = state.player.pos.clone();
                    telegraphs.createCircle(this.strikePos, 4, 1.5, 0x00ffff);
                }
            } else if (this.state === 'dash_prep') {
                this.state = 'dashing';
                this.timer = 0.5;
                playSound('swing');
            } else if (this.state === 'dashing') {
                this.state = 'idle';
                this.timer = 1.2;
            } else if (this.state === 'lightning_prep') {
                particles.emit(this.strikePos, 0x00ffff, 100, 30, 0.3, 0.6);
                playSound('meteor');
                if (state.player.pos.distanceTo(this.strikePos) < 4) state.player.takeDamage(35 * state.difficulty.damage);
                this.state = 'idle';
                this.timer = 1.5;
            }
        }
        if (this.state === 'idle') {
            this.facePlayer();
            this.moveTowardsPlayer(4, dt);
        } else if (this.state === 'dashing') {
            this.pos.addScaledVector(this.dashDir, 40 * dt);
            if (this.pos.distanceTo(state.player.pos) < 3) state.player.takeDamage(25 * state.difficulty.damage);
            this.clampToArena();
            if (this.pos.length() > ARENA_RADIUS - this.radius) this.timer = 0;
            this.group.position.copy(this.pos);
        }
    }
}

export class Boss4 extends Boss {
    constructor() {
        super("Nox, The Voidweaver", 450, 0xaa22aa);
        const geo = new THREE.IcosahedronGeometry(2, 1);
        const mat = new THREE.MeshPhysicalMaterial({ color: 0xaa22aa, emissive: 0x440044, metalness: 0.8, roughness: 0.1 });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.y = 3;
        this.mesh.castShadow = true;
        this.group.add(this.mesh);
        for (let i = 0; i < 6; i++) {
            const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.5), mat);
            const angle = (i / 6) * Math.PI * 2;
            shard.position.set(Math.cos(angle) * 3, 0, Math.sin(angle) * 3);
            this.mesh.add(shard);
        }
        this.group.position.copy(this.pos);
        this.laserMesh = null;
    }
    update(dt) {
        if (this.dead) return;
        this.mesh.rotation.x += dt;
        this.mesh.rotation.y += dt * 0.5;
        this.timer -= dt;
        if (this.timer <= 0) {
            if (this.state === 'idle') {
                const attack = this.pickAttack([
                    { state: 'teleport', weight: 0.3 },
                    { state: 'laser_prep', weight: 0.35, avoid: 'laser_prep' },
                    { state: 'void_orbs', weight: 0.35 }
                ]);
                if (attack === 'teleport') {
                    particles.emit(this.pos, 0xaa22aa, 30, 5, 0.3, 1);
                    const angle = Math.random() * Math.PI * 2;
                    this.pos.set(Math.cos(angle) * 18, 0, Math.sin(angle) * 18);
                    this.clampToArena();
                    this.group.position.copy(this.pos);
                    particles.emit(this.pos, 0xaa22aa, 30, 5, 0.3, 1);
                    this.timer = 0.8;
                } else if (attack === 'laser_prep') {
                    this.state = 'laser_prep';
                    this.facePlayer(1);
                    this.laserDir = state.player.pos.clone().sub(this.pos).normalize();
                    this.laserDir.y = 0;
                    const lineGeo = new THREE.PlaneGeometry(0.5, 50);
                    const lineMat = new THREE.MeshBasicMaterial({ color: 0xaa22aa, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
                    this.laserMesh = new THREE.Mesh(lineGeo, lineMat);
                    this.laserMesh.rotation.x = -Math.PI / 2;
                    this.laserMesh.position.copy(this.pos);
                    this.laserMesh.position.addScaledVector(this.laserDir, 25);
                    this.laserMesh.position.y = 0.2;
                    this.laserMesh.rotation.z = -Math.atan2(this.laserDir.z, this.laserDir.x) - Math.PI / 2;
                    scene.add(this.laserMesh);
                    this.timer = 1.2;
                } else {
                    this.state = 'void_orbs';
                    this.timer = 0.5;
                }
            } else if (this.state === 'laser_prep') {
                this.state = 'laser_fire';
                this.laserMesh.material.opacity = 1.0;
                this.laserMesh.scale.set(4, 1, 1);
                playSound('meteor');
                const toPlayer = state.player.pos.clone().sub(this.pos);
                toPlayer.y = 0;
                const proj = toPlayer.clone().projectOnVector(this.laserDir);
                const distToLine = toPlayer.clone().sub(proj).length();
                if (proj.dot(this.laserDir) > 0 && distToLine < 2.5) state.player.takeDamage(45 * state.difficulty.damage);
                this.timer = 0.6;
            } else if (this.state === 'laser_fire') {
                if (this.laserMesh) {
                    scene.remove(this.laserMesh);
                    this.laserMesh.geometry.dispose();
                    this.laserMesh.material.dispose();
                    this.laserMesh = null;
                }
                this.state = 'idle';
                this.timer = 1.0;
            } else if (this.state === 'void_orbs') {
                for (let i = 0; i < 3; i++) {
                    const dir = state.player.pos.clone().sub(this.pos).normalize();
                    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - 1) * 0.5);
                    state.projectiles.push(new Projectile(this.pos.clone().add(new THREE.Vector3(0, 3, 0)), dir.multiplyScalar(15), 1.0, 25, 0x440044));
                }
                playSound('dodge');
                this.state = 'idle';
                this.timer = 2.0;
            }
        }
    }
    die() {
        if (this.laserMesh) {
            scene.remove(this.laserMesh);
            this.laserMesh.geometry.dispose();
            this.laserMesh.material.dispose();
            this.laserMesh = null;
        }
        super.die();
    }
}

export class Boss5 extends Boss {
    constructor() {
        super("Oblivion, The Sovereign", 600, 0xffaa00);
        this.phase = 1;
        this.coreGeo = new THREE.IcosahedronGeometry(2.5, 0);
        this.coreMat = new THREE.MeshPhysicalMaterial({ color: 0x222222, emissive: 0x331100, roughness: 0.1, metalness: 1.0, clearcoat: 1.0 });
        this.mesh = new THREE.Mesh(this.coreGeo, this.coreMat);
        this.mesh.position.y = 3;
        this.mesh.castShadow = true;
        this.spikes = new THREE.Group();
        for (let i = 0; i < 8; i++) {
            const sGeo = new THREE.ConeGeometry(0.4, 3, 4);
            const sMat = new THREE.MeshPhysicalMaterial({ color: 0xffaa00, emissive: 0x442200 });
            const s = new THREE.Mesh(sGeo, sMat);
            s.position.x = 4.5;
            const pivot = new THREE.Group();
            pivot.rotation.y = (i / 8) * Math.PI * 2;
            pivot.add(s);
            this.spikes.add(pivot);
        }
        this.mesh.add(this.spikes);
        this.group.add(this.mesh);
        this.group.position.copy(this.pos);
        this.radius = 3.5;
    }
    takeDamage(amount) {
        if (this.state === 'transitioning' || this.dead) return;
        super.takeDamage(amount);
        if (this.phase === 1 && this.health <= this.maxHealth / 2) this.triggerPhase2();
    }
    triggerPhase2() {
        this.phase = 2;
        this.state = 'transitioning';
        this.timer = 4.0;
        playSound('phase_transition');
        document.getElementById('boss-name').innerText = "Oblivion, Unbound";
        document.getElementById('boss-name').style.color = '#ff3300';
        this.coreMat.emissive.setHex(0x990000);
        this.coreMat.color.setHex(0x110000);
        scene.background = new THREE.Color(0x330000);
        scene.fog.color = new THREE.Color(0x330000);
        dirLight.color.setHex(0xff4444);
        particles.emit(this.pos, 0xff0000, 300, 20, 0.8, 4);
    }
    update(dt) {
        if (this.dead) return;
        this.mesh.rotation.y += dt * (this.phase === 1 ? 1 : 3);
        this.mesh.position.y = 3 + Math.sin(Date.now() * 0.002) * 0.8;
        if (this.state === 'transitioning') {
            this.timer -= dt;
            this.spikes.rotation.x += dt * 8;
            if (this.timer <= 0) { this.state = 'idle'; this.timer = 1.0; }
            return;
        }
        this.facePlayer(0.05);
        this.timer -= dt;
        if (this.phase === 1) {
            if (this.timer <= 0) {
                if (this.state === 'idle') {
                    const dist = this.pos.distanceTo(state.player.pos);
                    const attack = this.pickAttack([
                        { state: 'slam_prep', weight: dist < 12 ? 0.5 : 0.25, avoid: 'slam_prep' },
                        { state: 'shoot_spikes', weight: 0.35 },
                        { state: 'energy_wave', weight: 0.3, avoid: 'energy_wave' }
                    ]);
                    if (attack === 'slam_prep') {
                        this.state = 'slam_prep';
                        telegraphs.createCircle(this.pos, 10, 1.2, 0xffaa00);
                        this.timer = 1.2;
                    } else if (attack === 'shoot_spikes') {
                        this.state = 'shoot_spikes';
                        this.burstCount = 6;
                        this.timer = 0.1;
                    } else {
                        this.state = 'energy_wave';
                        this.timer = 1.0;
                        telegraphs.createCircle(this.pos, 15, 1.0, 0xff5500);
                    }
                } else if (this.state === 'slam_prep') {
                    if (this.pos.distanceTo(state.player.pos) < 10) state.player.takeDamage(40 * state.difficulty.damage);
                    particles.emit(this.pos, 0xffaa00, 150, 25, 0.5, 0.8);
                    playSound('damage');
                    this.state = 'idle';
                    this.timer = 1.5;
                } else if (this.state === 'shoot_spikes') {
                    const dir = state.player.pos.clone().sub(this.pos).normalize();
                    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.8);
                    dir.y = 0;
                    state.projectiles.push(new Projectile(this.pos.clone().add(new THREE.Vector3(0, 3, 0)), dir.multiplyScalar(28), 0.7, 20, 0xffaa00));
                    this.burstCount--;
                    if (this.burstCount > 0) this.timer = 0.15;
                    else { this.state = 'idle'; this.timer = 1.2; }
                } else if (this.state === 'energy_wave') {
                    if (this.pos.distanceTo(state.player.pos) < 15) state.player.takeDamage(30 * state.difficulty.damage);
                    particles.emit(this.pos, 0xff5500, 200, 15, 0.4, 0.5);
                    playSound('hit');
                    this.state = 'idle';
                    this.timer = 2.0;
                }
            }
            if (this.state === 'idle') this.moveTowardsPlayer(5, dt);
        } else {
            this.spikes.rotation.y += dt * 5;
            if (this.timer <= 0) {
                if (this.state === 'idle') {
                    const attack = this.pickAttack([
                        { state: 'meteor_mark', weight: 0.35 },
                        { state: 'dash_prep', weight: 0.35, avoid: 'dash_prep' },
                        { state: 'barrage', weight: 0.3 }
                    ]);
                    if (attack === 'meteor_mark') {
                        this.state = 'meteor_mark';
                        this.meteorTarget = state.player.pos.clone();
                        telegraphs.createCircle(this.meteorTarget, 7, 1.5, 0xff0000);
                        playSound('meteor');
                        this.timer = 1.5;
                    } else if (attack === 'dash_prep') {
                        this.state = 'dash_prep';
                        this.dashDir = state.player.pos.clone().sub(this.pos).normalize();
                        this.dashDir.y = 0;
                        telegraphs.createCircle(this.pos, 5, 0.6, 0xff3300);
                        this.timer = 0.6;
                    } else {
                        this.state = 'barrage';
                        this.burstCount = 10;
                        this.timer = 0.05;
                    }
                } else if (this.state === 'meteor_mark') {
                    particles.emit(this.meteorTarget, 0xff3300, 200, 30, 1.2, 1.2);
                    playSound('damage');
                    if (state.player.pos.distanceTo(this.meteorTarget) < 7) state.player.takeDamage(55 * state.difficulty.damage);
                    this.state = 'idle';
                    this.timer = 0.8;
                } else if (this.state === 'dash_prep') {
                    this.state = 'dashing';
                    this.timer = 0.4;
                    playSound('swing');
                } else if (this.state === 'dashing') {
                    this.state = 'idle';
                    this.timer = 0.8;
                } else if (this.state === 'barrage') {
                    const dir = state.player.pos.clone().sub(this.pos).normalize();
                    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 1.5);
                    state.projectiles.push(new Projectile(this.pos.clone().add(new THREE.Vector3(0, 3, 0)), dir.multiplyScalar(35), 0.5, 10, 0xff0000));
                    this.burstCount--;
                    if (this.burstCount > 0) this.timer = 0.1;
                    else { this.state = 'idle'; this.timer = 1.5; }
                }
            }
            if (this.state === 'idle') this.moveTowardsPlayer(8, dt);
            else if (this.state === 'dashing') {
                this.pos.addScaledVector(this.dashDir, 50 * dt);
                if (this.pos.distanceTo(state.player.pos) < 5) state.player.takeDamage(35 * state.difficulty.damage);
                this.clampToArena();
                this.group.position.copy(this.pos);
            }
        }
    }
    die() {
        super.die();
        scene.background = new THREE.Color(0x05050a);
        scene.fog.color = new THREE.Color(0x05050a);
        dirLight.color.setHex(0xaaccff);
    }
}
