import * as THREE from 'three';
import { scene, trackPath, camera } from './core.js';
import { playSkid } from './audio.js';

export class Bike {
    constructor(bikeData, riderData, isAI = false) {
        this.bikeData = bikeData;
        this.riderData = riderData;
        this.isAI = isAI;
        
        this.group = new THREE.Group();
        this.bikeGroup = new THREE.Group();
        this.riderGroup = new THREE.Group();
        
        this.group.add(this.bikeGroup);
        this.group.add(this.riderGroup);
        scene.add(this.group);

        this.buildModel();

        // Physics/Movement state
        this.progress = 0; // 0 to 1 along the track
        this.prevProgress = 0;
        this.lap = 1;
        this.speed = 0;    // units per second
        this.maxSpeed = bikeData.speed / 2; // scale down for engine units
        this.accel = bikeData.accel * 2;
        this.leanAngle = 0;
        this.wheelieAngle = 0;
        this.offset = isAI ? (Math.random() * 10 - 5) : 0; // distance from track center line
        this.targetOffset = this.offset;
        this.aiReactionTimer = 0;
        
        // Particles
        this.smokeParticles = [];
        this.smokeGeo = new THREE.PlaneGeometry(0.5, 0.5);
        this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa, transparent: true, opacity: 0.5, depthWrite: false });
    }

    buildModel() {
        // High quality Low poly sportbike
        const chassisGeo = new THREE.BoxGeometry(0.7, 0.9, 2.2);
        const chassisMat = new THREE.MeshPhysicalMaterial({ 
            color: this.bikeData.color, 
            metalness: 0.9, 
            roughness: 0.1,
            clearcoat: 1.0 
        });
        this.chassis = new THREE.Mesh(chassisGeo, chassisMat);
        this.chassis.position.y = 0.65;
        this.chassis.castShadow = true;
        this.bikeGroup.add(this.chassis);

        // Headlight
        const lightGeo = new THREE.PlaneGeometry(0.6, 0.3);
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const headlight = new THREE.Mesh(lightGeo, lightMat);
        headlight.position.set(0, 0.7, 1.11);
        this.bikeGroup.add(headlight);
        
        // Taillight
        const tailGeo = new THREE.PlaneGeometry(0.4, 0.1);
        const tailMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        const taillight = new THREE.Mesh(tailGeo, tailMat);
        taillight.position.set(0, 0.9, -1.11);
        taillight.rotation.y = Math.PI;
        this.bikeGroup.add(taillight);

        // Wheels (more detailed)
        const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.25, 24);
        wheelGeo.rotateZ(Math.PI / 2);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9, metalness: 0.2 });
        const rimMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 1.0 });
        
        this.frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
        this.frontWheel.position.set(0, 0.45, 1.3);
        this.frontWheel.castShadow = true;
        const frontRim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.26, 8), rimMat);
        frontRim.rotation.z = Math.PI / 2;
        this.frontWheel.add(frontRim);
        this.bikeGroup.add(this.frontWheel);

        this.rearWheel = new THREE.Mesh(wheelGeo, wheelMat);
        this.rearWheel.position.set(0, 0.45, -1.2);
        this.rearWheel.castShadow = true;
        const rearRim = frontRim.clone();
        this.rearWheel.add(rearRim);
        this.bikeGroup.add(this.rearWheel);

        // Windshield
        const glassGeo = new THREE.BoxGeometry(0.6, 0.5, 0.1);
        const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x000000, transparent: true, opacity: 0.6, roughness: 0, clearcoat: 1 });
        const glass = new THREE.Mesh(glassGeo, glassMat);
        glass.position.set(0, 1.2, 0.9);
        glass.rotation.x = -Math.PI / 4;
        this.bikeGroup.add(glass);

        // Rider (Dynamic posture)
        const riderTorsoGeo = new THREE.BoxGeometry(0.55, 0.8, 0.45);
        const riderMat = new THREE.MeshStandardMaterial({ color: this.isAI ? Math.random() * 0xffffff : 0xffffff, roughness: 0.6 }); // Leathers
        this.riderTorso = new THREE.Mesh(riderTorsoGeo, riderMat);
        this.riderTorso.position.set(0, 1.3, -0.1);
        this.riderTorso.rotation.x = Math.PI / 5; // Leaning forward
        this.riderTorso.castShadow = true;
        this.riderGroup.add(this.riderTorso);

        const helmetGeo = new THREE.SphereGeometry(0.28, 16, 16);
        const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0x111111, metalness: 0.8, clearcoat: 1.0 });
        this.helmet = new THREE.Mesh(helmetGeo, helmetMat);
        this.helmet.position.set(0, 1.7, 0.3);
        this.helmet.castShadow = true;
        this.riderGroup.add(this.helmet);
    }

    updateAI(dt) {
        // AI logic
        this.speed += this.accel * dt;
        this.speed = Math.max(0, Math.min(this.speed, this.maxSpeed * (0.85 + Math.random()*0.15))); // Slightly slower/variable max speed
        
        this.aiReactionTimer -= dt;
        if (this.aiReactionTimer <= 0) {
            this.targetOffset = (Math.random() - 0.5) * 16;
            this.aiReactionTimer = 1 + Math.random() * 3;
        }

        let steerTarget = 0;
        let turnRate = (this.riderData.handling / 10) * 15 * dt;
        
        if (this.offset < this.targetOffset - 0.5) {
            this.offset += turnRate;
            steerTarget = Math.PI / 8;
        } else if (this.offset > this.targetOffset + 0.5) {
            this.offset -= turnRate;
            steerTarget = -Math.PI / 8;
        }

        this.applyMovement(dt, steerTarget);
    }

    update(dt, input) {
        if (this.isAI) {
            this.updateAI(dt);
            return;
        }

        // Acceleration
        if (input.w) {
            this.speed += this.accel * dt;
            // Wheelie effect on hard accel
            if (this.speed > 20 && this.speed < 80 && this.wheelieAngle < 0.25) {
                this.wheelieAngle += dt * 2.5;
            } else {
                this.wheelieAngle = Math.max(0, this.wheelieAngle - dt * 2);
            }
        } else if (input.s) {
            this.speed -= this.accel * 1.5 * dt; // Braking
            this.wheelieAngle = Math.max(0, this.wheelieAngle - dt * 4);
        } else {
            this.speed -= this.accel * 0.2 * dt; // Drag
            this.wheelieAngle = Math.max(0, this.wheelieAngle - dt * 4);
        }

        this.speed = Math.max(0, Math.min(this.speed, this.maxSpeed));

        // Steering / Offset
        let steerTarget = 0;
        let turnRate = (this.riderData.handling / 10) * 15 * dt;
        
        if (input.a) {
            this.offset += turnRate;
            steerTarget = Math.PI / 4.5; // Deeper lean
        } else if (input.d) {
            this.offset -= turnRate;
            steerTarget = -Math.PI / 4.5;
        }

        // Clamp to track limits
        this.offset = Math.max(-9, Math.min(this.offset, 9));

        this.applyMovement(dt, steerTarget, input);
    }

    applyMovement(dt, steerTarget, input = {}) {
        // Leaning physics
        this.leanAngle += (steerTarget - this.leanAngle) * dt * 6;
        this.group.rotation.z = this.leanAngle;
        
        // Rider leans a bit more into the corner
        this.riderTorso.rotation.z = this.leanAngle * 0.6;
        this.helmet.rotation.z = this.leanAngle * 0.9;
        
        // Helmet looks ahead
        this.helmet.rotation.y = -this.leanAngle * 0.5;

        // Apply wheelie
        this.bikeGroup.rotation.x = this.wheelieAngle;
        this.riderGroup.rotation.x = this.wheelieAngle;

        // Move along track
        if (this.speed > 0) {
            this.prevProgress = this.progress;
            
            const trackLength = trackPath.getLength();
            const progressDelta = (this.speed * dt) / trackLength;
            this.progress = (this.progress + progressDelta) % 1;
            
            if (this.prevProgress > 0.9 && this.progress < 0.1) {
                this.lap++;
            }

            const point = trackPath.getPointAt(this.progress);
            const tangent = trackPath.getTangentAt(this.progress);
            
            // Calculate normal/binormal for offset
            const up = new THREE.Vector3(0, 1, 0);
            const axis = new THREE.Vector3().crossVectors(up, tangent).normalize();
            
            // Set position
            this.group.position.copy(point).add(axis.multiplyScalar(this.offset));
            this.group.position.y += 0.2; // slight lift
            
            // Orient along track and prevent upside-down flipping
            const targetPos = this.group.position.clone().add(tangent);
            this.group.lookAt(targetPos);

            // Rotate wheels
            const wheelRot = (this.speed * dt) / 0.45;
            this.frontWheel.rotation.x += wheelRot;
            this.rearWheel.rotation.x += wheelRot;

            // Particles
            if (!this.isAI && input.s && this.speed > 30) {
                playSkid();
                this.emitSmoke(this.group.position, 0xaaaaaa);
            } else if (this.speed > 80 && Math.random() < (this.isAI ? 0.05 : 0.2)) {
                // exhaust / dust
                const exhaustPos = this.group.position.clone().add(tangent.clone().multiplyScalar(-1.5));
                this.emitSmoke(exhaustPos, 0x555555);
            }
            
            // Wheelie spark
            if (!this.isAI && this.wheelieAngle > 0.2 && Math.random() < 0.5) {
                const tailPos = this.group.position.clone().add(tangent.clone().multiplyScalar(-1.2));
                this.emitSmoke(tailPos, 0xffaa00, 0.2); // Sparks
            }
        }
        
        this.updateParticles(dt);
    }

    emitSmoke(pos, colorHex = 0xaaaaaa, scaleMult = 1.0) {
        const mat = this.smokeMat.clone();
        mat.color.setHex(colorHex);
        if (colorHex === 0xffaa00) { mat.blending = THREE.AdditiveBlending; }
        
        const p = new THREE.Mesh(this.smokeGeo, mat);
        p.position.copy(pos);
        p.position.y += 0.2;
        p.scale.setScalar((0.5 + Math.random()) * scaleMult);
        p.life = 1.0;
        scene.add(p);
        this.smokeParticles.push(p);
    }

    updateParticles(dt) {
        for(let i = this.smokeParticles.length - 1; i >= 0; i--) {
            const p = this.smokeParticles[i];
            p.life -= dt * 2;
            p.position.y += dt;
            p.scale.addScalar(dt * 2);
            p.material.opacity = p.life * 0.5;
            
            if(camera) p.lookAt(camera.position);

            if (p.life <= 0) {
                scene.remove(p);
                this.smokeParticles.splice(i, 1);
            }
        }
    }
}
