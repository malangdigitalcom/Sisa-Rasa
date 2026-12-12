import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BAHAN_POPULER, Recipe } from '../data/recipes';
import { kitchenAudio } from '../audio/kitchenAudio';
import {
  createChalkboardTexture,
  createFloorTileTexture,
  createSubwayTileTexture,
  createTerrazzoTexture,
  createWoodGrainTexture,
} from './proceduralTextures';
import { createIngredientModel } from './ingredientModels';
import { createPlatedDishModel } from './dishModels';

export type CameraPreset = 'overview' | 'fridge' | 'prep' | 'stove' | 'serve';

export interface HoverInfo {
  id: string;
  label: string;
  hint: string;
  x: number;
  y: number;
}

export interface KitchenSceneCallbacks {
  onToggleIngredient: (id: string) => void;
  onFridgeStateChange: (open: boolean) => void;
  onHoverChange: (info: HoverInfo | null) => void;
  onCookingProgress: (progress: number, active: boolean, recipeName: string | null) => void;
  onStoveClick: () => void;
}

interface CameraTarget {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPreset, CameraTarget> = {
  overview: {
    pos: new THREE.Vector3(3.85, 3.15, 4.35),
    look: new THREE.Vector3(0.25, 1.05, -0.55),
  },
  fridge: {
    pos: new THREE.Vector3(-0.35, 1.48, 1.65),
    look: new THREE.Vector3(-1.72, 0.92, -1.1),
  },
  prep: {
    pos: new THREE.Vector3(0.22, 1.92, 1.15),
    look: new THREE.Vector3(0.18, 0.96, -1.12),
  },
  stove: {
    pos: new THREE.Vector3(1.68, 1.88, 1.15),
    look: new THREE.Vector3(1.58, 1.02, -1.15),
  },
  serve: {
    pos: new THREE.Vector3(0.88, 1.56, -0.08),
    look: new THREE.Vector3(0.86, 0.96, -1.04),
  },
};

// Pre-allocated math helpers (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _mouse = new THREE.Vector2();

interface SteamParticle {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
}

interface WokMorsel {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  speed: number;
  phase: number;
}

export class KitchenSceneController {
  private container: HTMLElement;
  private callbacks: KitchenSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();

  private frameId = 0;
  private disposed = false;
  private lastHoverCheck = 0;
  private pointerDownPos = { x: 0, y: 0 };

  // Interactive scene elements
  private clickables: THREE.Object3D[] = [];
  private fridgeDoorPivot!: THREE.Group;
  private fridgeLight!: THREE.PointLight;
  private fridgeOpen = false;
  private fridgeAngle = 0;

  private ingredientEntries = new Map<
    string,
    {
      group: THREE.Group;
      ring: THREE.Mesh;
      prepClone: THREE.Group;
      baseY: number;
    }
  >();
  private selectedIds = new Set<string>();

  // Camera transition state
  private cameraAnimating = false;
  private targetCamPos = CAMERA_PRESETS.overview.pos.clone();
  private targetLookAt = CAMERA_PRESETS.overview.look.clone();

  // Cooking & Stove elements
  private flameGroup!: THREE.Group;
  private flameCones: THREE.Mesh[] = [];
  private stoveLight!: THREE.PointLight;
  private wajanGroup!: THREE.Group;
  private spatulaMesh!: THREE.Mesh;
  private cookingContentGroup!: THREE.Group;
  private wokMorsels: WokMorsel[] = [];
  private steamParticles: SteamParticle[] = [];
  private steamSpawnAcc = 0;

  private isCooking = false;
  private cookingElapsed = 0;
  private readonly cookingDuration = 5.6;
  private activeRecipe: Recipe | null = null;
  private activeRecipeName: string | null = null;

  // Serving tray & plated dish result
  private servingAnchor!: THREE.Group;
  private serveSpotLight!: THREE.PointLight;
  private platedDishGroup: THREE.Group | null = null;
  private platedScale = 0;
  private hasPlatedDish = false;
  private texturesToDispose: THREE.Texture[] = [];

  constructor(container: HTMLElement, callbacks: KitchenSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x1f1c19);
    this.scene.background = bgColor;
    this.scene.fog = new THREE.FogExp2(0x1f1c19, 0.042);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    const initialFov = aspect < 1 ? Math.min(68, 44 + (1 - aspect) * 38) : 44;
    this.camera = new THREE.PerspectiveCamera(initialFov, aspect, 0.1, 60);
    this.camera.position.copy(CAMERA_PRESETS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.overview.look);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minAzimuthAngle = -Math.PI * 0.25;
    this.controls.maxAzimuthAngle = Math.PI * 0.65;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    this.buildLighting();
    this.buildRoomAndCounter();
    this.buildRefrigerator();
    this.buildStoveAndWajan();
    this.buildIngredients();
    this.buildSteamPool();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private buildLighting() {
    const hemi = new THREE.HemisphereLight(0xdfe8f5, 0x6b5340, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(4.5, 6.2, 4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    const d = 4.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbe2ff, 0.55);
    rimLight.position.set(-4.2, 3.8, -3.5);
    this.scene.add(rimLight);

    // Warm pendant/hood task light over counter
    const counterLamp = new THREE.PointLight(0xffdfb8, 1.6, 5.5, 1.8);
    counterLamp.position.set(0.45, 2.25, -0.85);
    this.scene.add(counterLamp);
  }

  private buildRoomAndCounter() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const floorTex = createFloorTileTexture(maxAniso);
    const tileTex = createSubwayTileTexture(maxAniso);
    const woodTex = createWoodGrainTexture(maxAniso, false);
    const darkWoodTex = createWoodGrainTexture(maxAniso, true);
    const terrazzoTex = createTerrazzoTexture(maxAniso);
    const boardTex = createChalkboardTexture(maxAniso);
    this.texturesToDispose.push(floorTex, tileTex, woodTex, darkWoodTex, terrazzoTex, boardTex);

    // Floor
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.52,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 5.8), floorMat);
    floor.position.set(0.3, -0.07, 0.25);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Cozy runner rug (offset >= 0.02 on Y to prevent Z-fighting)
    const rugMat = new THREE.MeshStandardMaterial({ color: 0x3b5b4f, roughness: 0.92 });
    const rug = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.018, 0.95), rugMat);
    rug.position.set(0.55, 0.02, 0.12);
    rug.receiveShadow = true;
    this.scene.add(rug);

    // Back wall & left wall
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe9df, roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.05, 0.16), wallMat);
    backWall.position.set(0.3, 1.525, -1.78);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.05, 4.6), wallMat);
    leftWall.position.set(-2.68, 1.525, 0.44);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    // Backsplash subway tile panel along counter
    const backsplashMat = new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.28,
      metalness: 0.05,
    });
    const backsplash = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.85, 0.03), backsplashMat);
    backsplash.position.set(0.75, 1.33, -1.685);
    backsplash.receiveShadow = true;
    this.scene.add(backsplash);

    // Window with sunlight glow on back wall above prep area
    const windowGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.55 });
    const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.88, 0.06), frameMat);
    windowGroup.add(frameOuter);

    const glassPaneMat = new THREE.MeshStandardMaterial({
      color: 0xfff6e5,
      emissive: 0xffe4b8,
      emissiveIntensity: 0.65,
      roughness: 0.12,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.74), glassPaneMat);
    glassPane.position.z = 0.032;
    windowGroup.add(glassPane);

    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.05), frameMat);
    mullionV.position.z = 0.025;
    windowGroup.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.04, 0.05), frameMat);
    mullionH.position.z = 0.025;
    windowGroup.add(mullionH);

    // Potted basil herb on window sill
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.048, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: 0xb56345, roughness: 0.7 }),
    );
    pot.position.set(-0.34, -0.35, 0.08);
    windowGroup.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b8f44, roughness: 0.55 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), leafMat);
      leaf.scale.set(1, 0.8, 1);
      leaf.position.set(-0.34 + Math.cos(a) * 0.03, -0.27 + (i % 2) * 0.025, 0.08 + Math.sin(a) * 0.03);
      windowGroup.add(leaf);
    }

    windowGroup.position.set(0.32, 2.02, -1.67);
    this.scene.add(windowGroup);

    // Chalkboard Menu Board on back wall
    const chalkFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.04), frameMat);
    chalkFrame.position.set(-0.74, 2.04, -1.67);
    chalkFrame.castShadow = true;
    this.scene.add(chalkFrame);

    const chalkFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.5),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.78 }),
    );
    chalkFace.position.set(-0.74, 2.04, -1.648);
    this.scene.add(chalkFace);

    // Lower kitchen cabinets + Terrazzo countertop
    const cabMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.58 });
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.85, 0.82), cabMat);
    cabBody.position.set(0.76, 0.425, -1.24);
    cabBody.castShadow = true;
    cabBody.receiveShadow = true;
    this.scene.add(cabBody);

    // Cabinet doors & metal handles
    const doorMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.52 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d7db, metalness: 0.88, roughness: 0.22 });
    for (let i = 0; i < 5; i++) {
      const dx = -0.78 + i * 0.77;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.72, 0.03), doorMat);
      door.position.set(dx, 0.43, -0.82);
      door.castShadow = true;
      this.scene.add(door);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.03), chromeMat);
      handle.position.set(dx, 0.7, -0.795);
      this.scene.add(handle);
    }

    // Terrazzo countertop
    const counterMat = new THREE.MeshStandardMaterial({
      map: terrazzoTex,
      roughness: 0.24,
      metalness: 0.06,
    });
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.055, 0.88), counterMat);
    counterTop.position.set(0.76, 0.878, -1.22);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    this.scene.add(counterTop);

    // Rice Cooker (Magic Com) on left counter
    const riceCooker = new THREE.Group();
    const rcBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.145, 0.18, 22),
      new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.25, metalness: 0.1 }),
    );
    rcBody.position.y = 0.09;
    rcBody.castShadow = true;
    riceCooker.add(rcBody);

    const rcTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.143, 0.143, 0.025, 22),
      new THREE.MeshStandardMaterial({ color: 0x3b6e6c, roughness: 0.3, metalness: 0.2 }),
    );
    rcTrim.position.y = 0.16;
    riceCooker.add(rcTrim);

    const rcLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.138, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd9dde0, metalness: 0.75, roughness: 0.25 }),
    );
    rcLid.scale.set(1, 0.35, 1);
    rcLid.position.y = 0.178;
    riceCooker.add(rcLid);

    const rcLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.015, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.9 }),
    );
    rcLed.position.set(0, 0.08, 0.143);
    riceCooker.add(rcLed);
    riceCooker.position.set(-0.88, 0.905, -1.35);
    this.scene.add(riceCooker);

    // Cutting Board (Talenan) & Chef's Knife
    const boardGroup = new THREE.Group();
    const talenan = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.026, 0.44),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.45 }),
    );
    talenan.position.y = 0.013;
    talenan.castShadow = true;
    talenan.receiveShadow = true;
    boardGroup.add(talenan);

    // Knife resting on right edge of cutting board
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.004, 0.17),
      new THREE.MeshStandardMaterial({ color: 0xdde2e6, metalness: 0.92, roughness: 0.18 }),
    );
    blade.position.set(0.24, 0.028, -0.02);
    blade.rotation.y = 0.12;
    boardGroup.add(blade);
    const knifeHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.018, 0.095),
      new THREE.MeshStandardMaterial({ color: 0x2c2521, roughness: 0.5 }),
    );
    knifeHandle.position.set(0.255, 0.034, 0.11);
    knifeHandle.rotation.y = 0.12;
    boardGroup.add(knifeHandle);

    boardGroup.position.set(0.24, 0.905, -1.14);
    this.scene.add(boardGroup);

    // Floating Spice Shelf above stove
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.22), doorMat);
    shelf.position.set(1.78, 2.02, -1.56);
    shelf.castShadow = true;
    this.scene.add(shelf);

    const jarColors = [0xd97706, 0x059669, 0xdc2626, 0xfbbf24];
    jarColors.forEach((col, i) => {
      const jar = new THREE.Group();
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.11, 14),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.25 }),
      );
      glass.position.y = 0.055;
      jar.add(glass);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.043, 0.043, 0.02, 14),
        new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.5 }),
      );
      lid.position.y = 0.115;
      jar.add(lid);
      jar.position.set(1.36 + i * 0.14, 2.038, -1.55);
      this.scene.add(jar);
    });

    // Hanging Cooker Hood over stove
    const hoodGroup = new THREE.Group();
    const hoodCanopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.58, 0.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x454a4f, metalness: 0.72, roughness: 0.3 }),
    );
    hoodCanopy.rotation.y = Math.PI / 4;
    hoodGroup.add(hoodCanopy);
    const hoodChimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.65, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x3a3e42, metalness: 0.72, roughness: 0.32 }),
    );
    hoodChimney.position.y = 0.42;
    hoodGroup.add(hoodChimney);
    hoodGroup.position.set(1.66, 2.38, -1.24);
    this.scene.add(hoodGroup);

    // Wooden Serving Tray between cutting board and stove for finished dish results
    const trayGroup = new THREE.Group();
    trayGroup.position.set(0.86, 0.906, -1.04);

    const trayBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.016, 0.34),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.42 }),
    );
    trayBase.position.y = 0.008;
    trayBase.castShadow = true;
    trayBase.receiveShadow = true;
    trayGroup.add(trayBase);

    // Subtle raised tray handles
    [-0.19, 0.19].forEach((tx) => {
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.028, 0.34),
        new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.5 }),
      );
      rim.position.set(tx, 0.014, 0);
      trayGroup.add(rim);
    });

    this.servingAnchor = new THREE.Group();
    this.servingAnchor.position.set(0, 0.016, 0);
    trayGroup.add(this.servingAnchor);

    this.serveSpotLight = new THREE.PointLight(0xffe7c2, 0, 1.8, 2);
    this.serveSpotLight.position.set(0, 0.55, 0.15);
    trayGroup.add(this.serveSpotLight);

    this.scene.add(trayGroup);
  }

  private buildRefrigerator() {
    const fridgeGroup = new THREE.Group();
    fridgeGroup.position.set(-1.76, 0, -1.18);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xdde5e0,
      roughness: 0.28,
      metalness: 0.22,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7f5,
      roughness: 0.4,
      metalness: 0.05,
    });
    const shelfGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdff5ff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.35 : 0.48,
      transmission: this.isSoftwareGl ? 0 : 0.6,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xb7c2bc,
      metalness: 0.75,
      roughness: 0.25,
    });

    // Outer frame walls (back, left, right, bottom, divider, top freezer)
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.94, 2.02, 0.06), shellMat);
    back.position.set(0, 1.01, -0.36);
    back.castShadow = true;
    back.receiveShadow = true;
    fridgeGroup.add(back);

    const leftSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.02, 0.76), shellMat);
    leftSide.position.set(-0.44, 1.01, 0);
    leftSide.castShadow = true;
    fridgeGroup.add(leftSide);

    const rightSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.02, 0.76), shellMat);
    rightSide.position.set(0.44, 1.01, 0);
    rightSide.castShadow = true;
    fridgeGroup.add(rightSide);

    const bottomBase = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.76), shellMat);
    bottomBase.position.set(0, 0.04, 0);
    fridgeGroup.add(bottomBase);

    // Top freezer block
    const freezer = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.58, 0.78), shellMat);
    freezer.position.set(0, 1.73, 0.01);
    freezer.castShadow = true;
    fridgeGroup.add(freezer);

    const freezerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.04), trimMat);
    freezerHandle.position.set(0.36, 1.73, 0.42);
    fridgeGroup.add(freezerHandle);

    // Interior back liner
    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(0.81, 1.35, 0.02), innerMat);
    innerBack.position.set(0, 0.76, -0.32);
    fridgeGroup.add(innerBack);

    // 3 Glass shelves inside main compartment (y = 0.38, 0.72, 1.06)
    [0.38, 0.72, 1.06].forEach((sy) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 0.62), shelfGlassMat);
      shelf.position.set(0, sy, 0.0);
      shelf.receiveShadow = true;
      fridgeGroup.add(shelf);
    });

    // Cool LED interior light
    this.fridgeLight = new THREE.PointLight(0xd9f2ff, 0.0, 2.4, 1.6);
    this.fridgeLight.position.set(0, 1.32, 0.05);
    fridgeGroup.add(this.fridgeLight);

    // Hinged main door pivoted on left edge
    this.fridgeDoorPivot = new THREE.Group();
    this.fridgeDoorPivot.position.set(-0.46, 0.75, 0.39);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.93, 1.35, 0.055), shellMat);
    doorPanel.position.set(0.465, 0, 0);
    doorPanel.castShadow = true;
    this.fridgeDoorPivot.add(doorPanel);

    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.46, 0.045), trimMat);
    doorHandle.position.set(0.82, 0.12, 0.048);
    this.fridgeDoorPivot.add(doorHandle);

    // Magnetic door badge
    const magnet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.012, 18),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4 }),
    );
    magnet.rotation.x = Math.PI / 2;
    magnet.position.set(0.28, 0.38, 0.032);
    this.fridgeDoorPivot.add(magnet);

    doorPanel.userData = {
      interactiveId: 'fridge_door',
      interactiveType: 'fridge',
      label: 'Pintu Kulkas',
      hint: 'Klik untuk buka / tutup kulkas',
    };
    doorHandle.userData = doorPanel.userData;
    this.clickables.push(doorPanel, doorHandle);

    fridgeGroup.add(this.fridgeDoorPivot);
    this.scene.add(fridgeGroup);
  }

  private buildStoveAndWajan() {
    const stoveGroup = new THREE.Group();
    stoveGroup.position.set(1.66, 0.905, -1.18);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xc2c7cc,
      metalness: 0.82,
      roughness: 0.25,
    });
    const darkIronMat = new THREE.MeshStandardMaterial({
      color: 0x262626,
      metalness: 0.55,
      roughness: 0.62,
    });

    // Stove chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.56), steelMat);
    chassis.position.y = 0.03;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    stoveGroup.add(chassis);

    // 2 Burner grates
    [-0.25, 0.25].forEach((bx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 8, 20), darkIronMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bx, 0.068, -0.02);
      stoveGroup.add(ring);

      for (let g = 0; g < 4; g++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.014), darkIronMat);
        bar.rotation.y = (g / 4) * Math.PI;
        bar.position.set(bx, 0.072, -0.02);
        stoveGroup.add(bar);
      }
    });

    // Front control knobs
    [-0.28, 0.28].forEach((kx, idx) => {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 16), darkIronMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(kx, 0.032, 0.29);
      knob.userData = {
        interactiveId: `stove_${idx}`,
        interactiveType: 'stove',
        label: 'Kompor Gas',
        hint: 'Klik untuk fokus ke kompor',
      };
      this.clickables.push(knob);
      stoveGroup.add(knob);
    });

    // Animated Blue Flame Group under Left Burner (Wajan)
    this.flameGroup = new THREE.Group();
    this.flameGroup.position.set(-0.25, 0.065, -0.02);
    this.flameGroup.visible = false;
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.042, 8), flameMat);
      cone.position.set(Math.cos(a) * 0.082, 0.018, Math.sin(a) * 0.082);
      this.flameCones.push(cone);
      this.flameGroup.add(cone);
    }
    stoveGroup.add(this.flameGroup);

    this.stoveLight = new THREE.PointLight(0x38bdf8, 0, 1.4, 2);
    this.stoveLight.position.set(-0.25, 0.14, -0.02);
    stoveGroup.add(this.stoveLight);

    // Wajan (Wok) on left burner
    this.wajanGroup = new THREE.Group();
    this.wajanGroup.position.set(-0.25, 0.08, -0.02);

    const wokPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.09, 0.005),
      new THREE.Vector2(0.18, 0.045),
      new THREE.Vector2(0.225, 0.095),
      new THREE.Vector2(0.215, 0.098),
      new THREE.Vector2(0.172, 0.05),
      new THREE.Vector2(0.085, 0.012),
      new THREE.Vector2(0.001, 0.012),
    ];
    const wokGeo = new THREE.LatheGeometry(wokPts, 28);
    const wokMat = new THREE.MeshStandardMaterial({
      color: 0x26292e,
      metalness: 0.72,
      roughness: 0.34,
    });
    const wokMesh = new THREE.Mesh(wokGeo, wokMat);
    wokMesh.castShadow = true;
    wokMesh.receiveShadow = true;
    wokMesh.userData = {
      interactiveId: 'wajan',
      interactiveType: 'stove',
      label: 'Wajan Tumis',
      hint: 'Pilih menu di panel bawah untuk mulai masak',
    };
    this.clickables.push(wokMesh);
    this.wajanGroup.add(wokMesh);

    // Wok handle
    const wokHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.017, 0.21, 10),
      new THREE.MeshStandardMaterial({ color: 0x8f5d38, roughness: 0.55 }),
    );
    wokHandle.rotation.z = Math.PI / 2 - 0.2;
    wokHandle.position.set(-0.3, 0.115, 0.04);
    this.wajanGroup.add(wokHandle);

    // Wooden spatula inside wok
    this.spatulaMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.008, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xb78252, roughness: 0.6 }),
    );
    this.spatulaMesh.position.set(0.08, 0.09, 0.07);
    this.spatulaMesh.rotation.set(-0.45, 0.4, 0);
    this.wajanGroup.add(this.spatulaMesh);

    // Container for active cooking food morsels inside wajan
    this.cookingContentGroup = new THREE.Group();
    this.cookingContentGroup.position.y = 0.025;
    this.wajanGroup.add(this.cookingContentGroup);

    stoveGroup.add(this.wajanGroup);

    // Saucepan on right burner
    const panGroup = new THREE.Group();
    panGroup.position.set(0.25, 0.08, -0.02);
    const panBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.115, 0.11, 22),
      steelMat,
    );
    panBody.position.y = 0.055;
    panBody.castShadow = true;
    panGroup.add(panBody);
    const panLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.122, 0.122, 0.01, 22),
      new THREE.MeshPhysicalMaterial({
        color: 0xdff5ff,
        transparent: true,
        opacity: 0.55,
        roughness: 0.1,
      }),
    );
    panLid.position.y = 0.112;
    panGroup.add(panLid);
    const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), darkIronMat);
    lidKnob.position.y = 0.128;
    panGroup.add(lidKnob);
    stoveGroup.add(panGroup);

    this.scene.add(stoveGroup);
  }

  private buildIngredients() {
    // Fridge world origin is (-1.76, 0, -1.18)
    const fridgeCoords: Record<string, [number, number, number]> = {
      telur: [-2.01, 1.05, -1.14],
      sosis: [-1.74, 1.05, -1.14],
      tahu: [-1.48, 1.05, -1.14],
      tempe: [-2.01, 0.71, -1.14],
      ayam: [-1.74, 0.71, -1.14],
      tomat: [-1.48, 0.71, -1.14],
      'sawi putih': [-2.03, 0.39, -1.14],
      wortel: [-1.82, 0.39, -1.14],
      kol: [-1.62, 0.39, -1.14],
      cabai: [-1.43, 0.39, -1.14],
    };

    const counterCoords: Record<string, [number, number, number]> = {
      'bawang putih': [-0.62, 0.905, -0.98],
      'bawang merah': [-0.88, 0.905, -0.98],
      nasi: [-0.46, 0.905, -1.26],
      mie: [-0.86, 0.905, -1.08], // shifted neatly in front of rice cooker
    };
    counterCoords.mie = [-0.48, 0.905, -1.52];
    counterCoords.nasi = [-0.52, 0.905, -1.22];

    const ringGeo = new THREE.RingGeometry(0.075, 0.095, 24);
    ringGeo.rotateX(-Math.PI / 2);

    BAHAN_POPULER.forEach((info, idx) => {
      const model = createIngredientModel(info.id);
      const pos = fridgeCoords[info.id] || counterCoords[info.id] || [0, 0.91, -1.1];
      model.position.set(pos[0], pos[1], pos[2]);

      // Slightly scale fridge items so they fit shelves gracefully
      if (info.location === 'fridge') {
        model.scale.setScalar(0.84);
      }

      // Highlight ring beneath item when selected
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.004;
      model.add(ring);

      // Invisible hit collider box for forgiving pointer picking
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.16, 0.18),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitBox.position.y = 0.06;
      hitBox.userData = {
        interactiveId: info.id,
        interactiveType: 'ingredient',
        label: info.label,
        hint: 'Klik untuk pilih / batal pilih bahan',
      };
      model.add(hitBox);
      this.clickables.push(hitBox);
      this.scene.add(model);

      // Also create a scaled prep clone placed on the cutting board when selected
      const prepClone = createIngredientModel(info.id);
      prepClone.scale.setScalar(0.62);
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      prepClone.position.set(0.0 + col * 0.11, 0.931, -1.25 + row * 0.115);
      prepClone.visible = false;
      this.scene.add(prepClone);

      this.ingredientEntries.set(info.id, {
        group: model,
        ring,
        prepClone,
        baseY: pos[1],
      });
    });
  }

  private buildSteamPool() {
    const geo = new THREE.SphereGeometry(0.032, 10, 8);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.steamParticles.push({
        mesh,
        active: false,
        age: 0,
        maxAge: 1.5,
        vx: 0,
        vy: 0.35,
        vz: 0,
      });
    }
  }

  public syncSelectedIngredients(ids: string[]) {
    this.selectedIds = new Set(ids);
    this.ingredientEntries.forEach((entry, id) => {
      const selected = this.selectedIds.has(id);
      const mat = entry.ring.material as THREE.MeshBasicMaterial;
      mat.opacity = selected ? 0.9 : 0.0;
      entry.prepClone.visible = selected;
    });
  }

  public setFridgeOpen(open: boolean, silent = false) {
    if (this.fridgeOpen === open) return;
    this.fridgeOpen = open;
    if (!silent) {
      kitchenAudio.playFridgeDoor(open);
    }
    this.callbacks.onFridgeStateChange(open);
  }

  public setCameraPreset(preset: CameraPreset) {
    const target = CAMERA_PRESETS[preset];
    this.targetCamPos.copy(target.pos);
    this.targetLookAt.copy(target.look);
    this.cameraAnimating = true;

    if (preset === 'fridge' && !this.fridgeOpen) {
      this.setFridgeOpen(true);
    }
  }

  private disposeDishGroup(group: THREE.Group) {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
  }

  public showPlatedDish(recipe: Recipe, focusCamera = true) {
    this.clearPlatedDish();
    const dish = createPlatedDishModel(recipe.id);
    dish.scale.setScalar(0.05);
    this.servingAnchor.add(dish);
    this.platedDishGroup = dish;
    this.platedScale = 0.05;
    this.hasPlatedDish = true;

    // Clear raw morsels from wok after plating
    while (this.cookingContentGroup.children.length > 0) {
      const child = this.cookingContentGroup.children[0];
      this.cookingContentGroup.remove(child);
    }
    this.wokMorsels = [];

    if (focusCamera) {
      this.setCameraPreset('serve');
    }
  }

  public previewDishResult(recipe: Recipe) {
    this.stopCooking();
    this.activeRecipe = recipe;
    this.activeRecipeName = recipe.nama;
    this.showPlatedDish(recipe, true);
    kitchenAudio.playDishReady();
    this.callbacks.onCookingProgress(1, false, recipe.nama);
  }

  public clearPlatedDish() {
    if (this.platedDishGroup) {
      this.servingAnchor.remove(this.platedDishGroup);
      this.disposeDishGroup(this.platedDishGroup);
      this.platedDishGroup = null;
    }
    this.hasPlatedDish = false;
    this.platedScale = 0;
    this.serveSpotLight.intensity = 0;
  }

  public startCooking(recipe: Recipe) {
    this.clearPlatedDish();
    this.isCooking = true;
    this.cookingElapsed = 0;
    this.activeRecipe = recipe;
    this.activeRecipeName = recipe.nama;

    this.flameGroup.visible = true;
    this.setCameraPreset('stove');
    kitchenAudio.playIgniteStove();
    kitchenAudio.startSizzle(this.cookingDuration * 1000);

    // Clear previous wok morsels
    while (this.cookingContentGroup.children.length > 0) {
      const child = this.cookingContentGroup.children[0];
      this.cookingContentGroup.remove(child);
    }
    this.wokMorsels = [];

    // Populate wajan with colorful stylized chopped morsels matching recipe ingredients
    const colorMap: Record<string, number> = {};
    BAHAN_POPULER.forEach((b) => {
      colorMap[b.id] = new THREE.Color(b.accentHex).getHex();
    });

    const morselGeo = new THREE.DodecahedronGeometry(0.02, 0);
    const items = recipe.bahanUtama.length ? recipe.bahanUtama : ['telur', 'wortel', 'sawi putih'];

    for (let i = 0; i < 16; i++) {
      const ingId = items[i % items.length];
      const col = colorMap[ingId] ?? 0xf59e0b;
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
      const mesh = new THREE.Mesh(morselGeo, mat);
      const angle = (i / 16) * Math.PI * 2;
      const radius = 0.03 + (i % 3) * 0.032;
      mesh.position.set(Math.cos(angle) * radius, 0.015, Math.sin(angle) * radius);
      mesh.scale.set(1.1, 0.7, 0.9);
      this.cookingContentGroup.add(mesh);
      this.wokMorsels.push({
        mesh,
        angle,
        radius,
        speed: 1.8 + (i % 4) * 0.45,
        phase: i * 0.7,
      });
    }

    this.callbacks.onCookingProgress(0, true, recipe.nama);
  }

  public stopCooking() {
    this.isCooking = false;
    this.flameGroup.visible = false;
    this.stoveLight.intensity = 0;
    kitchenAudio.stopSizzle();
    this.callbacks.onCookingProgress(0, false, null);
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      const maxDistSq = e.pointerType === 'touch' ? 100 : 36;
      if (dx * dx + dy * dy > maxDistSq) return; // dragged, not clicked

      const rect = dom.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(_mouse, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickables, false);
      if (hits.length === 0) return;

      const data = hits[0].object.userData;
      if (data.interactiveType === 'fridge') {
        this.setFridgeOpen(!this.fridgeOpen);
      } else if (data.interactiveType === 'ingredient' && data.interactiveId) {
        const id = String(data.interactiveId);
        const willSelect = !this.selectedIds.has(id);
        kitchenAudio.playTap(willSelect);
        this.callbacks.onToggleIngredient(id);
      } else if (data.interactiveType === 'stove') {
        this.setCameraPreset('stove');
        this.callbacks.onStoveClick();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const now = performance.now();
      if (now - this.lastHoverCheck < 45) return;
      this.lastHoverCheck = now;

      const rect = dom.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(_mouse, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickables, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData;
        dom.style.cursor = 'pointer';
        this.callbacks.onHoverChange({
          id: data.interactiveId,
          label: data.label,
          hint: data.hint,
          x: e.clientX,
          y: e.clientY,
        });
      } else {
        dom.style.cursor = 'grab';
        this.callbacks.onHoverChange(null);
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const aspect = w / Math.max(h, 1);
      this.camera.fov = aspect < 1 ? Math.min(68, 44 + (1 - aspect) * 38) : 44;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointermove', onPointerMove);
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupListeners: () => void = () => {};

  private spawnSteam(originX = 1.41, originY = 1.04, originZ = -1.2, spread = 0.18) {
    const p = this.steamParticles.find((s) => !s.active);
    if (!p) return;
    p.active = true;
    p.age = 0;
    p.maxAge = 1.1 + Math.random() * 0.6;
    p.vx = (Math.random() - 0.5) * 0.06;
    p.vy = 0.25 + Math.random() * 0.12;
    p.vz = (Math.random() - 0.5) * 0.06;
    p.mesh.position.set(
      originX + (Math.random() - 0.5) * spread,
      originY,
      originZ + (Math.random() - 0.5) * spread,
    );
    p.mesh.scale.setScalar(0.45);
    p.mesh.visible = true;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.1);
      const elapsed = this.clock.elapsedTime;

      // 1. Fridge door exponential damping
      const targetAngle = this.fridgeOpen ? -Math.PI * 0.62 : 0;
      this.fridgeAngle = THREE.MathUtils.damp(this.fridgeAngle, targetAngle, 6.5, dt);
      this.fridgeDoorPivot.rotation.y = this.fridgeAngle;
      this.fridgeLight.intensity = THREE.MathUtils.damp(
        this.fridgeLight.intensity,
        this.fridgeOpen ? 1.8 : 0.0,
        7,
        dt,
      );

      // 2. Gentle hover/bob on selected ingredients
      this.ingredientEntries.forEach((entry, id) => {
        const isSel = this.selectedIds.has(id);
        const targetY = entry.baseY + (isSel ? 0.018 + Math.sin(elapsed * 3.2) * 0.004 : 0);
        entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, targetY, 8, dt);
      });

      // 3. Smooth camera preset transitions
      if (this.cameraAnimating) {
        const factor = 1 - Math.exp(-5.5 * dt);
        this.camera.position.lerp(this.targetCamPos, factor);
        this.controls.target.lerp(this.targetLookAt, factor);

        if (
          this.camera.position.distanceTo(this.targetCamPos) < 0.015 &&
          this.controls.target.distanceTo(this.targetLookAt) < 0.015
        ) {
          this.camera.position.copy(this.targetCamPos);
          this.controls.target.copy(this.targetLookAt);
          this.cameraAnimating = false;
        }
      }

      // 4. Cooking simulation animation (flame, spatula stir, food toss, steam)
      if (this.isCooking) {
        this.cookingElapsed += dt;
        const progress = Math.min(1, this.cookingElapsed / this.cookingDuration);
        this.callbacks.onCookingProgress(progress, true, this.activeRecipeName);

        // Flicker blue flame cones
        this.flameCones.forEach((cone, idx) => {
          const s = 0.85 + Math.sin(elapsed * 22 + idx * 1.3) * 0.25;
          cone.scale.set(1, s, 1);
        });
        this.stoveLight.intensity = 1.1 + Math.sin(elapsed * 18) * 0.2;

        // Stir spatula & wok toss
        this.spatulaMesh.position.x = 0.04 + Math.sin(elapsed * 5.2) * 0.06;
        this.spatulaMesh.position.z = 0.04 + Math.cos(elapsed * 5.2) * 0.05;
        this.wajanGroup.rotation.z = Math.sin(elapsed * 3.8) * 0.022;

        this.wokMorsels.forEach((m) => {
          m.angle += dt * m.speed;
          const hop = Math.abs(Math.sin(elapsed * 7.5 + m.phase)) * 0.032;
          m.mesh.position.set(
            Math.cos(m.angle) * m.radius,
            0.012 + hop,
            Math.sin(m.angle) * m.radius,
          );
          m.mesh.rotation.x += dt * 3;
          m.mesh.rotation.y += dt * 2;
        });

        this.steamSpawnAcc += dt;
        if (this.steamSpawnAcc > 0.14) {
          this.steamSpawnAcc = 0;
          this.spawnSteam(1.41, 1.04, -1.2, 0.18);
        }

        if (progress >= 1) {
          this.isCooking = false;
          this.flameGroup.visible = false;
          this.stoveLight.intensity = 0;
          this.wajanGroup.rotation.z = 0;
          kitchenAudio.playDishReady();
          if (this.activeRecipe) {
            this.showPlatedDish(this.activeRecipe, true);
          }
          this.callbacks.onCookingProgress(1, false, this.activeRecipeName);
        }
      }

      // 4b. Plated dish presentation pop-in & aromatic steam
      if (this.hasPlatedDish && this.platedDishGroup) {
        this.platedScale = THREE.MathUtils.damp(this.platedScale, 1.0, 8.5, dt);
        this.platedDishGroup.scale.setScalar(this.platedScale);
        this.serveSpotLight.intensity = THREE.MathUtils.damp(this.serveSpotLight.intensity, 1.4, 6, dt);

        if (!this.isCooking) {
          this.steamSpawnAcc += dt;
          if (this.steamSpawnAcc > 0.34) {
            this.steamSpawnAcc = 0;
            this.spawnSteam(0.86, 0.99, -1.04, 0.12);
          }
        }
      }

      // 5. Update steam particle pool
      this.steamParticles.forEach((p) => {
        if (!p.active) return;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          p.mesh.visible = false;
          return;
        }
        const t = p.age / p.maxAge;
        _vec3.set(p.vx * dt, p.vy * dt, p.vz * dt);
        p.mesh.position.add(_vec3);
        p.mesh.scale.setScalar(0.5 + t * 1.9);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(t * Math.PI) * 0.36;
      });

      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    kitchenAudio.stopSizzle();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.texturesToDispose.forEach((t) => t.dispose());
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
