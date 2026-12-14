import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const gltfLoader = new GLTFLoader();
const gltfCache = new Map();

export const CATEGORY_PRESETS = [
  { value: 'drink_tray', label: 'Nampan Minuman Jus' },
  { value: 'coffee_set', label: 'Set Cangkir Kopi' },
  { value: 'food_platter', label: 'Piring Hidangan Utama' },
  { value: 'dessert_stand', label: 'Stand Kue & Dessert' },
  { value: 'snack_basket', label: 'Keranjang Camilan' }
];

export const MENU_PRESETS = [
  { value: 'juice_glass', label: 'Gelas Jus + Es & Jeruk' },
  { value: 'iced_coffee', label: 'Gelas Es Kopi Susu' },
  { value: 'hot_coffee', label: 'Cangkir Kopi Panas + Latte' },
  { value: 'boba_cup', label: 'Gelas Boba / Milk Tea' },
  { value: 'plate_meal', label: 'Piring Makanan Utama' },
  { value: 'bowl_dish', label: 'Mangkuk Mie / Sup Hangat' },
  { value: 'cake_slice', label: 'Potongan Kue Lapis' },
  { value: 'custom_glb', label: 'Model 3D Custom (.glb)' }
];

function safeColor(hex, fallback) {
  try {
    return new THREE.Color(hex || fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

function createGlassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
    metalness: 0.02,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

function createIceMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xeef9ff,
    transparent: true,
    opacity: 0.68,
    roughness: 0.12,
    metalness: 0.0,
    clearcoat: 0.8
  });
}

function createCeramicMaterial(hex = 0xfaf6f0) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.25,
    metalness: 0.05
  });
}

function createWoodMaterial(hex = 0x6f4528) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.65,
    metalness: 0.05
  });
}

function createCoaster(radius = 0.26, color = 0x5c3a21) {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.02, 0.025, 28);
  const mat = createWoodMaterial(color);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.0125;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function buildJuiceGlass(liquidHex, accentHex, scale = 1) {
  const group = new THREE.Group();
  group.add(createCoaster(0.24, 0x5a3821));

  // Solid thick glass bottom
  const baseGeo = new THREE.CylinderGeometry(0.165, 0.155, 0.06, 28);
  const glassMat = createGlassMaterial();
  const baseMesh = new THREE.Mesh(baseGeo, glassMat);
  baseMesh.position.y = 0.055;
  group.add(baseMesh);

  // Liquid inside glass
  const liqColor = safeColor(liquidHex, '#F59E0B');
  const liqMat = new THREE.MeshPhysicalMaterial({
    color: liqColor,
    roughness: 0.16,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
    clearcoat: 0.5
  });
  const liqGeo = new THREE.CylinderGeometry(0.205, 0.152, 0.46, 28);
  const liqMesh = new THREE.Mesh(liqGeo, liqMat);
  liqMesh.position.y = 0.31;
  liqMesh.castShadow = true;
  group.add(liqMesh);

  // Ice cubes floating near top
  const iceMat = createIceMaterial();
  const icePositions = [
    { x: -0.05, y: 0.51, z: 0.04, rx: 0.3, ry: 0.5 },
    { x: 0.06, y: 0.50, z: -0.04, rx: -0.2, ry: 0.9 },
    { x: 0.01, y: 0.54, z: 0.01, rx: 0.5, ry: 0.2 }
  ];
  icePositions.forEach((p) => {
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.095), iceMat);
    ice.position.set(p.x, p.y, p.z);
    ice.rotation.set(p.rx, p.ry, 0.15);
    group.add(ice);
  });

  // Outer tapered glass shell
  const shellGeo = new THREE.CylinderGeometry(0.23, 0.165, 0.64, 32, 1, true);
  const shell = new THREE.Mesh(shellGeo, glassMat);
  shell.position.y = 0.38;
  shell.castShadow = true;
  group.add(shell);

  // Glass rim torus
  const rimGeo = new THREE.TorusGeometry(0.228, 0.01, 10, 32);
  const rim = new THREE.Mesh(rimGeo, glassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.70;
  group.add(rim);

  // Straw
  const strawMat = new THREE.MeshStandardMaterial({
    color: safeColor(accentHex, '#10B981'),
    roughness: 0.35
  });
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.82, 12), strawMat);
  straw.position.set(0.08, 0.54, 0.02);
  straw.rotation.z = -0.18;
  straw.castShadow = true;
  group.add(straw);

  // Citrus slice on rim
  const citrusGroup = new THREE.Group();
  const rind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.024, 18, 1, false, 0, Math.PI * 1.3),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
  );
  const pulp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.092, 0.092, 0.026, 18, 1, false, 0, Math.PI * 1.3),
    new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.35 })
  );
  citrusGroup.add(rind, pulp);
  citrusGroup.rotation.set(Math.PI / 2, 0.2, 0.6);
  citrusGroup.position.set(-0.21, 0.69, 0.03);
  group.add(citrusGroup);

  group.scale.setScalar(scale);
  group.userData.labelHeight = 1.05 * scale;
  return group;
}

function buildIcedCoffee(liquidHex, accentHex) {
  const group = new THREE.Group();
  group.add(createCoaster(0.24, 0x4b2e1b));

  const glassMat = createGlassMaterial();

  // Bottom milk/aren layer
  const milkMat = new THREE.MeshStandardMaterial({
    color: safeColor(accentHex, '#FDE68A'),
    roughness: 0.22
  });
  const milk = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.155, 0.18, 28), milkMat);
  milk.position.y = 0.13;
  group.add(milk);

  // Coffee body layer
  const coffeeMat = new THREE.MeshStandardMaterial({
    color: safeColor(liquidHex, '#92400E'),
    roughness: 0.2
  });
  const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.185, 0.34, 28), coffeeMat);
  coffee.position.y = 0.39;
  coffee.castShadow = true;
  group.add(coffee);

  // Foam top
  const foam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.212, 0.214, 0.04, 28),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 })
  );
  foam.position.y = 0.57;
  group.add(foam);

  // Ice cubes
  const iceMat = createIceMaterial();
  for (let i = 0; i < 3; i++) {
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), iceMat);
    ice.position.set((i - 1) * 0.06, 0.58, (i % 2 === 0 ? 0.04 : -0.04));
    ice.rotation.set(0.3 * i, 0.6 * i, 0.2);
    group.add(ice);
  }

  // Outer glass
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.165, 0.64, 30, 1, true), glassMat);
  shell.position.y = 0.36;
  group.add(shell);

  // Straw
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.80, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  straw.position.set(0.07, 0.53, 0);
  straw.rotation.z = -0.15;
  group.add(straw);

  group.userData.labelHeight = 1.05;
  return group;
}

function buildHotCoffee(liquidHex, accentHex, scale = 1) {
  const group = new THREE.Group();

  // Ceramic saucer
  const saucerPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.30, 0.045),
    new THREE.Vector2(0.31, 0.06),
    new THREE.Vector2(0.17, 0.025),
    new THREE.Vector2(0.0, 0.025)
  ];
  const ceramicMat = createCeramicMaterial(0xfbf8f3);
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPoints, 32), ceramicMat);
  saucer.castShadow = true;
  saucer.receiveShadow = true;
  group.add(saucer);

  // Ceramic cup body
  const cupPoints = [
    new THREE.Vector2(0.0, 0.025),
    new THREE.Vector2(0.13, 0.025),
    new THREE.Vector2(0.19, 0.12),
    new THREE.Vector2(0.22, 0.34),
    new THREE.Vector2(0.20, 0.34),
    new THREE.Vector2(0.17, 0.13),
    new THREE.Vector2(0.11, 0.045),
    new THREE.Vector2(0.0, 0.045)
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPoints, 32), ceramicMat);
  cup.castShadow = true;
  cup.receiveShadow = true;
  group.add(cup);

  // Handle
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.022, 12, 24, Math.PI * 1.15),
    ceramicMat
  );
  handle.position.set(0.21, 0.21, 0);
  handle.rotation.z = -Math.PI * 0.57;
  handle.castShadow = true;
  group.add(handle);

  // Coffee liquid
  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.198, 0.17, 0.04, 28),
    new THREE.MeshStandardMaterial({ color: safeColor(liquidHex, '#6B4226'), roughness: 0.18 })
  );
  coffee.position.y = 0.295;
  group.add(coffee);

  // Latte foam rosette ring
  const foamMat = new THREE.MeshStandardMaterial({
    color: safeColor(accentHex, '#FFFBEB'),
    roughness: 0.65
  });
  const foamDot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.012, 20), foamMat);
  foamDot.position.y = 0.315;
  group.add(foamDot);

  const spoon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.012, 0.30, 8),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 })
  );
  spoon.rotation.z = Math.PI / 2;
  spoon.rotation.y = 0.55;
  spoon.position.set(-0.08, 0.045, 0.20);
  group.add(spoon);

  group.scale.setScalar(scale);
  group.userData.labelHeight = 0.72 * scale;
  return group;
}

function buildBobaCup(liquidHex, accentHex) {
  const group = new THREE.Group();
  group.add(createCoaster(0.23, 0x5c3a21));

  const glassMat = createGlassMaterial();

  // Milk tea body
  const teaMat = new THREE.MeshStandardMaterial({
    color: safeColor(liquidHex, '#65A30D'),
    roughness: 0.25
  });
  const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.155, 0.46, 28), teaMat);
  tea.position.y = 0.28;
  tea.castShadow = true;
  group.add(tea);

  // Tapioca pearls at bottom
  const pearlMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.2 });
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const r = (i % 3) * 0.045 + 0.03;
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), pearlMat);
    pearl.position.set(Math.cos(angle) * r, 0.08 + (i % 2) * 0.025, Math.sin(angle) * r);
    group.add(pearl);
  }

  // Outer cup
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.165, 0.56, 28, 1, true), glassMat);
  cup.position.y = 0.33;
  group.add(cup);

  // Dome lid
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45),
    glassMat
  );
  dome.position.y = 0.59;
  group.add(dome);

  // Thick boba straw
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.78, 14),
    new THREE.MeshStandardMaterial({ color: safeColor(accentHex, '#1E293B'), roughness: 0.3 })
  );
  straw.position.set(0.04, 0.55, 0);
  straw.rotation.z = -0.1;
  straw.castShadow = true;
  group.add(straw);

  group.userData.labelHeight = 1.06;
  return group;
}

function buildPlateMeal(liquidHex, accentHex, scale = 1) {
  const group = new THREE.Group();

  // Ceramic dinner plate
  const platePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.38, 0.045),
    new THREE.Vector2(0.385, 0.062),
    new THREE.Vector2(0.23, 0.028),
    new THREE.Vector2(0.0, 0.028)
  ];
  const plate = new THREE.Mesh(
    new THREE.LatheGeometry(platePoints, 36),
    createCeramicMaterial(0xfcfaf6)
  );
  plate.castShadow = true;
  plate.receiveShadow = true;
  group.add(plate);

  // Main roasted protein / fillet
  const mainMat = new THREE.MeshStandardMaterial({
    color: safeColor(liquidHex, '#B45309'),
    roughness: 0.48
  });
  const steak = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.16), mainMat);
  steak.position.set(-0.04, 0.068, 0.03);
  steak.rotation.y = 0.25;
  steak.castShadow = true;
  group.add(steak);

  // Grill sear stripes
  const searMat = new THREE.MeshStandardMaterial({ color: 0x3f1d0b, roughness: 0.7 });
  for (let i = -1; i <= 1; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.15), searMat);
    stripe.position.set(-0.04 + i * 0.055, 0.105, 0.03);
    stripe.rotation.y = 0.25;
    group.add(stripe);
  }

  // Creamy mash / rice mound
  const sideMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 })
  );
  sideMound.position.set(0.13, 0.03, -0.07);
  sideMound.castShadow = true;
  group.add(sideMound);

  // Fresh green garnish
  const garnishMat = new THREE.MeshStandardMaterial({
    color: safeColor(accentHex, '#16A34A'),
    roughness: 0.6
  });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.038, 0), garnishMat);
    leaf.position.set(-0.14 + i * 0.04, 0.055, -0.10 + (i % 2) * 0.04);
    leaf.scale.set(1.1, 0.65, 1.0);
    group.add(leaf);
  }

  // Fork & knife beside plate
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.22 });
  const knife = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.38), metalMat);
  knife.position.set(0.42, 0.01, 0.02);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.36), metalMat);
  fork.position.set(-0.42, 0.01, 0.02);
  group.add(knife, fork);

  group.scale.setScalar(scale);
  group.userData.labelHeight = 0.56 * scale;
  return group;
}

function buildBowlDish(liquidHex, accentHex) {
  const group = new THREE.Group();

  // Deep ceramic bowl
  const bowlPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.28, 0.11),
    new THREE.Vector2(0.32, 0.24),
    new THREE.Vector2(0.295, 0.24),
    new THREE.Vector2(0.25, 0.12),
    new THREE.Vector2(0.12, 0.03),
    new THREE.Vector2(0.0, 0.03)
  ];
  const bowlMat = createCeramicMaterial(0x292524);
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPoints, 32), bowlMat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  group.add(bowl);

  // Broth
  const broth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.272, 0.24, 0.04, 28),
    new THREE.MeshPhysicalMaterial({
      color: safeColor(liquidHex, '#D97706'),
      roughness: 0.12,
      clearcoat: 0.6
    })
  );
  broth.position.y = 0.18;
  group.add(broth);

  // Noodle coil / topping
  const noodle = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.032, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.65 })
  );
  noodle.rotation.x = Math.PI / 2;
  noodle.position.set(-0.04, 0.20, 0.02);
  group.add(noodle);

  // Egg half
  const eggWhite = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  );
  eggWhite.scale.set(1.2, 0.45, 0.9);
  eggWhite.position.set(0.11, 0.205, -0.05);
  const eggYolk = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
  );
  eggYolk.position.set(0.11, 0.22, -0.05);
  group.add(eggWhite, eggYolk);

  // Green onion garnish
  const greenMat = new THREE.MeshStandardMaterial({ color: safeColor(accentHex, '#15803D'), roughness: 0.5 });
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 8), greenMat);
    g.position.set(-0.1 + i * 0.045, 0.205, 0.08 - (i % 2) * 0.06);
    group.add(g);
  }

  // Chopsticks resting on rim
  const woodMat = createWoodMaterial(0x92400e);
  for (let i = 0; i < 2; i++) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.62, 8), woodMat);
    stick.rotation.z = Math.PI / 2;
    stick.rotation.y = 0.2 + i * 0.07;
    stick.position.set(0.06, 0.252, 0.14 + i * 0.03);
    stick.castShadow = true;
    group.add(stick);
  }

  group.userData.labelHeight = 0.62;
  return group;
}

function buildCakeSlice(liquidHex, accentHex, scale = 1) {
  const group = new THREE.Group();

  // Small porcelain plate
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.24, 0.03, 30),
    createCeramicMaterial(0xfefefe)
  );
  plate.position.y = 0.015;
  plate.receiveShadow = true;
  plate.castShadow = true;
  group.add(plate);

  // Triangular cake wedge
  const shape = new THREE.Shape();
  shape.moveTo(-0.17, -0.10);
  shape.lineTo(0.17, 0.0);
  shape.lineTo(-0.17, 0.10);
  shape.closePath();

  const spongeMat = new THREE.MeshStandardMaterial({
    color: safeColor(liquidHex, '#451A03'),
    roughness: 0.72
  });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });

  const layer1 = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }),
    spongeMat
  );
  layer1.rotation.x = -Math.PI / 2;
  layer1.position.y = 0.03;
  layer1.castShadow = true;

  const midCream = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false }),
    creamMat
  );
  midCream.rotation.x = -Math.PI / 2;
  midCream.position.y = 0.10;

  const layer2 = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }),
    spongeMat
  );
  layer2.rotation.x = -Math.PI / 2;
  layer2.position.y = 0.125;
  layer2.castShadow = true;

  const topFrosting = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false }),
    spongeMat
  );
  topFrosting.rotation.x = -Math.PI / 2;
  topFrosting.position.y = 0.195;

  group.add(layer1, midCream, layer2, topFrosting);

  // Berry & cream dollop
  const dollop = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.06, 14), creamMat);
  dollop.position.set(-0.08, 0.245, 0);
  const berry = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 12, 12),
    new THREE.MeshStandardMaterial({ color: safeColor(accentHex, '#E11D48'), roughness: 0.25 })
  );
  berry.position.set(-0.08, 0.285, 0);
  group.add(dollop, berry);

  group.scale.setScalar(scale);
  group.userData.labelHeight = 0.62 * scale;
  return group;
}

// --- CATEGORY LOBBY PRESET OBJECTS ---

function buildCategoryDrinkTray(accentHex) {
  const group = new THREE.Group();
  const tray = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.42, 0.045, 32),
    createWoodMaterial(0x5a3821)
  );
  tray.position.y = 0.022;
  tray.castShadow = true;
  tray.receiveShadow = true;
  group.add(tray);

  const g1 = buildJuiceGlass(accentHex || '#F59E0B', '#10B981', 0.68);
  g1.position.set(-0.15, 0.04, 0.05);
  const g2 = buildJuiceGlass('#E11D48', '#FDE047', 0.62);
  g2.position.set(0.16, 0.04, -0.06);
  group.add(g1, g2);

  group.userData.labelHeight = 0.98;
  return group;
}

function buildCategoryCoffeeSet(accentHex) {
  const group = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.035, 0.52),
    createWoodMaterial(0x6b4226)
  );
  board.position.y = 0.0175;
  board.castShadow = true;
  board.receiveShadow = true;
  group.add(board);

  const cup = buildHotCoffee(accentHex || '#6B4226', '#FFFBEB', 0.92);
  cup.position.set(-0.08, 0.035, 0);
  group.add(cup);

  // Small jar of beans
  const jar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.16, 18),
    createGlassMaterial()
  );
  jar.position.set(0.22, 0.115, -0.04);
  const beans = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.11, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b1f0e, roughness: 0.8 })
  );
  beans.position.set(0.22, 0.095, -0.04);
  group.add(beans, jar);

  group.userData.labelHeight = 0.85;
  return group;
}

function buildCategoryFoodPlatter(accentHex) {
  const group = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.03, 32),
    createWoodMaterial(0x4b2e1b)
  );
  board.position.y = 0.015;
  board.receiveShadow = true;
  group.add(board);

  const plate = buildPlateMeal(accentHex || '#B45309', '#16A34A', 0.92);
  plate.position.y = 0.03;
  group.add(plate);

  group.userData.labelHeight = 0.78;
  return group;
}

function buildCategoryDessertStand(accentHex) {
  const group = new THREE.Group();
  const wood = createWoodMaterial(0x6d4325);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.14, 24), wood);
  pedestal.position.y = 0.07;
  pedestal.castShadow = true;
  const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.03, 32), wood);
  topDisc.position.y = 0.15;
  topDisc.castShadow = true;
  topDisc.receiveShadow = true;
  group.add(pedestal, topDisc);

  const cake = buildCakeSlice('#451A03', accentHex || '#EC4899', 1.0);
  cake.position.y = 0.165;
  group.add(cake);

  group.userData.labelHeight = 0.88;
  return group;
}

function buildCategorySnackBasket(accentHex) {
  const group = new THREE.Group();
  const basketMat = createWoodMaterial(0x92400e);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.16, 18), basketMat);
  basket.position.y = 0.08;
  basket.castShadow = true;
  group.add(basket);

  const snackMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
  for (let i = 0; i < 5; i++) {
    const bite = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), snackMat);
    bite.position.set(Math.cos(i * 1.2) * 0.12, 0.17 + (i % 2) * 0.03, Math.sin(i * 1.2) * 0.12);
    bite.castShadow = true;
    group.add(bite);
  }

  const sauce = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.07, 0.06, 18),
    new THREE.MeshStandardMaterial({ color: safeColor(accentHex, '#DC2626'), roughness: 0.25 })
  );
  sauce.position.set(0.36, 0.03, 0.12);
  group.add(sauce);

  group.userData.labelHeight = 0.78;
  return group;
}

function buildFallbackPedestal(accentHex) {
  const group = new THREE.Group();
  const coaster = createCoaster(0.28, 0x5c3a21);
  group.add(coaster);
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.18, 0.28, 24),
    new THREE.MeshStandardMaterial({ color: safeColor(accentHex, '#D97706'), roughness: 0.4 })
  );
  dome.position.y = 0.165;
  dome.castShadow = true;
  group.add(dome);
  group.userData.labelHeight = 0.75;
  return group;
}

export function createCategoryObject3D(category) {
  const preset = category.presetmodel || 'drink_tray';
  const accent = category.accentcolor || '#D97706';

  switch (preset) {
    case 'coffee_set':
      return buildCategoryCoffeeSet(accent);
    case 'food_platter':
      return buildCategoryFoodPlatter(accent);
    case 'dessert_stand':
      return buildCategoryDessertStand(accent);
    case 'snack_basket':
      return buildCategorySnackBasket(accent);
    case 'drink_tray':
    default:
      return buildCategoryDrinkTray(accent);
  }
}

function attachCustomGlbAsync(container, url) {
  if (gltfCache.has(url)) {
    const cachedClone = gltfCache.get(url).clone(true);
    placeNormalizedModel(container, cachedClone);
    return;
  }

  gltfLoader.load(
    url,
    (gltf) => {
      const root = gltf.scene || gltf.scenes[0];
      if (!root) return;
      gltfCache.set(url, root);
      placeNormalizedModel(container, root.clone(true));
    },
    undefined,
    () => {
      // Tetap gunakan alas coaster jika file gagal dimuat
    }
  );
}

function placeNormalizedModel(container, modelRoot) {
  // Hapus placeholder sementara jika ada
  const placeholder = container.getObjectByName('glb_placeholder');
  if (placeholder) container.remove(placeholder);

  const box = new THREE.Box3().setFromObject(modelRoot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const targetSize = 0.72;
  const s = targetSize / maxDim;

  modelRoot.scale.multiplyScalar(s);
  modelRoot.position.set(-center.x * s, -box.min.y * s + 0.03, -center.z * s);

  modelRoot.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.userData = { ...container.userData };
    }
  });

  container.add(modelRoot);
  container.userData.labelHeight = Math.max(0.75, size.y * s + 0.35);
}

export function createMenuObject3D(menu) {
  const preset = menu.presetmodel || 'juice_glass';
  const liquid = menu.liquidcolor || '#F59E0B';
  const accent = menu.accentcolor || '#10B981';

  let group;

  if (preset === 'custom_glb' && menu.customglburl) {
    group = new THREE.Group();
    group.add(createCoaster(0.28, 0x5c3a21));
    const placeholder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.24, 20),
      new THREE.MeshStandardMaterial({ color: safeColor(liquid, '#D97706'), roughness: 0.45 })
    );
    placeholder.name = 'glb_placeholder';
    placeholder.position.y = 0.145;
    placeholder.castShadow = true;
    group.add(placeholder);
    group.userData.labelHeight = 0.85;
    attachCustomGlbAsync(group, menu.customglburl);
  } else {
    switch (preset) {
      case 'iced_coffee':
        group = buildIcedCoffee(liquid, accent);
        break;
      case 'hot_coffee':
        group = buildHotCoffee(liquid, accent);
        break;
      case 'boba_cup':
        group = buildBobaCup(liquid, accent);
        break;
      case 'plate_meal':
        group = buildPlateMeal(liquid, accent);
        break;
      case 'bowl_dish':
        group = buildBowlDish(liquid, accent);
        break;
      case 'cake_slice':
        group = buildCakeSlice(liquid, accent);
        break;
      case 'juice_glass':
      default:
        group = buildJuiceGlass(liquid, accent);
        break;
    }
  }

  if (!group) {
    group = buildFallbackPedestal(liquid);
  }

  if (menu.isavailable === false) {
    group.traverse((child) => {
      if (child.isMesh && child.material && child.material.color) {
        child.material = child.material.clone();
        child.material.opacity = Math.min(child.material.opacity || 1, 0.55);
        child.material.transparent = true;
      }
    });
  }

  return group;
}
