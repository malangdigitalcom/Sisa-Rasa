import * as THREE from 'three';

function createServingPlate(color = 0xf7f4ed, radius = 0.175): THREE.Group {
  const plateGroup = new THREE.Group();

  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * 0.56, 0),
    new THREE.Vector2(radius * 0.78, 0.012),
    new THREE.Vector2(radius, 0.026),
    new THREE.Vector2(radius * 0.96, 0.03),
    new THREE.Vector2(radius * 0.72, 0.016),
    new THREE.Vector2(radius * 0.52, 0.008),
    new THREE.Vector2(0.001, 0.008),
  ];
  const plateGeo = new THREE.LatheGeometry(pts, 28);
  const plateMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.2,
    metalness: 0.06,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.castShadow = true;
  plate.receiveShadow = true;
  plateGroup.add(plate);

  // Subtle ceramic rim accent
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.95, 0.003, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0x3b6e6c, roughness: 0.35 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.027;
  plateGroup.add(rim);

  return plateGroup;
}

function createServingBowl(color = 0x365b59, radius = 0.145): THREE.Group {
  const bowlGroup = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * 0.45, 0),
    new THREE.Vector2(radius * 0.76, 0.036),
    new THREE.Vector2(radius, 0.088),
    new THREE.Vector2(radius * 0.92, 0.088),
    new THREE.Vector2(radius * 0.68, 0.038),
    new THREE.Vector2(radius * 0.4, 0.014),
    new THREE.Vector2(0.001, 0.014),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.24,
    metalness: 0.08,
  });
  const bowl = new THREE.Mesh(geo, mat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  bowlGroup.add(bowl);
  return bowlGroup;
}

export function createPlatedDishModel(recipeId: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `dish_${recipeId}`;

  switch (recipeId) {
    case 'orak-arik-sawi': {
      group.add(createServingPlate(0xf8f5ee));
      const eggMat = new THREE.MeshStandardMaterial({ color: 0xf6c445, roughness: 0.45 });
      const tofuMat = new THREE.MeshStandardMaterial({ color: 0xf4e4bd, roughness: 0.5 });
      const sawiMat = new THREE.MeshStandardMaterial({ color: 0x99c255, roughness: 0.48 });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xeff5db, roughness: 0.4 });

      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 0.025 + (i % 3) * 0.03;
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.022, 0), eggMat);
        puff.scale.set(1.2, 0.75, 1);
        puff.position.set(Math.cos(a) * r, 0.026 + (i % 2) * 0.01, Math.sin(a) * r);
        puff.castShadow = true;
        group.add(puff);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const tofu = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.024), tofuMat);
        tofu.position.set(Math.cos(a) * 0.06, 0.032, Math.sin(a) * 0.06);
        tofu.rotation.set(0.2 * i, 0.5 * i, 0);
        tofu.castShadow = true;
        group.add(tofu);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.15;
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(0.042, 0.008, 0.022),
          i % 2 === 0 ? sawiMat : stemMat,
        );
        leaf.position.set(Math.cos(a) * 0.055, 0.038, Math.sin(a) * 0.055);
        leaf.rotation.y = a;
        leaf.rotation.z = 0.18;
        group.add(leaf);
      }
      break;
    }

    case 'nasi-goreng-kampung': {
      group.add(createServingPlate(0xf6f3eb));
      // Savory soy-brown fried rice dome
      const riceMat = new THREE.MeshStandardMaterial({ color: 0xb77b43, roughness: 0.65 });
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 22, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        riceMat,
      );
      dome.scale.set(1.05, 0.68, 1.05);
      dome.position.y = 0.014;
      dome.castShadow = true;
      group.add(dome);

      // Sunny-side-up fried egg on top
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.32 });
      const yolkMat = new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        roughness: 0.15,
        clearcoat: 0.7,
      });
      const eggWhite = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.008, 16), whiteMat);
      eggWhite.position.set(0.01, 0.072, 0.01);
      eggWhite.rotation.x = 0.12;
      group.add(eggWhite);
      const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), yolkMat);
      yolk.scale.set(1, 0.6, 1);
      yolk.position.set(0.01, 0.078, 0.01);
      group.add(yolk);

      // Sausage slices & cucumber/tomato garnish
      const sausageMat = new THREE.MeshStandardMaterial({ color: 0xa63c2b, roughness: 0.35 });
      const cucumberMat = new THREE.MeshStandardMaterial({ color: 0x6ba349, roughness: 0.45 });
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.009, 12), sausageMat);
        const a = (i / 4) * Math.PI + 0.3;
        s.position.set(Math.cos(a) * 0.088, 0.024, Math.sin(a) * 0.088);
        s.rotation.z = 0.2;
        group.add(s);
      }
      for (let i = 0; i < 2; i++) {
        const cuc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.007, 14), cucumberMat);
        cuc.position.set(-0.085 + i * 0.032, 0.022, -0.065);
        cuc.rotation.x = 0.2;
        group.add(cuc);
      }
      break;
    }

    case 'tumis-tempe-wortel': {
      group.add(createServingPlate(0xf6f2ea));
      const tempeMat = new THREE.MeshStandardMaterial({ color: 0x9c6228, roughness: 0.45 });
      const wortelMat = new THREE.MeshStandardMaterial({ color: 0xf27405, roughness: 0.38 });
      const chiliMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.3 });

      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = 0.03 + (i % 2) * 0.035;
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.018), tempeMat);
        t.position.set(Math.cos(a) * r, 0.026 + (i % 3) * 0.008, Math.sin(a) * r);
        t.rotation.set(0.15 * i, a, 0.1);
        t.castShadow = true;
        group.add(t);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.01), wortelMat);
        w.position.set(Math.cos(a) * 0.055, 0.036, Math.sin(a) * 0.055);
        w.rotation.y = a + 0.5;
        group.add(w);
      }
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.005, 8), chiliMat);
        c.position.set((i - 1.5) * 0.026, 0.044, (i % 2 === 0 ? 1 : -1) * 0.022);
        group.add(c);
      }
      break;
    }

    case 'sup-ayam-wortel': {
      group.add(createServingBowl(0x3b6e6c));
      // Glossy warm broth surface
      const broth = new THREE.Mesh(
        new THREE.CircleGeometry(0.125, 24),
        new THREE.MeshPhysicalMaterial({
          color: 0xe6be68,
          roughness: 0.1,
          clearcoat: 0.85,
          transparent: true,
          opacity: 0.88,
        }),
      );
      broth.rotation.x = -Math.PI / 2;
      broth.position.y = 0.068;
      group.add(broth);

      // Chicken piece, carrot coins, cabbage & tomato
      const chickenMat = new THREE.MeshStandardMaterial({ color: 0xf1d6b8, roughness: 0.45 });
      const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf46d14, roughness: 0.4 });
      const kolMat = new THREE.MeshStandardMaterial({ color: 0x8cc060, roughness: 0.5 });
      const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });

      const chicken = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), chickenMat);
      chicken.scale.set(1.3, 0.8, 0.9);
      chicken.position.set(-0.02, 0.068, 0.01);
      group.add(chicken);

      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 12), carrotMat);
        coin.position.set(Math.cos(a) * 0.058, 0.068, Math.sin(a) * 0.058);
        coin.rotation.x = 0.25;
        group.add(coin);
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.006, 0.028), kolMat);
        leaf.position.set(Math.cos(a) * 0.048, 0.071, Math.sin(a) * 0.048);
        leaf.rotation.y = a;
        group.add(leaf);
      }
      const tom = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), tomatoMat);
      tom.position.set(0.045, 0.07, -0.02);
      group.add(tom);
      break;
    }

    case 'mie-goreng-kilat': {
      group.add(createServingPlate(0xf7f3eb));
      const noodleMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.42 });
      for (let ring = 0; ring < 5; ring++) {
        const pts: THREE.Vector3[] = [];
        const rBase = 0.03 + ring * 0.016;
        for (let k = 0; k <= 18; k++) {
          const a = (k / 18) * Math.PI * 2;
          const r = rBase + Math.sin(k * 2.5 + ring) * 0.008;
          const y = 0.025 + (4 - ring) * 0.007 + Math.cos(k * 3) * 0.004;
          pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
        }
        const curve = new THREE.CatmullRomCurve3(pts, true);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.007, 6, true), noodleMat);
        tube.castShadow = true;
        group.add(tube);
      }

      const sawiMat = new THREE.MeshStandardMaterial({ color: 0x7db343, roughness: 0.48 });
      const eggMat = new THREE.MeshStandardMaterial({ color: 0xf7cf52, roughness: 0.45 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.026, 0.008, 0.016),
          i % 2 === 0 ? sawiMat : eggMat,
        );
        m.position.set(Math.cos(a) * 0.048, 0.056, Math.sin(a) * 0.048);
        m.rotation.y = a;
        group.add(m);
      }
      break;
    }

    case 'tahu-telur-crispy':
    default: {
      group.add(createServingPlate(0xf6f3ec));
      const crispyMat = new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.52 });
      const pattie = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.03, 22), crispyMat);
      pattie.position.y = 0.028;
      pattie.castShadow = true;
      group.add(pattie);

      // Golden crispy bumps & sweet soy drizzle
      const glazeMat = new THREE.MeshPhysicalMaterial({
        color: 0x3a1d0c,
        roughness: 0.12,
        clearcoat: 0.8,
      });
      const chiliMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bump = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), crispyMat);
        bump.scale.set(1.2, 0.6, 1.2);
        bump.position.set(Math.cos(a) * 0.045, 0.042, Math.sin(a) * 0.045);
        group.add(bump);
      }
      const drizzle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 6, 20), glazeMat);
      drizzle.rotation.x = Math.PI / 2;
      drizzle.position.y = 0.046;
      group.add(drizzle);
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.005, 8), chiliMat);
        c.position.set((i - 1.5) * 0.022, 0.048, (i % 2 === 0 ? 1 : -1) * 0.018);
        group.add(c);
      }
      break;
    }
  }

  return group;
}
