import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const COLORS = {
  // classic DFS colouring
  white: 0xf2f4f8, // never visited
  gray: 0x6f7787, // discovered, still on the DFS stack
  black: 0x15181f, // finished
  // node outline rings
  ring: 0x7d88a3,
  ringCurrent: 0xffc23d, // node DFS is exploring right now
  ringCycle: 0xff3b3b, // part of a cycle found so far
  // edges
  edge: 0x4a5670,
  tree: 0xffc23d,
  skip: 0x30384a,
  cycle: 0xff3b3b,
  ok: 0x2fd27a,
};

const NODE_R = 0.55;
const EDGE_R = 0.06;
const up = new THREE.Vector3(0, 1, 0);

export class GraphView {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f19);
    this.scene.fog = new THREE.Fog(0x0b0f19, 40, 90);

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
    this.camera.position.set(0, 4, 22);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.6;

    this.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x202030, 1.1));
    const dir = new THREE.DirectionalLight(0xffffff, 1.6);
    dir.position.set(8, 14, 10);
    this.scene.add(dir);

    this.addStars();
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.nodeGeo = new THREE.SphereGeometry(NODE_R, 32, 20);
    this.edgeGeo = new THREE.CylinderGeometry(EDGE_R, EDGE_R, 1, 10, 1, true);
    this.coneGeo = new THREE.ConeGeometry(0.2, 0.5, 16);
    this.loopGeo = new THREE.TorusGeometry(0.45, EDGE_R, 10, 40);

    this.nodes = [];
    this.edges = [];
    this.pulses = new Map();

    addEventListener('resize', () => this.resize());
    this.resize();
  }

  addStars() {
    const g = new THREE.BufferGeometry();
    const p = [];
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(60 + Math.random() * 80);
      p.push(v.x, v.y, v.z);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8899bb, size: 0.25, fog: false })));
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // keep the graph centred in the area not covered by the side panel
    const panel = document.getElementById('panel');
    const open = panel && !document.body.classList.contains('collapsed');
    if (open && w > 700) this.camera.setViewOffset(w, h, -(panel.offsetWidth + 12) / 2, 0, w, h);
    else if (open) this.camera.setViewOffset(w, h, 0, -Math.min(panel.offsetHeight + 12, h * 0.6) / 2, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  clear() {
    for (const obj of [...this.group.children]) {
      obj.traverse((o) => {
        if (o.material) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      this.group.remove(obj);
    }
    this.nodes = [];
    this.edges = [];
    this.pulses.clear();
  }

  setGraph(labels, edges, directed) {
    this.clear();
    this.directed = directed;
    const n = labels.length;
    const spread = 2 + Math.cbrt(n) * 2.2;

    labels.forEach((label, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: COLORS.white, roughness: 0.35, metalness: 0.1 });
      const mesh = new THREE.Mesh(this.nodeGeo, mat);
      // outline ring (back faces of a slightly larger sphere) keeps black nodes visible
      const ring = new THREE.Mesh(this.nodeGeo, new THREE.MeshBasicMaterial({ color: COLORS.ring, side: THREE.BackSide }));
      ring.scale.setScalar(1.16);
      mesh.add(ring);
      const pos = new THREE.Vector3().randomDirection().multiplyScalar(Math.random() * spread);
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.001); // pop-in animation
      const sprite = makeLabel(label);
      this.group.add(mesh, sprite);
      this.nodes.push({ mesh, ring, sprite, pos, vel: new THREE.Vector3(), appear: i * 0.06 });
    });

    const pairs = new Set(edges.map((e) => `${e.from}|${e.to}`));
    edges.forEach((e, id) => {
      const mat = new THREE.MeshStandardMaterial({ color: COLORS.edge, roughness: 0.5, transparent: true, opacity: 0 });
      const selfLoop = e.from === e.to;
      const mesh = new THREE.Mesh(selfLoop ? this.loopGeo : this.edgeGeo, mat);
      let cone = null;
      if (directed) {
        cone = new THREE.Mesh(this.coneGeo, mat);
        this.group.add(cone);
      }
      this.group.add(mesh);
      const twin = directed && !selfLoop && pairs.has(`${e.to}|${e.from}`);
      this.edges.push({ ...e, id, mesh, cone, mat, selfLoop, twin });
    });

    this.layoutT = 0;
    this.updateMeshes();
  }

  // One step of a 3D force-directed layout (Fruchterman–Reingold style).
  stepLayout(temperature) {
    const N = this.nodes, k = 3.2;
    const d = new THREE.Vector3();
    for (const a of N) a.vel.set(0, 0, 0);
    for (let i = 0; i < N.length; i++) {
      for (let j = i + 1; j < N.length; j++) {
        d.subVectors(N[i].pos, N[j].pos);
        let dist = d.length();
        if (dist < 0.01) {
          d.randomDirection();
          dist = 0.01;
        }
        const f = (k * k) / dist;
        d.multiplyScalar(f / dist);
        N[i].vel.add(d);
        N[j].vel.sub(d);
      }
    }
    for (const e of this.edges) {
      if (e.selfLoop) continue;
      const a = N[e.from], b = N[e.to];
      d.subVectors(a.pos, b.pos);
      const dist = Math.max(d.length(), 0.01);
      d.multiplyScalar(dist / k);
      a.vel.sub(d);
      b.vel.add(d);
    }
    for (const a of N) {
      a.vel.addScaledVector(a.pos, -0.12); // gravity to center
      const len = a.vel.length();
      if (len > temperature) a.vel.multiplyScalar(temperature / len);
      a.pos.add(a.vel);
    }
  }

  updateMeshes() {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    const center = new THREE.Vector3();
    for (const n of this.nodes) {
      n.mesh.position.copy(n.pos);
      n.sprite.position.copy(n.pos).add(new THREE.Vector3(0, NODE_R + 0.45, 0));
      center.add(n.pos);
    }
    if (this.nodes.length) center.divideScalar(this.nodes.length);

    for (const e of this.edges) {
      a.copy(this.nodes[e.from].pos);
      if (e.selfLoop) {
        dir.subVectors(a, center);
        if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0);
        dir.normalize();
        e.mesh.position.copy(a).addScaledVector(dir, NODE_R + 0.35);
        e.mesh.lookAt(e.mesh.position.clone().add(up.clone().cross(dir).normalize().add(new THREE.Vector3(0, 0, 1e-3))));
        if (e.cone) {
          e.cone.position.copy(a).addScaledVector(dir, NODE_R + 0.8);
          e.cone.quaternion.setFromUnitVectors(up, dir.clone().negate());
          e.cone.scale.setScalar(0.7);
        }
        continue;
      }
      b.copy(this.nodes[e.to].pos);
      dir.subVectors(b, a);
      const len = dir.length();
      dir.normalize();
      if (e.twin) {
        // offset the two opposite directed edges so both are visible
        side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize().multiplyScalar(0.2);
        a.add(side);
        b.add(side);
      }
      const start = a.clone().addScaledVector(dir, NODE_R * 0.9);
      const end = b.clone().addScaledVector(dir, -(this.directed ? NODE_R + 0.45 : NODE_R * 0.9));
      const segLen = Math.max(start.distanceTo(end), 0.01);
      e.mesh.position.addVectors(start, end).multiplyScalar(0.5);
      e.mesh.quaternion.setFromUnitVectors(up, dir);
      e.mesh.scale.set(1, len > NODE_R * 2 ? segLen : 0.01, 1);
      if (e.cone) {
        e.cone.position.copy(b).addScaledVector(dir, -(NODE_R + 0.22));
        e.cone.quaternion.setFromUnitVectors(up, dir);
      }
    }
  }

  // Animate the graph appearing + settling. Returns true when finished.
  tickLayout(dt) {
    this.layoutT += dt;
    const DURATION = 2.2;
    const t = Math.min(this.layoutT / DURATION, 1);
    this.stepLayout(0.6 * (1 - t) + 0.02);
    for (const n of this.nodes) {
      const s = THREE.MathUtils.clamp((this.layoutT - n.appear) / 0.35, 0, 1);
      n.mesh.scale.setScalar(easeOutBack(s) || 0.001);
      n.sprite.material.opacity = s;
    }
    const edgeAlpha = THREE.MathUtils.clamp((this.layoutT - 0.6) / 0.8, 0, 1);
    for (const e of this.edges) e.mat.opacity = edgeAlpha;
    this.updateMeshes();
    return t >= 1 && this.layoutT > this.nodes.length * 0.06 + 0.4;
  }

  fitCamera() {
    const box = new THREE.Box3();
    for (const n of this.nodes) box.expandByPoint(n.pos);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(sphere.radius, 3) + 1.5;
    const dist = r / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.controls.target.copy(sphere.center);
    const dirv = this.camera.position.clone().sub(sphere.center).normalize();
    this.camera.position.copy(sphere.center).addScaledVector(dirv, dist * 1.05);
  }

  setNode(i, color, pulse = false, glow = 0.35) {
    const m = this.nodes[i].mesh.material;
    m.color.setHex(color);
    m.emissive.setHex(color);
    m.emissiveIntensity = glow;
    if (pulse) this.pulses.set(this.nodes[i].mesh, 0);
  }

  setRing(i, color, size = 1.16) {
    const r = this.nodes[i].ring;
    r.material.color.setHex(color);
    r.scale.setScalar(size);
  }

  setEdge(id, color, thick = 1) {
    const e = this.edges[id];
    e.mat.color.setHex(color);
    e.mat.emissive.setHex(color);
    e.mat.emissiveIntensity = 0.4;
    e.mesh.scale.x = e.mesh.scale.z = thick;
    if (e.selfLoop) e.mesh.scale.setScalar(thick > 1 ? 1.15 : 1);
  }

  render(dt) {
    for (const [mesh, t] of this.pulses) {
      const nt = t + dt;
      const s = 1 + 0.45 * Math.sin(Math.min(nt / 0.35, 1) * Math.PI);
      mesh.scale.setScalar(s);
      if (nt >= 0.35) {
        mesh.scale.setScalar(1);
        this.pulses.delete(mesh);
      } else this.pulses.set(mesh, nt);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

function easeOutBack(x) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function makeLabel(text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = 'bold 56px system-ui, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 36;
  c.width = Math.max(w, 72);
  c.height = 80;
  ctx.font = font;
  ctx.fillStyle = 'rgba(10,14,25,0.75)';
  roundRect(ctx, 2, 6, c.width - 4, 68, 18);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, opacity: 0 });
  const s = new THREE.Sprite(mat);
  s.renderOrder = 10;
  const h = 0.7;
  s.scale.set((h * c.width) / c.height, h, 1);
  return s;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
