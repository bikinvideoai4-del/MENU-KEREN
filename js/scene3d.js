import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCategoryObject3D, createMenuObject3D } from './models3d.js';

function createWoodCanvasTexture(baseHex, grainHex, repeatX = 2, repeatY = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Serat kayu halus organik
  for (let i = 0; i < 180; i++) {
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.08 + (i % 5) * 0.03;
    ctx.lineWidth = 1 + (i % 3);
    const y = (i * 2.85) % 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i) * 8, 340, y - Math.cos(i) * 8, 512, y);
    ctx.stroke();
  }

  // Garis sambungan papan tipis
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#2c180b';
  ctx.lineWidth = 2;
  for (let p = 0; p < 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlasterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#efe5d8';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180,150,120,0.06)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect((i * 73) % 256, (i * 41) % 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BistroSceneManager {
  constructor(canvas, labelsLayer, callbacks = {}) {
    this.canvas = canvas;
    this.labelsLayer = labelsLayer;
    this.onSelectCategory = callbacks.onSelectCategory || (() => {});
    this.onSelectMenu = callbacks.onSelectMenu || (() => {});

    this.mode = 'lobby'; // 'lobby' | 'table' | 'detail'
    this.interactiveEntries = [];
    this.hoveredId = null;

    this.pointerDownPos = { x: 0, y: 0 };
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    this.cameraGoalPos = new THREE.Vector3(0, 2.35, 4.1);
    this.cameraGoalTarget = new THREE.Vector3(0, 0.35, 0);
    this.isTransitioning = false;

    this._initScene();
    this._buildRoom();
    this._bindEvents();
    this._animate();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2b1d14');
    this.scene.fog = new THREE.Fog('#2b1d14', 9, 20);

    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 40);
    this.camera.position.copy(this.cameraGoalPos);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 6.2;
    this.controls.target.copy(this.cameraGoalTarget);

    // Pencahayaan kafe kayu hangat
    const hemiLight = new THREE.HemisphereLight(0xfff5e4, 0x5c3d28, 0.9);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe6c7, 1.45);
    keyLight.position.set(2.8, 5.2, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0008;
    this.scene.add(keyLight);

    const warmPendantLight = new THREE.PointLight(0xffb469, 1.8, 12, 1.4);
    warmPendantLight.position.set(0, 2.7, 0.2);
    this.scene.add(warmPendantLight);

    const rimLight = new THREE.DirectionalLight(0xfff0db, 0.55);
    rimLight.position.set(-3.5, 2.5, -3.0);
    this.scene.add(rimLight);

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);
  }

  _buildRoom() {
    this.roomGroup = new THREE.Group();

    const floorTex = createWoodCanvasTexture('#583722', '#351f11', 5, 5);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.0;
    floor.receiveShadow = true;
    this.roomGroup.add(floor);

    // Dinding ruangan kafe (4 sisi agar terasa berada di dalam ruangan)
    const wallTex = createPlasterTexture();
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      side: THREE.BackSide
    });
    const roomShell = new THREE.Mesh(new THREE.BoxGeometry(15, 7.5, 15), wallMat);
    roomShell.position.y = 2.75;
    this.roomGroup.add(roomShell);

    // Panel kayu bawah dinding (wainscoting)
    const wainscotMat = new THREE.MeshStandardMaterial({
      color: 0x4b2f1d,
      roughness: 0.72,
      side: THREE.BackSide
    });
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(14.92, 1.5, 14.92), wainscotMat);
    wainscot.position.y = -0.25;
    this.roomGroup.add(wainscot);

    // Dekorasi bingkai lukisan hangat & rak di dinding belakang
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2313, roughness: 0.55 });
    const artColors = [0xd97706, 0x059669, 0x92400e];
    for (let i = -1; i <= 1; i++) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.45, 0.06), frameMat);
      frame.position.set(i * 1.8, 1.65, -7.35);
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 1.25),
        new THREE.MeshStandardMaterial({ color: artColors[i + 1], roughness: 0.85 })
      );
      art.position.set(i * 1.8, 1.65, -7.31);
      this.roomGroup.add(frame, art);
    }

    // Jendela cahaya lembut di dinding kiri
    const windowGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xfff3df })
    );
    windowGlow.rotation.y = Math.PI / 2;
    windowGlow.position.set(-7.42, 1.7, -1.2);
    this.roomGroup.add(windowGlow);

    // Meja kayu solid utama di tengah ruangan
    const tableTex = createWoodCanvasTexture('#7c4d2b', '#4d2c15', 3, 2);
    const tableTopMat = new THREE.MeshStandardMaterial({
      map: tableTex,
      roughness: 0.52,
      metalness: 0.04
    });

    this.tableTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 2.9), tableTopMat);
    this.tableTop.position.y = -0.07;
    this.tableTop.castShadow = true;
    this.tableTop.receiveShadow = true;
    this.roomGroup.add(this.tableTop);

    // Rangka & kaki meja
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x452815, roughness: 0.65 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(5.15, 0.16, 2.45), apronMat);
    apron.position.y = -0.22;
    this.roomGroup.add(apron);

    const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.86, 12);
    const legPositions = [
      [-2.35, -0.57, -1.05],
      [2.35, -0.57, -1.05],
      [-2.35, -0.57, 1.05],
      [2.35, -0.57, 1.05]
    ];
    legPositions.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, apronMat);
      leg.position.set(x, y, z);
      leg.castShadow = true;
      this.roomGroup.add(leg);
    });

    // Lampu gantung hangat di atas meja
    const lampShadeMat = new THREE.MeshStandardMaterial({
      color: 0x292524,
      roughness: 0.4,
      metalness: 0.6
    });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffdfaa });
    [-1.4, 1.4].forEach((lx) => {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.8, 8), lampShadeMat);
      cord.position.set(lx, 4.1, 0);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 24, 1, true), lampShadeMat);
      shade.position.set(lx, 2.65, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), bulbMat);
      bulb.position.set(lx, 2.57, 0);
      this.roomGroup.add(cord, shade, bulb);
    });

    // Dekorasi tanaman kecil di sudut meja
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.085, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.7 })
    );
    pot.position.set(-2.45, 0.08, -1.12);
    pot.castShadow = true;
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), leafMat);
      leaf.position.set(-2.45 + Math.cos(i * 1.5) * 0.05, 0.21 + (i % 2) * 0.04, -1.12 + Math.sin(i * 1.5) * 0.05);
      leaf.castShadow = true;
      this.roomGroup.add(leaf);
    }
    this.roomGroup.add(pot);

    this.scene.add(this.roomGroup);
  }

  _clearStage() {
    while (this.stageGroup.children.length > 0) {
      this.stageGroup.remove(this.stageGroup.children[0]);
    }
    this.interactiveEntries = [];
    this.labelsLayer.innerHTML = '';
    this.hoveredId = null;
  }

  _computeGridPositions(count, maxPerRow = 4, spacingX = 1.18, spacingZ = 1.08) {
    const positions = [];
    const rows = Math.ceil(count / maxPerRow);
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / maxPerRow);
      const col = i % maxPerRow;
      const itemsInRow = row === rows - 1 ? count - row * maxPerRow : maxPerRow;
      const x = (col - (itemsInRow - 1) / 2) * spacingX;
      const z = (row - (rows - 1) / 2) * spacingZ;
      positions.push(new THREE.Vector3(x, 0, z));
    }
    return positions;
  }

  showLobby(categories) {
    this.mode = 'lobby';
    this._clearStage();
    this.roomGroup.visible = true;
    this.tableTop.visible = true;

    const list = categories || [];
    const maxRow = list.length <= 3 ? 3 : 4;
    const positions = this._computeGridPositions(list.length, maxRow, 1.32, 1.15);

    list.forEach((cat, idx) => {
      const obj = createCategoryObject3D(cat);
      obj.position.copy(positions[idx]);
      this._registerInteractiveObject(obj, {
        id: cat.id,
        type: 'category',
        title: cat.name,
        subtitle: '',
        isAvailable: true,
        data: cat
      });
    });

    this.controls.autoRotate = false;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 6.0;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.setCameraView(new THREE.Vector3(0, 2.25, 4.15), new THREE.Vector3(0, 0.28, 0));
  }

  showTable(menus) {
    this.mode = 'table';
    this._clearStage();
    this.roomGroup.visible = true;
    this.tableTop.visible = true;

    const list = menus || [];
    const isNarrow = (this.canvas.clientWidth || window.innerWidth) < 640;
    const maxRow = isNarrow ? (list.length <= 4 ? 2 : 4) : 4;
    const positions = this._computeGridPositions(list.length, maxRow, 1.16, 1.05);

    list.forEach((menu, idx) => {
      const obj = createMenuObject3D(menu);
      obj.position.copy(positions[idx]);
      this._registerInteractiveObject(obj, {
        id: menu.id,
        type: 'menu',
        title: menu.name,
        subtitle: menu.isavailable === false ? 'Habis' : '',
        isAvailable: menu.isavailable !== false,
        data: menu
      });
    });

    this.controls.autoRotate = false;
    this.controls.minDistance = 1.65;
    this.controls.maxDistance = 5.6;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.setCameraView(new THREE.Vector3(0, 2.1, isNarrow ? 4.35 : 3.75), new THREE.Vector3(0, 0.25, 0));
  }

  showDetail(menu) {
    this.mode = 'detail';
    this._clearStage();
    this.roomGroup.visible = true;
    this.tableTop.visible = true;

    const obj = createMenuObject3D(menu);
    obj.position.set(0, 0, 0);
    obj.scale.multiplyScalar(1.38);
    this.stageGroup.add(obj);

    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.25;
    this.controls.minDistance = 1.15;
    this.controls.maxDistance = 3.2;
    this.controls.maxPolarAngle = Math.PI * 0.47;

    this.setCameraView(new THREE.Vector3(0.95, 1.05, 1.65), new THREE.Vector3(0, 0.42, 0));
  }

  setCameraView(pos, target) {
    this.cameraGoalPos.copy(pos);
    this.cameraGoalTarget.copy(target);
    this.isTransitioning = true;
  }

  resetCamera() {
    if (this.mode === 'lobby') {
      this.setCameraView(new THREE.Vector3(0, 2.25, 4.15), new THREE.Vector3(0, 0.28, 0));
    } else if (this.mode === 'table') {
      const isNarrow = (this.canvas.clientWidth || window.innerWidth) < 640;
      this.setCameraView(new THREE.Vector3(0, 2.1, isNarrow ? 4.35 : 3.75), new THREE.Vector3(0, 0.25, 0));
    } else if (this.mode === 'detail') {
      this.setCameraView(new THREE.Vector3(0.95, 1.05, 1.65), new THREE.Vector3(0, 0.42, 0));
    }
  }

  _registerInteractiveObject(obj, meta) {
    obj.userData.itemId = meta.id;
    obj.userData.itemType = meta.type;
    obj.userData.itemData = meta.data;
    obj.userData.baseY = obj.position.y;

    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData.itemId = meta.id;
        child.userData.itemType = meta.type;
        child.userData.itemData = meta.data;
      }
    });

    this.stageGroup.add(obj);

    // Label kecil & rapi di atas objek 3D
    const labelBtn = document.createElement('button');
    labelBtn.type = 'button';
    labelBtn.className = 'scene-label-pill' + (meta.isAvailable ? '' : ' is-unavailable');
    labelBtn.setAttribute('data-item-id', meta.id);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'scene-label-name';
    nameSpan.textContent = meta.title;
    labelBtn.appendChild(nameSpan);

    if (meta.subtitle) {
      const badge = document.createElement('span');
      badge.className = 'scene-label-badge';
      badge.textContent = meta.subtitle;
      labelBtn.appendChild(badge);
    }

    labelBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this._triggerSelect(meta);
    });

    this.labelsLayer.appendChild(labelBtn);

    this.interactiveEntries.push({
      meta,
      object: obj,
      labelEl: labelBtn
    });
  }

  _triggerSelect(meta) {
    if (meta.type === 'category') {
      this.onSelectCategory(meta.data);
    } else if (meta.type === 'menu') {
      this.onSelectMenu(meta.data);
    }
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.mode === 'detail') {
        this.controls.autoRotate = false;
      }
      this.isTransitioning = false;
    });

    dom.addEventListener('pointermove', (e) => {
      if (this.mode === 'detail' || this.interactiveEntries.length === 0) {
        dom.style.cursor = 'grab';
        return;
      }
      const hit = this._raycastAt(e.clientX, e.clientY);
      this.hoveredId = hit ? hit.meta.id : null;
      dom.style.cursor = hit ? 'pointer' : 'grab';
    });

    dom.addEventListener('pointerup', (e) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      const dist = Math.hypot(dx, dy);

      // Pastikan user benar-benar mengetuk (tap), bukan menggeser kamera (drag)
      if (dist < 8 && this.mode !== 'detail') {
        const hit = this._raycastAt(e.clientX, e.clientY);
        if (hit) {
          this._triggerSelect(hit.meta);
        }
      }
    });

    window.addEventListener('resize', () => this.resize());
  }

  _raycastAt(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const meshes = [];
    this.interactiveEntries.forEach((entry) => {
      entry.object.traverse((child) => {
        if (child.isMesh) meshes.push(child);
      });
    });

    const intersects = this.raycaster.intersectObjects(meshes, false);
    if (!intersects.length) return null;

    const hitId = intersects[0].object.userData.itemId;
    return this.interactiveEntries.find((e) => e.meta.id === hitId) || null;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (!w || !h) return;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _updateLabels() {
    if (this.mode === 'detail' || this.interactiveEntries.length === 0) return;

    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    const tempV = new THREE.Vector3();

    this.interactiveEntries.forEach((entry) => {
      const labelH = entry.object.userData.labelHeight || 0.9;
      tempV.set(
        entry.object.position.x,
        entry.object.position.y + labelH,
        entry.object.position.z
      );
      tempV.project(this.camera);

      // Sembunyikan jika di belakang kamera
      if (tempV.z > 1) {
        entry.labelEl.style.opacity = '0';
        entry.labelEl.style.pointerEvents = 'none';
        return;
      }

      const x = (tempV.x * 0.5 + 0.5) * width;
      const y = (-tempV.y * 0.5 + 0.5) * height;

      entry.labelEl.style.opacity = '1';
      entry.labelEl.style.pointerEvents = 'auto';
      entry.labelEl.style.transform =
        'translate(-50%, -100%) translate(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px)';

      if (this.hoveredId === entry.meta.id) {
        entry.labelEl.classList.add('is-hovered');
      } else {
        entry.labelEl.classList.remove('is-hovered');
      }
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    if (this.isTransitioning) {
      this.camera.position.lerp(this.cameraGoalPos, 0.08);
      this.controls.target.lerp(this.cameraGoalTarget, 0.08);
      if (
        this.camera.position.distanceTo(this.cameraGoalPos) < 0.02 &&
        this.controls.target.distanceTo(this.cameraGoalTarget) < 0.02
      ) {
        this.isTransitioning = false;
      }
    }

    // Efek hover mengangkat objek secara halus
    this.interactiveEntries.forEach((entry) => {
      const targetY = this.hoveredId === entry.meta.id ? 0.06 : 0;
      entry.object.position.y += (targetY - entry.object.position.y) * 0.14;
    });

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this._updateLabels();
  }
}
