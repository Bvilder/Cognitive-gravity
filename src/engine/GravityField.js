// =============================================================
// GravityField —— 基于 Pixi.js 的星空引力场引擎
// 职责：
//   · 深邃星空背景 + 漂浮星尘（移动端自动减量，防掉帧发热）
//   · 四象限星云（PC 十字分布 / 移动端竖排，由布局坐标驱动）
//   · 中心「认知星球」：被坍缩象限吸入时抖动发红；破局阶段可被 Pointer 拖拽
//   · 拖拽物理：对最近象限产生「吸力/排斥」手感（Matter 式弹簧 + 阻尼，纯手写轻量实现）
//   · 流星：自己的经验流星飞出 + 他人流星划过
// 跨端：全程 Pointer Events（鼠标/手指统一），touch-action:none 在 CSS 已禁用默认行为。
// =============================================================
import {
  Application,
  Container,
  Graphics,
  Text,
  TextStyle,
  Ticker,
} from 'pixi.js';
import { QUADRANTS, QUADRANT_KEYS, PHASE } from '../logic/constants.js';

export class GravityField {
  constructor(canvasHost, opts = {}) {
    this.host = canvasHost;
    this.onDragToQuadrant = opts.onDragToQuadrant || (() => {});
    this.onPlanetPickUp = opts.onPlanetPickUp || (() => {});
    this._onEscape = opts.onEscape || (() => {});
    this.levels = {};
    this.shake = { t: 0, mag: 0 };
    this.planetRingOn = false;
    this.phase = PHASE.IDLE_INPUT;

    this.isMobile = Math.min(window.innerWidth, window.innerHeight) < 768;
    this.app = new Application({
      resizeTo: canvasHost,
      antialias: !this.isMobile, // 移动端关抗锯齿省性能
      backgroundColor: 0x05060f,
      resolution: Math.min(window.devicePixelRatio || 1, this.isMobile ? 2 : 2),
      autoDensity: true,
    });
    canvasHost.appendChild(this.app.view);

    this.stage = this.app.stage;
    this.world = new Container();
    this.stage.addChild(this.world);

    this.quadrantNodes = {}; // key -> {gfx, label, x, y, loaded}
    this.meteors = [];
    this.dust = [];
    this.collapseParticles = [];

    this.planet = { x: 0, y: 0, vx: 0, vy: 0, r: 26, dragging: false, trapped: null };
    this.pointer = { x: 0, y: 0, active: false };

    this._buildLayers();
    this._buildDust();
    this._buildQuadrants();
    this._buildPlanet();
    this._bindPointer();

    this.app.ticker.add(this._tick, this);
    this._onResize = () => this._relayout();
    window.addEventListener('resize', this._onResize);
    this._relayout();
  }

  // ---------- 布局 ----------
  get W() {
    return this.app.renderer.width / this.app.renderer.resolution;
  }
  get H() {
    return this.app.renderer.height / this.app.renderer.resolution;
  }

  _buildLayers() {
    this.dustLayer = new Container();
    this.quadLayer = new Container();
    this.meteorLayer = new Container();
    this.collapseLayer = new Container();
    this.planetLayer = new Container();
    this.world.addChild(
      this.dustLayer,
      this.quadLayer,
      this.collapseLayer,
      this.planetLayer,
      this.meteorLayer
    );
  }

  _buildDust() {
    // 加密星尘；移动端仍适度减量防掉帧
    const count = this.isMobile ? 130 : 340;
    // 冷色系微光，营造深空全息氛围
    const palette = [0xffffff, 0xbcd4ff, 0xa9f0dd, 0xcdb8ff, 0x9fd0ff];
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      const size = Math.random() * 1.7 + 0.3;
      const tint = palette[(Math.random() * palette.length) | 0];
      g.beginFill(tint, 1);
      g.drawCircle(0, 0, size);
      g.endFill();
      g.x = Math.random() * window.innerWidth;
      g.y = Math.random() * window.innerHeight;
      g._tw = Math.random() * Math.PI * 2;
      g._sp = Math.random() * 0.004 + 0.001; // 更慢的闪烁
      g._amin = Math.random() * 0.15 + 0.05;
      g._amax = Math.random() * 0.5 + 0.4;
      g._dx = (Math.random() - 0.5) * 0.07;
      g._dy = (Math.random() - 0.5) * 0.07;
      this.dustLayer.addChild(g);
      this.dust.push(g);
    }
  }

  _buildQuadrants() {
    // 象限的「可见星云」已迁移到 DOM 层（NebulaField，支持 radial-gradient/blur/旋转）。
    // 这里仅保留纯数据锚点，供拖拽物理与坐标同步使用。
    for (const key of QUADRANT_KEYS) {
      const q = QUADRANTS[key];
      this.quadrantNodes[key] = {
        color: q.color,
        x: 0,
        y: 0,
        r: this.isMobile ? 62 : 96,
        loaded: 0, // 0~1 负载
        isAction: false,
      };
    }
  }

  _buildPlanet() {
    this.trailLayer = new Container();
    this.planetLayer.addChild(this.trailLayer);
    this.trail = []; // 拖尾粒子

    this.planetNode = new Container();
    this.planetRing = new Graphics();   // 里程碑星环（成就态）
    this.planetGlow = new Graphics();   // 外发光光晕（多层径向衰减）
    this.planetBody = new Graphics();   // 球体本体（径向渐变质感）
    this.planetSpec = new Graphics();   // 高光点
    this.planetNode.addChild(this.planetRing, this.planetGlow, this.planetBody, this.planetSpec);
    this.planetLayer.addChild(this.planetNode);
    this._drawPlanet(1);
  }

  // 用多层同心圆模拟 radial-gradient 发光球体，去掉硬边框
  _drawPlanet(scale = 1, trappedColor = null) {
    const r = this.planet.r * scale;
    const isTrapped = trappedColor != null;
    // 主色：被困为霓虹红，否则深空蓝紫
    const coreR = isTrapped ? 255 : 150;
    const coreG = isTrapped ? 110 : 200;
    const coreB = isTrapped ? 120 : 255;
    const glowHex = (coreR << 16) | (coreG << 8) | coreB;

    // ---- 外发光光晕：从中心向外 12 层指数衰减 ----
    this.planetGlow.clear();
    const layers = this.isMobile ? 9 : 14;
    for (let i = layers; i >= 1; i--) {
      const t = i / layers;
      const rad = r + t * (this.isMobile ? 46 : 78);
      this.planetGlow.beginFill(glowHex, 0.05 * (1 - t) + 0.015);
      this.planetGlow.drawCircle(0, 0, rad);
      this.planetGlow.endFill();
    }

    // ---- 球体本体：外深内亮的径向渐变 ----
    this.planetBody.clear();
    const steps = 10;
    for (let i = steps; i >= 0; i--) {
      const t = i / steps; // 1=外缘 0=核心
      const rr = r * (0.4 + 0.6 * t);
      const mix = 1 - t; // 越靠核心越亮
      const R = Math.round(coreR * (0.5 + 0.5 * mix) + 255 * mix * 0.4);
      const G = Math.round(coreG * (0.5 + 0.5 * mix) + 255 * mix * 0.4);
      const B = Math.round(coreB * (0.5 + 0.5 * mix) + 255 * mix * 0.4);
      const col = (Math.min(R, 255) << 16) | (Math.min(G, 255) << 8) | Math.min(B, 255);
      this.planetBody.beginFill(col, 0.9);
      this.planetBody.drawCircle(0, 0, rr);
      this.planetBody.endFill();
    }

    // ---- 高光点（偏左上）----
    this.planetSpec.clear();
    this.planetSpec.beginFill(0xffffff, 0.85);
    this.planetSpec.drawCircle(-r * 0.3, -r * 0.3, r * 0.22);
    this.planetSpec.endFill();
    this._planetGlowHex = glowHex;
  }

  // 里程碑星环：旋转的双环 + 外发光（成就态开启）
  _drawPlanetRing() {
    const g = this.planetRing;
    g.clear();
    if (!this.planetRingOn) return;
    const age = (performance.now() - (this.planetRingBorn || 0)) / 1000;
    const grow = Math.min(age * 2.2, 1); // 诞生时扩张动画
    const baseR = this.planet.r * (1.7 + 0.1 * Math.sin(age * 2));
    const col = 0xffe6a8;
    // 外发光
    for (let i = 4; i >= 1; i--) {
      g.lineStyle(2 + i, col, 0.05 * i * grow);
      g.drawCircle(0, 0, baseR * grow + i * 3);
    }
    // 主环
    g.lineStyle(2, col, 0.85 * grow);
    g.drawCircle(0, 0, baseR * grow);
    // 内环（略细、反向偏移感由旋转整体容器实现）
    g.lineStyle(1, 0xfff2d0, 0.5 * grow);
    g.drawCircle(0, 0, baseR * 0.78 * grow);
    // 环上点缀
    const dots = 3;
    for (let i = 0; i < dots; i++) {
      const a = age * 1.2 + (i / dots) * Math.PI * 2;
      const x = Math.cos(a) * baseR * grow;
      const y = Math.sin(a) * baseR * grow;
      g.beginFill(0xffffff, 0.9 * grow);
      g.drawCircle(x, y, 2.4);
      g.endFill();
    }
  }

  _relayout() {
    const W = this.W;
    const H = this.H;
    const cx = W / 2;
    const cy = H / 2;
    this.isMobile = Math.min(W, H) < 768;

    const n = this.quadrantNodes;
    if (this.isMobile) {
      // 移动端：环绕星球的小轨道（上下左右四点，半径随屏宽自适应）
      const rad = Math.min(W, H) * 0.3;
      const centerY = cy - H * 0.06;
      const pos = {
        Mind: [cx, centerY - rad],
        Vocation: [cx + rad, centerY],
        Body: [cx, centerY + rad],
        Spirit: [cx - rad, centerY],
      };
      for (const k of QUADRANT_KEYS) {
        n[k].x = pos[k][0];
        n[k].y = pos[k][1];
      }
      this.planet.homeX = cx;
      this.planet.homeY = centerY;
    } else {
      // PC 端：十字形分布
      const offX = Math.min(W * 0.28, 420);
      const offY = Math.min(H * 0.30, 320);
      const pos = {
        Mind: [cx, cy - offY],
        Vocation: [cx + offX, cy],
        Body: [cx, cy + offY],
        Spirit: [cx - offX, cy],
      };
      for (const k of QUADRANT_KEYS) {
        n[k].x = pos[k][0];
        n[k].y = pos[k][1];
      }
      this.planet.homeX = cx;
      this.planet.homeY = cy;
    }

    if (!this.planet.dragging && this.phase === PHASE.IDLE_INPUT) {
      this.planet.x = this.planet.homeX;
      this.planet.y = this.planet.homeY;
    }
  }

  // ---------- 外部状态同步 ----------
  setPhase(phase) {
    this.phase = phase;
  }

  // 同步各象限等级（用于 DOM 文字显示 Mind L1 固化）
  setLevels(levels) {
    this.levels = levels || {};
  }

  // 里程碑：给星球套上发光星环（成就态）
  setPlanetRing(on) {
    this.planetRingOn = !!on;
    if (on) this.planetRingBorn = performance.now();
  }

  // 高亮超载象限 + 标记行动象限
  applyAnalysis({ quadrant, load, action_quadrant }) {
    for (const k of QUADRANT_KEYS) {
      this.quadrantNodes[k].loaded = 0;
      this.quadrantNodes[k].isAction = false;
    }
    if (this.quadrantNodes[quadrant]) {
      this.quadrantNodes[quadrant].loaded = Math.max(0.2, (load || 80) / 100);
    }
    if (this.quadrantNodes[action_quadrant]) {
      this.quadrantNodes[action_quadrant].isAction = true;
    }
    this.planet.trapped = quadrant;
    this.actionQuadrant = action_quadrant;
    // 重置脱困进度
    this.planet.escapeCharge = 0;
    this.planet.escaped = false;
  }

  // 阶段 2：把输入文字碎裂成粒子飞向星球，再把星球吸入象限
  triggerCollapse(quadrant, originRect) {
    const target = this.quadrantNodes[quadrant];
    if (!target) return;
    // 生成碎裂粒子（从输入框位置飞向星球）
    const sx = originRect ? originRect.x : this.W / 2;
    const sy = originRect ? originRect.y : this.H - 80;
    for (let i = 0; i < (this.isMobile ? 26 : 46); i++) {
      const p = new Graphics();
      p.beginFill(target.color, 0.9);
      p.drawCircle(0, 0, Math.random() * 2.4 + 1);
      p.endFill();
      p.x = sx + (Math.random() - 0.5) * 120;
      p.y = sy + (Math.random() - 0.5) * 30;
      p._life = 1;
      this.collapseLayer.addChild(p);
      this.collapseParticles.push(p);
    }
    this.planet.trapped = quadrant;
  }

  // 阶段 2 收尾：锁定星球到象限
  lockPlanetToQuadrant(quadrant) {
    const t = this.quadrantNodes[quadrant];
    if (t) {
      this.planet.targetX = t.x;
      this.planet.targetY = t.y;
      this.planet.trapped = quadrant;
    }
  }

  // 阶段 3 结束：稳定星球回到中心
  stabilizePlanet() {
    this.planet.trapped = null;
    this.planet.targetX = this.planet.homeX;
    this.planet.targetY = this.planet.homeY;
  }

  // 阶段 4：放飞自己的流星
  launchMeteor(colorHex = 0xffd27f) {
    const g = new Graphics();
    const len = this.isMobile ? 60 : 110;
    g.beginFill(colorHex, 1);
    g.drawCircle(0, 0, 3);
    g.endFill();
    g.lineStyle(2, colorHex, 0.6);
    g.moveTo(0, 0);
    g.lineTo(-len, len * 0.5);
    g.x = this.planet.x;
    g.y = this.planet.y;
    g._vx = 6 + Math.random() * 3;
    g._vy = -(3 + Math.random() * 2);
    g._life = 1;
    g._out = true;
    this.meteorLayer.addChild(g);
    this.meteors.push(g);
  }

  // 他人流星划过屏幕
  incomingMeteor(colorHex = 0x8fd0ff) {
    const g = new Graphics();
    const len = this.isMobile ? 70 : 130;
    g.beginFill(colorHex, 1);
    g.drawCircle(0, 0, 3);
    g.endFill();
    g.lineStyle(2, colorHex, 0.6);
    g.moveTo(0, 0);
    g.lineTo(len, -len * 0.4);
    g.x = -40;
    g.y = this.H * (0.15 + Math.random() * 0.4);
    g._vx = 5 + Math.random() * 3;
    g._vy = 2 + Math.random() * 1.5;
    g._life = 1;
    g._out = false;
    this.meteorLayer.addChild(g);
    this.meteors.push(g);
  }

  // ---------- Pointer 拖拽（鼠标 + 触摸统一）----------
  _bindPointer() {
    const view = this.app.view;
    view.style.touchAction = 'none';

    const toLocal = (e) => {
      const rect = view.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    this._onDown = (e) => {
      const p = toLocal(e);
      const dx = p.x - this.planet.x;
      const dy = p.y - this.planet.y;
      const hit = Math.hypot(dx, dy) <= this.planet.r + (this.isMobile ? 34 : 20);
      // 仅破局阶段允许拖拽
      if (hit && this.phase === PHASE.DRAGGING_INTERVENTION) {
        this.planet.dragging = true;
        this.pointer.active = true;
        this.pointer.x = p.x;
        this.pointer.y = p.y;
        this.onPlanetPickUp();
        try { view.setPointerCapture(e.pointerId); } catch {}
      }
    };
    this._onMove = (e) => {
      if (!this.planet.dragging) return;
      const p = toLocal(e);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
    };
    this._onUp = (e) => {
      if (!this.planet.dragging) return;
      this.planet.dragging = false;
      this.pointer.active = false;
      // 松手判定：是否靠近行动象限
      const act = this.quadrantNodes[this.actionQuadrant];
      if (act) {
        const d = Math.hypot(this.planet.x - act.x, this.planet.y - act.y);
        if (d < act.r + 50) {
          this.onDragToQuadrant(this.actionQuadrant);
        }
      }
      try { view.releasePointerCapture(e.pointerId); } catch {}
    };

    view.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
  }

  // 触发屏幕震动（偏移 world 容器，衰减式）
  triggerShake(mag = 14) {
    this.shake.mag = Math.max(this.shake.mag, mag);
    this.shake.t = 1;
  }

  // ---------- 主循环 ----------
  _tick() {
    const dt = Math.min(this.app.ticker.deltaMS / 16.6667, 2);
    this._updateDust(dt);
    this._updateQuadrants(dt);
    this._updatePlanet(dt);
    this._updateCollapse(dt);
    this._updateMeteors(dt);
    this._updateShake(dt);
  }

  _updateShake(dt) {
    if (this.shake.t > 0) {
      this.shake.t -= 0.06 * dt;
      const m = this.shake.mag * Math.max(this.shake.t, 0);
      this.world.x = (Math.random() - 0.5) * m * 2;
      this.world.y = (Math.random() - 0.5) * m * 2;
      if (this.shake.t <= 0) {
        this.world.x = 0;
        this.world.y = 0;
        this.shake.mag = 0;
      }
    }
  }

  _updateDust(dt) {
    for (const d of this.dust) {
      d._tw += d._sp * dt;
      // 缓慢闪烁：在每颗星自己的 amin~amax 间呼吸
      const k = (Math.sin(d._tw) + 1) / 2;
      d.alpha = d._amin + (d._amax - d._amin) * k;
      d.x += d._dx * dt;
      d.y += d._dy * dt;
      if (d.x < 0) d.x = this.W;
      if (d.x > this.W) d.x = 0;
      if (d.y < 0) d.y = this.H;
      if (d.y > this.H) d.y = 0;
    }
  }

  _updateQuadrants() {
    // 象限视觉已迁移到 DOM 星云层（NebulaField），此处不再绘制 Pixi 图元。
    // 负载 / 行动态由 getSnapshot() 暴露给 React 同步。
  }

  _updatePlanet(dt) {
    const p = this.planet;

    if (p.dragging) {
      // 拖拽：弹簧跟随指针 + 行动象限吸力 / 超载象限「黑洞束缚」
      const trap = this.quadrantNodes[p.trapped];
      let bound = false;
      let trapDist = Infinity;
      if (trap && !p.escaped) {
        trapDist = Math.hypot(p.x - trap.x, p.y - trap.y);
        // 束缚半径内：星球被黑洞强力拉回，必须用力/快速甩动才能挣脱
        bound = trapDist < (this.isMobile ? 140 : 190);
      }

      // 指针弹簧力度：被束缚时削弱跟随（制造「拖不动」的阻力感）
      const follow = bound ? 0.14 : 0.36;
      p.vx += (this.pointer.x - p.x) * follow;
      p.vy += (this.pointer.y - p.y) * follow;

      if (bound) {
        // 黑洞回拉力（阻力核心）
        const dx = p.x - trap.x;
        const dy = p.y - trap.y;
        const d = trapDist || 1;
        const grip = (this.isMobile ? 140 : 190) - d;
        p.vx -= (dx / d) * grip * 0.05;
        p.vy -= (dy / d) * grip * 0.05;

        // 脱困充能：靠「指针离星球的瞬时拉扯距离」积累，甩得越猛涨得越快
        const pullPower = Math.hypot(this.pointer.x - p.x, this.pointer.y - p.y);
        p.escapeCharge = (p.escapeCharge || 0) + Math.max(0, pullPower - 14) * 0.015;
        if (p.escapeCharge >= 1) {
          // 挣脱！给一记朝指针方向的强冲量 + 触发屏幕震动
          p.escaped = true;
          p.escapeCharge = 1;
          const ax = this.pointer.x - p.x;
          const ay = this.pointer.y - p.y;
          const al = Math.hypot(ax, ay) || 1;
          p.vx += (ax / al) * 26;
          p.vy += (ay / al) * 26;
          this.triggerShake(this.isMobile ? 10 : 16);
          if (this._onEscape) this._onEscape();
        }
      } else {
        // 已脱困：正常吸向行动象限
        const act = this.quadrantNodes[this.actionQuadrant];
        if (act) {
          const dx = act.x - p.x;
          const dy = act.y - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          const pull = Math.min(240 / dist, 2.4);
          p.vx += (dx / dist) * pull;
          p.vy += (dy / dist) * pull;
        }
      }
      p.vx *= 0.62;
      p.vy *= 0.62;
    } else if (p.targetX != null) {
      // 动画归位 / 锁定
      p.vx += (p.targetX - p.x) * 0.12;
      p.vy += (p.targetY - p.y) * 0.12;
      p.vx *= 0.8;
      p.vy *= 0.8;
    } else if (p.trapped && this.phase === PHASE.COLLAPSING) {
      // 坍缩抖动：被困住的不安感
      const trap = this.quadrantNodes[p.trapped];
      if (trap) {
        p.vx += (trap.x - p.x) * 0.08 + (Math.random() - 0.5) * 2.2;
        p.vy += (trap.y - p.y) * 0.08 + (Math.random() - 0.5) * 2.2;
        p.vx *= 0.82;
        p.vy *= 0.82;
      }
    } else {
      // 待机：轻微漂浮
      const t = performance.now() / 1000;
      p.vx += Math.sin(t * 0.8) * 0.02;
      p.vy += Math.cos(t * 0.6) * 0.02;
      p.vx *= 0.9;
      p.vy *= 0.9;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // 画面边界软约束
    p.x = Math.max(p.r, Math.min(this.W - p.r, p.x));
    p.y = Math.max(p.r, Math.min(this.H - p.r, p.y));

    // 视觉：被困染红 / 拖拽放大发光
    let scale = 1;
    let trappedColor = null;
    if (p.dragging) scale = this.isMobile ? 1.35 : 1.18; // 手指按下放大发光
    if (p.trapped && this.phase !== PHASE.METEOR_ROUTING) {
      trappedColor = 0xff6b73;
      if (!p.dragging) scale = 1 + Math.sin(performance.now() / 120) * 0.04;
    }
    this._drawPlanet(scale, trappedColor);
    this._drawPlanetRing();
    this.planetNode.x = p.x;
    this.planetNode.y = p.y;

    // 拖拽发光拖尾：按速度持续生成，随时间衰减
    this._updateTrail(dt);
    if (p.dragging) {
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 0.6) this._emitTrail();
    }

    // 到位后清除 target
    if (p.targetX != null && Math.hypot(p.targetX - p.x, p.targetY - p.y) < 1.5) {
      p.targetX = null;
      p.targetY = null;
    }
  }

  _emitTrail() {
    const p = this.planet;
    const g = new Graphics();
    const hex = this._planetGlowHex ?? 0x96c8ff;
    g.beginFill(hex, 0.5);
    g.drawCircle(0, 0, p.r * (0.55 + Math.random() * 0.25));
    g.endFill();
    g.x = p.x + (Math.random() - 0.5) * 6;
    g.y = p.y + (Math.random() - 0.5) * 6;
    g._life = 1;
    this.trailLayer.addChild(g);
    this.trail.push(g);
    // 控制拖尾数量，避免移动端过载
    const cap = this.isMobile ? 14 : 26;
    if (this.trail.length > cap) {
      const old = this.trail.shift();
      this.trailLayer.removeChild(old);
      old.destroy();
    }
  }

  _updateTrail(dt) {
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i];
      t._life -= 0.06 * dt;
      t.alpha = Math.max(t._life, 0) * 0.5;
      t.scale.set(0.6 + (1 - t._life) * 0.8);
      if (t._life <= 0) {
        this.trailLayer.removeChild(t);
        t.destroy();
        this.trail.splice(i, 1);
      }
    }
  }

  _updateCollapse(dt) {
    for (let i = this.collapseParticles.length - 1; i >= 0; i--) {
      const p = this.collapseParticles[i];
      const dx = this.planet.x - p.x;
      const dy = this.planet.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      p.x += (dx / dist) * 7 * dt;
      p.y += (dy / dist) * 7 * dt;
      p._life -= 0.02 * dt;
      p.alpha = Math.max(p._life, 0);
      if (dist < 16 || p._life <= 0) {
        this.collapseLayer.removeChild(p);
        p.destroy();
        this.collapseParticles.splice(i, 1);
      }
    }
  }

  _updateMeteors(dt) {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.x += m._vx * dt;
      m.y += m._vy * dt;
      m._life -= 0.006 * dt;
      m.alpha = Math.max(m._life, 0);
      const off =
        m.x < -80 || m.x > this.W + 80 || m.y < -80 || m.y > this.H + 80 || m._life <= 0;
      if (off) {
        this.meteorLayer.removeChild(m);
        m.destroy();
        this.meteors.splice(i, 1);
      }
    }
  }

  getPlanetScreenPos() {
    return { x: this.planet.x, y: this.planet.y };
  }

  // 供 DOM 星云层每帧同步：各象限屏幕坐标 + 负载 + 行动态 + 等级 + 设备态
  getSnapshot() {
    const quads = {};
    for (const k of QUADRANT_KEYS) {
      const q = this.quadrantNodes[k];
      quads[k] = {
        x: q.x,
        y: q.y,
        r: q.r,
        loaded: q.loaded,
        isAction: q.isAction,
        level: (this.levels && this.levels[k]) || 1,
      };
    }
    return { quads, isMobile: this.isMobile, phase: this.phase };
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
    this.app.destroy(true, { children: true, texture: true, baseTexture: true });
  }
}
