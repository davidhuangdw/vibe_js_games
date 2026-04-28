import * as THREE from 'three';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0xff8c00); // Sunset orange
scene.fog = new THREE.FogExp2(0xff8c00, 0.005);

export const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);

// Renderer
export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.appendChild(renderer.domElement);

// Lighting
const ambientLight = new THREE.AmbientLight(0x404040, 0.6); // Soft ambient
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffddaa, 2.5); // Warm sun
dirLight.position.set(150, 100, -50);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 400;
dirLight.shadow.camera.left = -150;
dirLight.shadow.camera.right = 150;
dirLight.shadow.camera.top = 150;
dirLight.shadow.camera.bottom = -150;
scene.add(dirLight);

// Track setup
export let trackPath = null;
export let trackPoints = [];
let arenaGroup = null;

export function setupEnvironment(routeType = 'oval') {
    if (arenaGroup) scene.remove(arenaGroup);
    arenaGroup = new THREE.Group();
    scene.add(arenaGroup);

    // Ground
    const groundGeo = new THREE.PlaneGeometry(2000, 2000);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1a3311, roughness: 1.0, metalness: 0.1 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    arenaGroup.add(ground);

    // Track generation
    let pts = [];
    if (routeType === 'oval') {
        pts = [
            new THREE.Vector3(0, 0, 150),
            new THREE.Vector3(150, 5, 150),
            new THREE.Vector3(200, 10, 0),
            new THREE.Vector3(150, 5, -150),
            new THREE.Vector3(0, 0, -150),
            new THREE.Vector3(-150, 2, -150),
            new THREE.Vector3(-200, 8, 0),
            new THREE.Vector3(-150, 2, 150)
        ];
    } else if (routeType === 'mountain') {
        pts = [
            new THREE.Vector3(0, 0, 100),
            new THREE.Vector3(80, 20, 120),
            new THREE.Vector3(150, 40, 50),
            new THREE.Vector3(100, 30, -50),
            new THREE.Vector3(0, 15, -120),
            new THREE.Vector3(-100, 5, -80),
            new THREE.Vector3(-180, 25, 0),
            new THREE.Vector3(-120, 10, 80)
        ];
    } else {
        // Random procedural
        const numPoints = 12 + Math.floor(Math.random() * 6);
        for(let i=0; i<numPoints; i++) {
            const angle = (i / numPoints) * Math.PI * 2;
            const r = 100 + Math.random() * 150;
            const h = Math.random() * 30;
            pts.push(new THREE.Vector3(Math.cos(angle)*r, h, Math.sin(angle)*r));
        }
    }
    trackPath = new THREE.CatmullRomCurve3(pts, true);
    trackPoints = trackPath.getPoints(200);

    // Custom Geometry Generator to prevent ExtrudeGeometry twisting
    function createTrackComponent(curve, offsetsX, offsetsY) {
        const segments = 250;
        const vertices = [];
        const indices = [];
        
        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            const pt = curve.getPointAt(t);
            const tangent = curve.getTangentAt(t);
            const up = new THREE.Vector3(0, 1, 0);
            const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
            
            const pt1 = pt.clone().add(right.clone().multiplyScalar(offsetsX[0]));
            pt1.y += offsetsY[0];
            const pt2 = pt.clone().add(right.clone().multiplyScalar(offsetsX[1]));
            pt2.y += offsetsY[1];
            
            vertices.push(pt1.x, pt1.y, pt1.z);
            vertices.push(pt2.x, pt2.y, pt2.z);
        }
        
        for (let i = 0; i < segments; i++) {
            const a = i * 2;
            const b = i * 2 + 1;
            const c = (i + 1) * 2;
            const d = (i + 1) * 2 + 1;
            indices.push(a, d, b);
            indices.push(a, c, d);
        }
        
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geo.computeVertexNormals();
        return geo;
    }

    // Track Surface
    const trackGeo = createTrackComponent(trackPath, [-10, 10], [0, 0]);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.8, side: THREE.DoubleSide });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.receiveShadow = true;
    arenaGroup.add(track);

    // Barriers
    function addBarrier(offsetX, colorHex) {
        const mat = new THREE.MeshStandardMaterial({ color: colorHex, side: THREE.DoubleSide });
        const width = 0.5;
        // Inner wall
        const w1 = new THREE.Mesh(createTrackComponent(trackPath, [offsetX, offsetX], [0, 1]), mat);
        // Outer wall
        const w2 = new THREE.Mesh(createTrackComponent(trackPath, [offsetX + width, offsetX + width], [1, 0]), mat);
        // Top
        const w3 = new THREE.Mesh(createTrackComponent(trackPath, [offsetX, offsetX + width], [1, 1]), mat);
        
        w1.castShadow = true; w1.receiveShadow = true;
        w2.castShadow = true; w2.receiveShadow = true;
        w3.castShadow = true; w3.receiveShadow = true;
        
        arenaGroup.add(w1); arenaGroup.add(w2); arenaGroup.add(w3);
    }

    addBarrier(10, 0xff0000);
    addBarrier(-10.5, 0xffffff);

    // Grandstand
    const standGeo = new THREE.BoxGeometry(60, 15, 15);
    const standMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.4 });
    const stand = new THREE.Mesh(standGeo, standMat);
    
    // Position grandstand at start line
    const startPt = trackPath.getPointAt(0);
    const tangent = trackPath.getTangentAt(0);
    const up = new THREE.Vector3(0,1,0);
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    
    stand.position.copy(startPt).add(right.clone().multiplyScalar(25));
    stand.position.y += 7.5;
    stand.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0), tangent);
    stand.castShadow = true;
    stand.receiveShadow = true;
    arenaGroup.add(stand);
    
    // Add glowing banners to grandstand
    const bannerGeo = new THREE.PlaneGeometry(58, 4);
    const bannerMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.copy(stand.position).add(right.clone().multiplyScalar(-7.6));
    banner.position.y = startPt.y + 12;
    banner.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0), tangent);
    banner.rotation.y += Math.PI;
    arenaGroup.add(banner);

    // Starting Line (Checkered pattern approximation)
    const lineGeo = new THREE.BoxGeometry(20, 0.2, 3);
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee });
    const line = new THREE.Mesh(lineGeo, lineMat);
    
    line.position.copy(startPt);
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), tangent);
    line.position.y += 0.05;
    arenaGroup.add(line);
    
    // Decorate environment with low-poly trees
    const treeGeo = new THREE.ConeGeometry(4, 15, 5);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x113311, roughness: 0.9 });
    const trunkGeo = new THREE.CylinderGeometry(1, 1, 4, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x332211 });
    
    for(let i=0; i<60; i++) {
        const t = Math.random();
        const pt = trackPath.getPointAt(t);
        const tan = trackPath.getTangentAt(t);
        const up = new THREE.Vector3(0,1,0);
        const right = new THREE.Vector3().crossVectors(tan, up).normalize();
        
        // Place outside the track randomly
        const dist = 25 + Math.random() * 50;
        const side = Math.random() > 0.5 ? 1 : -1;
        pt.add(right.multiplyScalar(dist * side));
        
        const tree = new THREE.Group();
        const top = new THREE.Mesh(treeGeo, treeMat);
        top.position.y = 9.5;
        top.castShadow = true;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 2;
        trunk.castShadow = true;
        tree.add(top);
        tree.add(trunk);
        tree.position.copy(pt);
        tree.position.y -= 2; // embed in ground slightly
        arenaGroup.add(tree);
    }
}
