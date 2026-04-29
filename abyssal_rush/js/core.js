import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export const ARENA_RADIUS = 35;

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.insertBefore(renderer.domElement, document.getElementById('ui-layer'));

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050508);
scene.fog = new THREE.FogExp2(0x050508, 0.012);

export const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);

export const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.6, 0.3, 0.9
);
composer.addPass(bloomPass);

export const ambientLight = new THREE.AmbientLight(0x404060, 0.5);
scene.add(ambientLight);

export const hemiLight = new THREE.HemisphereLight(0x4444ff, 0x221144, 0.5);
scene.add(hemiLight);

export const dirLight = new THREE.DirectionalLight(0xffccaa, 1.8);
dirLight.position.set(30, 50, 20);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 1;
dirLight.shadow.camera.far = 150;
dirLight.shadow.camera.left = -50;
dirLight.shadow.camera.right = 50;
dirLight.shadow.camera.top = 50;
dirLight.shadow.camera.bottom = -50;
scene.add(dirLight);

const centerLight = new THREE.PointLight(0x00ffff, 3, 30);
centerLight.position.set(0, 5, 0);
scene.add(centerLight);

export const arenaGroup = new THREE.Group();
scene.add(arenaGroup);

const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS, 1, 64);
const floorMat = new THREE.MeshStandardMaterial({
    color: 0x111115, roughness: 0.6, metalness: 0.4, emissive: 0x050510
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.position.y = -0.5;
floor.receiveShadow = true;
arenaGroup.add(floor);

const runeCircleMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false });
for (let r = 8; r <= 24; r += 8) {
    const ringGeo = new THREE.TorusGeometry(r, 0.05, 8, 64);
    const ring = new THREE.Mesh(ringGeo, runeCircleMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    arenaGroup.add(ring);
}

const runeMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.2 });
for (let i = 0; i < 12; i++) {
    const rGeo = new THREE.PlaneGeometry(2, 2);
    const rune = new THREE.Mesh(rGeo, runeMat);
    const angle = (i / 12) * Math.PI * 2;
    rune.position.set(Math.cos(angle) * 15, 0.02, Math.sin(angle) * 15);
    rune.rotation.x = -Math.PI / 2;
    rune.rotation.z = angle;
    arenaGroup.add(rune);
}

const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.5, 16, 64);
const rimMat = new THREE.MeshStandardMaterial({ color: 0x333344, roughness: 0.5, metalness: 0.8 });
const rim = new THREE.Mesh(rimGeo, rimMat);
rim.rotation.x = Math.PI / 2;
rim.receiveShadow = true;
rim.castShadow = true;
arenaGroup.add(rim);

export const pillarData = [];
for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const pGeo = new THREE.BoxGeometry(2, 10, 2);
    const pMat = new THREE.MeshStandardMaterial({ color: 0x22222a, roughness: 0.9 });
    const pillar = new THREE.Mesh(pGeo, pMat);
    pillar.position.set(Math.cos(angle) * (ARENA_RADIUS - 1), 5, Math.sin(angle) * (ARENA_RADIUS - 1));
    pillar.lookAt(0, 5, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;

    const runeGeo = new THREE.PlaneGeometry(0.8, 2);
    const runeFaceMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, side: THREE.DoubleSide });
    const rune = new THREE.Mesh(runeGeo, runeFaceMat);
    rune.position.set(0, 0, 1.05);
    pillar.add(rune);

    const topGeo = new THREE.SphereGeometry(0.6, 16, 16);
    const topMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const topOrb = new THREE.Mesh(topGeo, topMat);
    topOrb.position.set(Math.cos(angle) * (ARENA_RADIUS - 1), 10.5, Math.sin(angle) * (ARENA_RADIUS - 1));
    arenaGroup.add(topOrb);
    pillarData.push({ angle, orb: topOrb });

    arenaGroup.add(pillar);
}
const pillarLight = new THREE.PointLight(0x00ffff, 1.5, 20);
pillarLight.position.set(0, 12, 0);
arenaGroup.add(pillarLight);

class ParticleSystem {
    constructor() {
        this.particles = [];
        this.maxParticles = 1500;
        this.positions = new Float32Array(this.maxParticles * 3);
        this.colors = new Float32Array(this.maxParticles * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
        const mat = new THREE.PointsMaterial({
            size: 0.5, transparent: true, opacity: 0.8,
            blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true
        });
        this.mesh = new THREE.Points(geo, mat);
        scene.add(this.mesh);
    }

    emit(pos, color, count, speed, size, life) {
        for (let i = 0; i < count; i++) {
            if (this.particles.length >= this.maxParticles) break;
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * speed,
                (Math.random() - 0.5) * speed + speed * 0.5,
                (Math.random() - 0.5) * speed
            );
            this.particles.push({
                pos: pos.clone(), vel: velocity, color: new THREE.Color(color),
                life, maxLife: life, size
            });
        }
    }

    update(dt) {
        if (Math.random() < 0.1) {
            const pos = new THREE.Vector3(
                (Math.random() - 0.5) * 70,
                Math.random() * 20,
                (Math.random() - 0.5) * 70
            );
            this.emit(pos, 0x8888ff, 1, 0.5, 0.1, 5);
        }

        let idx = 0;
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            p.pos.addScaledVector(p.vel, dt);
            p.vel.y -= 2 * dt;
            this.positions[idx * 3] = p.pos.x;
            this.positions[idx * 3 + 1] = p.pos.y;
            this.positions[idx * 3 + 2] = p.pos.z;
            const lifeRatio = p.life / p.maxLife;
            this.colors[idx * 3] = p.color.r * lifeRatio;
            this.colors[idx * 3 + 1] = p.color.g * lifeRatio;
            this.colors[idx * 3 + 2] = p.color.b * lifeRatio;
            idx++;
        }
        this.mesh.geometry.attributes.position.needsUpdate = true;
        this.mesh.geometry.attributes.color.needsUpdate = true;
        this.mesh.geometry.setDrawRange(0, idx);
    }

    clearAll() {
        this.particles = [];
        this.mesh.geometry.setDrawRange(0, 0);
    }
}
export const particles = new ParticleSystem();

class TelegraphSystem {
    constructor() {
        this.telegraphs = [];
    }

    createCircle(pos, radius, duration, color = 0xff0000) {
        const geo = new THREE.RingGeometry(0, radius, 32);
        const mat = new THREE.MeshBasicMaterial({
            color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.copy(pos);
        mesh.position.y = 0.1;
        scene.add(mesh);
        this.telegraphs.push({ mesh, duration, maxDuration: duration, type: 'circle' });
    }

    update(dt) {
        for (let i = this.telegraphs.length - 1; i >= 0; i--) {
            const t = this.telegraphs[i];
            t.duration -= dt;
            const progress = 1 - (t.duration / t.maxDuration);
            if (t.type === 'circle') {
                t.mesh.material.opacity = 0.1 + progress * 0.4;
                const scale = 0.8 + progress * 0.2;
                t.mesh.scale.set(scale, scale, scale);
            }
            if (t.duration <= 0) {
                scene.remove(t.mesh);
                t.mesh.geometry.dispose();
                t.mesh.material.dispose();
                this.telegraphs.splice(i, 1);
            }
        }
    }

    clearAll() {
        this.telegraphs.forEach(t => {
            scene.remove(t.mesh);
            t.mesh.geometry.dispose();
            t.mesh.material.dispose();
        });
        this.telegraphs = [];
    }
}
export const telegraphs = new TelegraphSystem();

export function resizeComposer() {
    composer.setSize(window.innerWidth, window.innerHeight);
    bloomPass.resolution.set(window.innerWidth, window.innerHeight);
}
