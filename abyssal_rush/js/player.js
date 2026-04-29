import * as THREE from 'three';
import { state, GAME_STATE } from './state.js';
import { scene, camera, ARENA_RADIUS, particles } from './core.js';
import { playSound } from './audio.js';
import { keys, cameraRotation } from './input.js';

export class Player {
    constructor() {
        const diff = state.difficulty;
        this.health = 100 * diff.hp;
        this.maxHealth = 100 * diff.hp;
        this.stamina = 100;
        this.maxStamina = 100;
        this.pos = new THREE.Vector3(0, 0, 15);
        this.vel = new THREE.Vector3();
        this.speed = 8 * diff.speed;
        this.sprintMultiplier = 1.6;
        this.radius = 0.5;
        this.isRolling = false;
        this.isAttacking = false;
        this.rollTimer = 0;
        this.attackTimer = 0;
        this.invulnerableTimer = 0;
        this.dead = false;

        this.group = new THREE.Group();
        scene.add(this.group);

        const bodyGeo = new THREE.CapsuleGeometry(0.5, 1, 4, 8);
        const bodyMat = new THREE.MeshPhysicalMaterial({
            color: 0x0088ff, roughness: 0.05, metalness: 0.9,
            emissive: 0x002244, clearcoat: 1.0
        });
        this.mesh = new THREE.Mesh(bodyGeo, bodyMat);
        this.mesh.position.y = 1;
        this.mesh.castShadow = true;
        this.group.add(this.mesh);

        const visorGeo = new THREE.BoxGeometry(0.6, 0.2, 0.2);
        const visorMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
        const visor = new THREE.Mesh(visorGeo, visorMat);
        visor.position.set(0, 1.4, 0.4);
        this.group.add(visor);

        const accentGeo = new THREE.BoxGeometry(0.1, 0.5, 0.1);
        const accentMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
        const leftAccent = new THREE.Mesh(accentGeo, accentMat);
        leftAccent.position.set(-0.5, 1, 0);
        this.group.add(leftAccent);
        const rightAccent = leftAccent.clone();
        rightAccent.position.set(0.5, 1, 0);
        this.group.add(rightAccent);

        const wpGeo = new THREE.BoxGeometry(0.2, 2.5, 0.4);
        const wpMat = new THREE.MeshPhysicalMaterial({
            color: 0xaaaaaa, metalness: 0.9, roughness: 0.1,
            emissive: 0x004488, emissiveIntensity: 2
        });
        this.weapon = new THREE.Mesh(wpGeo, wpMat);
        this.weapon.position.set(0.6, 1, 0.3);
        this.group.add(this.weapon);

        this.updateUI();
    }

    update(dt) {
        if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;
        if (this.rollTimer > 0) {
            this.rollTimer -= dt;
            if (this.rollTimer <= 0) this.isRolling = false;
        }
        if (this.attackTimer > 0) {
            this.attackTimer -= dt;
            if (this.attackTimer <= 0) {
                this.isAttacking = false;
                this.weapon.rotation.set(0, 0, 0);
                this.weapon.position.set(0.6, 1, 0.3);
            } else {
                this.weapon.rotation.x = -Math.PI / 2 * Math.sin((1 - this.attackTimer / 0.3) * Math.PI);
            }
        }

        if (!this.isRolling && !keys.shift && !this.isAttacking) {
            this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt);
            this.updateUI();
        }

        if (!this.isRolling && !this.isAttacking) {
            const moveDir = new THREE.Vector3();
            if (keys.w) moveDir.z -= 1;
            if (keys.s) moveDir.z += 1;
            if (keys.a) moveDir.x -= 1;
            if (keys.d) moveDir.x += 1;

            if (moveDir.lengthSq() > 0) {
                moveDir.normalize();
                moveDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraRotation.x);
                let currentSpeed = this.speed;
                if (keys.shift && this.stamina > 0) {
                    currentSpeed *= this.sprintMultiplier;
                    this.stamina -= 15 * dt;
                    this.updateUI();
                }
                this.vel.copy(moveDir).multiplyScalar(currentSpeed);
                this.group.rotation.y = Math.atan2(moveDir.x, moveDir.z);
            } else {
                this.vel.set(0, 0, 0);
            }
        }

        this.pos.addScaledVector(this.vel, dt);
        if (this.pos.length() > ARENA_RADIUS - this.radius) {
            this.pos.normalize().multiplyScalar(ARENA_RADIUS - this.radius);
        }
        this.group.position.copy(this.pos);

        const camOffset = new THREE.Vector3(0, 4, 10);
        camOffset.applyAxisAngle(new THREE.Vector3(1, 0, 0), cameraRotation.y);
        camOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraRotation.x);
        camera.position.copy(this.pos).add(camOffset);
        camera.lookAt(this.pos.clone().add(new THREE.Vector3(0, 1, 0)));
    }

    roll() {
        if (this.stamina >= 25 && !this.isRolling && !this.isAttacking) {
            this.stamina -= 25;
            this.updateUI();
            this.isRolling = true;
            this.rollTimer = 0.5;
            this.invulnerableTimer = 0.4;
            playSound('dodge');
            const rollDir = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
            this.vel.copy(rollDir).multiplyScalar(this.speed * 2.5);
        }
    }

    attack(type) {
        const cost = type === 'heavy' ? 25 : 15;
        if (this.stamina >= cost && !this.isRolling && !this.isAttacking) {
            this.stamina -= cost;
            this.updateUI();
            this.isAttacking = true;
            this.attackTimer = type === 'heavy' ? 0.6 : 0.3;
            this.vel.set(0, 0, 0);
            playSound('swing');

            if (state.currentBoss) {
                const dist = this.pos.distanceTo(state.currentBoss.pos);
                const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
                const dirToBoss = state.currentBoss.pos.clone().sub(this.pos).normalize();
                const dot = forward.dot(dirToBoss);

                if (dist < state.currentBoss.radius + 3 && dot > 0.5) {
                    const dmg = type === 'heavy' ? 25 : 10;
                    state.currentBoss.takeDamage(dmg);
                    particles.emit(state.currentBoss.pos.clone().add(new THREE.Vector3(0, 2, 0)), 0xffffff, 20, 5, 0.2, 0.5);
                    playSound('hit');
                }
            }
        }
    }

    takeDamage(amount) {
        if (this.invulnerableTimer > 0 || this.dead || state.currentState !== GAME_STATE.PLAYING) return;
        this.health -= amount;
        this.updateUI();
        playSound('damage');
        const flash = document.getElementById('damage-flash');
        flash.style.opacity = '0.5';
        setTimeout(() => flash.style.opacity = '0', 100);
        if (this.health <= 0) {
            this.dead = true;
            window.dispatchEvent(new CustomEvent('player-died'));
        } else {
            this.invulnerableTimer = 0.5;
        }
    }

    updateUI() {
        document.getElementById('health-bar').style.width = Math.max(0, (this.health / this.maxHealth) * 100) + '%';
        document.getElementById('stamina-bar').style.width = Math.max(0, (this.stamina / this.maxStamina) * 100) + '%';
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
}
