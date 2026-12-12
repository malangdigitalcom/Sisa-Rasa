import * as THREE from 'three';

function makeEggGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const angle = t * Math.PI;
    const r = Math.sin(angle) * (0.022 + 0.005 * (1 - t));
    const y = (1 - Math.cos(angle)) * 0.032;
    pts.push(new THREE.Vector2(Math.max(0.0005, r), y));
  }
  return new THREE.LatheGeometry(pts, 18);
}

function makeBowlGeometry(radius: number, height: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * 0.48, 0),
    new THREE.Vector2(radius * 0.72, height * 0.35),
    new THREE.Vector2(radius, height),
    new THREE.Vector2(radius * 0.92, height),
    new THREE.Vector2(radius * 0.65, height * 0.35),
    new THREE.Vector2(radius * 0.42, height * 0.12),
    new THREE.Vector2(0.001, height * 0.12),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

function makePlateGroup(radius = 0.12, color = 0xf4f1ea): THREE.Mesh {
  const geo = makeBowlGeometry(radius, 0.024);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.25,
    metalness: 0.05,
  });
  const plate = new THREE.Mesh(geo, mat);
  plate.castShadow = true;
  plate.receiveShadow = true;
  return plate;
}

export function createIngredientModel(id: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `ingredient_${id}`;

  switch (id) {
    case 'telur': {
      const trayMat = new THREE.MeshStandardMaterial({ color: 0xc8b28e, roughness: 0.9, metalness: 0 });
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.13), trayMat);
      tray.position.y = 0.0125;
      tray.castShadow = true;
      tray.receiveShadow = true;
      group.add(tray);

      const eggGeo = makeEggGeometry();
      const eggMat = new THREE.MeshStandardMaterial({ color: 0xf1dec2, roughness: 0.42, metalness: 0 });
      const offsets = [
        [-0.048, -0.028],
        [0, -0.028],
        [0.048, -0.028],
        [-0.048, 0.028],
        [0, 0.028],
        [0.048, 0.028],
      ];
      offsets.forEach(([ox, oz]) => {
        const egg = new THREE.Mesh(eggGeo, eggMat);
        egg.position.set(ox, 0.016, oz);
        egg.castShadow = true;
        group.add(egg);
      });
      break;
    }

    case 'tahu': {
      group.add(makePlateGroup(0.11, 0xe8ece8));
      const tofuMat = new THREE.MeshStandardMaterial({
        color: 0xfbf8ef,
        roughness: 0.3,
        metalness: 0.0,
      });
      const positions: [number, number, number][] = [
        [-0.032, 0.036, -0.02],
        [0.032, 0.036, -0.015],
        [0, 0.036, 0.035],
        [-0.005, 0.072, 0.005],
      ];
      positions.forEach(([px, py, pz], idx) => {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.052), tofuMat);
        block.position.set(px, py, pz);
        block.rotation.y = idx * 0.35;
        block.castShadow = true;
        group.add(block);
      });
      break;
    }

    case 'tempe': {
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f772d, roughness: 0.65 });
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.01, 0.12), leafMat);
      leaf.position.y = 0.005;
      leaf.receiveShadow = true;
      group.add(leaf);

      const tempeMat = new THREE.MeshStandardMaterial({ color: 0xe3c896, roughness: 0.78 });
      const rindMat = new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.85 });
      for (let i = 0; i < 3; i++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.065), tempeMat);
        slab.position.set(-0.01 + i * 0.008, 0.021 + i * 0.022, 0);
        slab.rotation.y = (i - 1) * 0.14;
        slab.castShadow = true;
        group.add(slab);

        const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.004, 0.062), rindMat);
        topCap.position.set(slab.position.x, slab.position.y + 0.012, 0);
        topCap.rotation.y = slab.rotation.y;
        group.add(topCap);
      }
      break;
    }

    case 'ayam': {
      group.add(makePlateGroup(0.12, 0xf2efe9));
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xefc39b, roughness: 0.45 });
      const boneMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.6 });

      for (let i = 0; i < 2; i++) {
        const leg = new THREE.Group();
        const meat = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 14), skinMat);
        meat.scale.set(1.35, 0.85, 0.95);
        meat.castShadow = true;
        leg.add(meat);

        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.07, 10), boneMat);
        bone.rotation.z = Math.PI / 2;
        bone.position.set(0.055, 0, 0);
        bone.castShadow = true;
        leg.add(bone);

        const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), boneMat);
        knuckle.position.set(0.09, 0.004, 0);
        leg.add(knuckle);

        leg.position.set(-0.015, 0.042, (i === 0 ? -1 : 1) * 0.032);
        leg.rotation.y = i === 0 ? 0.25 : -0.3;
        group.add(leg);
      }
      break;
    }

    case 'sawi putih': {
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xeaf2d7, roughness: 0.42 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x8fb952, roughness: 0.55 });
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.14, 14), stemMat);
      core.rotation.z = Math.PI / 2;
      core.position.set(0, 0.044, 0);
      core.castShadow = true;
      group.add(core);

      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), leafMat);
        leaf.scale.set(1.5, 0.55, 0.85);
        const angle = (i / 5) * Math.PI * 2;
        leaf.position.set(0.035, 0.048 + Math.sin(angle) * 0.016, Math.cos(angle) * 0.022);
        leaf.castShadow = true;
        group.add(leaf);
      }
      break;
    }

    case 'wortel': {
      const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf46d14, roughness: 0.48 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f38, roughness: 0.65 });
      for (let i = 0; i < 3; i++) {
        const cGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.145, 14), carrotMat);
        body.rotation.z = Math.PI / 2;
        body.castShadow = true;
        cGroup.add(body);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), carrotMat);
        cap.position.set(0.072, 0, 0);
        cGroup.add(cap);

        for (let s = 0; s < 3; s++) {
          const sprig = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.045, 8), leafMat);
          sprig.rotation.z = -Math.PI / 2 + (s - 1) * 0.35;
          sprig.position.set(0.095, (s - 1) * 0.008, (s - 1) * 0.006);
          cGroup.add(sprig);
        }

        cGroup.position.set(0, 0.022 + (i === 2 ? 0.024 : 0), (i - 1) * 0.036);
        cGroup.rotation.y = (i - 1) * 0.18;
        group.add(cGroup);
      }
      break;
    }

    case 'kol': {
      const innerMat = new THREE.MeshStandardMaterial({ color: 0xcbe3b1, roughness: 0.52 });
      const outerMat = new THREE.MeshStandardMaterial({ color: 0x73a942, roughness: 0.58 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 16), innerMat);
      head.position.y = 0.068;
      head.castShadow = true;
      group.add(head);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), outerMat);
        leaf.scale.set(1.05, 0.9, 0.45);
        leaf.position.set(Math.cos(a) * 0.036, 0.064, Math.sin(a) * 0.036);
        leaf.rotation.y = -a + Math.PI / 2;
        leaf.castShadow = true;
        group.add(leaf);
      }
      break;
    }

    case 'bawang putih': {
      group.add(makePlateGroup(0.095, 0xc39b70));
      const garlicMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.45 });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xd4c8b4, roughness: 0.7 });
      [-0.032, 0.032].forEach((ox, idx) => {
        const bulb = new THREE.Group();
        for (let c = 0; c < 6; c++) {
          const a = (c / 6) * Math.PI * 2;
          const clove = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), garlicMat);
          clove.scale.set(0.85, 1.25, 0.85);
          clove.position.set(Math.cos(a) * 0.012, 0.02, Math.sin(a) * 0.012);
          clove.castShadow = true;
          bulb.add(clove);
        }
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.024, 8), stemMat);
        neck.position.y = 0.044;
        bulb.add(neck);
        bulb.position.set(ox, 0.016, idx === 0 ? 0.01 : -0.01);
        group.add(bulb);
      });
      break;
    }

    case 'bawang merah': {
      group.add(makePlateGroup(0.095, 0xc39b70));
      const shallotMat = new THREE.MeshStandardMaterial({ color: 0x9b2c54, roughness: 0.35 });
      const tipMat = new THREE.MeshStandardMaterial({ color: 0x70263f, roughness: 0.6 });
      const coords = [
        [-0.03, 0.015],
        [0.03, 0.012],
        [0, -0.028],
      ];
      coords.forEach(([ox, oz]) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), shallotMat);
        b.scale.set(0.95, 1.25, 0.95);
        b.position.set(ox, 0.036, oz);
        b.castShadow = true;
        group.add(b);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.018, 8), tipMat);
        tip.position.set(ox, 0.066, oz);
        group.add(tip);
      });
      break;
    }

    case 'nasi': {
      const bowl = makePlateGroup(0.11, 0x3b6e6c);
      bowl.scale.set(1, 2.2, 1);
      group.add(bowl);

      const riceMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.65 });
      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.092, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        riceMat,
      );
      mound.position.y = 0.042;
      mound.scale.set(1, 0.65, 1);
      mound.castShadow = true;
      group.add(mound);

      const woodMat = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.55 });
      for (let i = 0; i < 2; i++) {
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.002, 0.17, 8), woodMat);
        stick.rotation.z = Math.PI / 2 - 0.15;
        stick.rotation.y = 0.2 + i * 0.08;
        stick.position.set(0.02, 0.072, -0.02 + i * 0.014);
        group.add(stick);
      }
      break;
    }

    case 'mie': {
      const trayMat = new THREE.MeshStandardMaterial({ color: 0xe5e0d5, roughness: 0.4 });
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.016, 0.12), trayMat);
      tray.position.y = 0.008;
      tray.receiveShadow = true;
      group.add(tray);

      const noodleMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.45 });
      for (let row = 0; row < 4; row++) {
        const pts: THREE.Vector3[] = [];
        const z = -0.036 + row * 0.024;
        for (let k = 0; k <= 12; k++) {
          const x = -0.055 + (k / 12) * 0.11;
          const y = 0.032 + Math.sin(k * 1.4 + row) * 0.008;
          pts.push(new THREE.Vector3(x, y, z + Math.cos(k * 1.1) * 0.006));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.008, 6, false), noodleMat);
        tube.castShadow = true;
        group.add(tube);
      }
      break;
    }

    case 'sosis': {
      group.add(makePlateGroup(0.11, 0xf2efe9));
      const sausageMat = new THREE.MeshStandardMaterial({ color: 0xb8432e, roughness: 0.32 });
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.09, 8, 12), sausageMat);
        s.rotation.z = Math.PI / 2;
        s.rotation.y = (i - 1) * 0.15;
        s.position.set(0, 0.034 + (i === 2 ? 0.022 : 0), (i - 1) * 0.028);
        s.castShadow = true;
        group.add(s);
      }
      break;
    }

    case 'tomat': {
      group.add(makePlateGroup(0.1, 0xf4f1ea));
      const tomatoMat = new THREE.MeshPhysicalMaterial({
        color: 0xd92616,
        roughness: 0.18,
        clearcoat: 0.75,
        clearcoatRoughness: 0.15,
      });
      const calyxMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.6 });
      const coords = [
        [-0.032, 0.018],
        [0.032, 0.016],
        [0, -0.03],
      ];
      coords.forEach(([ox, oz]) => {
        const tom = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 14), tomatoMat);
        tom.scale.set(1, 0.85, 1);
        tom.position.set(ox, 0.04, oz);
        tom.castShadow = true;
        group.add(tom);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.004, 0.016, 6), calyxMat);
        stem.position.set(ox, 0.066, oz);
        group.add(stem);
      });
      break;
    }

    case 'cabai':
    default: {
      group.add(makePlateGroup(0.095, 0xf4f1ea));
      const chiliMat = new THREE.MeshPhysicalMaterial({
        color: 0xd61c1c,
        roughness: 0.22,
        clearcoat: 0.6,
      });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3e, roughness: 0.6 });
      for (let i = 0; i < 4; i++) {
        const z = -0.03 + i * 0.02;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.055, 0.025, z),
          new THREE.Vector3(-0.01, 0.034, z + 0.006),
          new THREE.Vector3(0.04, 0.028, z - 0.004),
          new THREE.Vector3(0.065, 0.022, z),
        ]);
        const chili = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0075, 8, false), chiliMat);
        chili.castShadow = true;
        group.add(chili);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.018, 6), stemMat);
        stem.rotation.z = -Math.PI / 2.4;
        stem.position.set(-0.062, 0.03, z);
        group.add(stem);
      }
      break;
    }
  }

  return group;
}
