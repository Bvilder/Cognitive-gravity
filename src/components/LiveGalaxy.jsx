import React, { useRef, useEffect } from 'react';
import { DOMAINS, DOMAIN_KEYS } from '../logic/galaxy.js';
import nebulaUrl from '../assets/nebula-smoke.png';

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function makeStarTrails() {
  const rnd = seeded(20261124);
  return Array.from({ length: 72 }, (_, i) => {
    const upper = rnd() > 0.68;
    const broken = rnd() > 0.42;
    const tier = rnd();
    return {
      rn: 0.12 + (i / 72) * 1.28 + (rnd() - 0.5) * 0.02,
      start: upper ? 3.25 + rnd() * 1.7 : 0.78 + rnd() * 2.5,
      sweep: 0.65 + rnd() * 1.5,
      w: tier > 0.92 ? 0.9 + rnd() * 0.35 : 0.45 + rnd() * 0.35,
      o: tier > 0.92 ? 0.17 + rnd() * 0.1 : 0.05 + rnd() * 0.07,
      dash: broken ? [120 + rnd() * 260, 20 + rnd() * 70] : [],
      offset: rnd() * 300,
      speed: 0.6 + rnd() * 0.8,
    };
  });
}

// =============================================================
// 活星系背景（Canvas 2D）
// 层次：深空 → 长曝光星轨 → 银河旋转星尘 → 四色星云 → 恒星轨道 → 流星 → 中心主星
//       → 鼠标粒子尾迹 → 对话涟漪
// 性能要点：rAF 在开头调度（防中断）、rect 缓存、尾迹数量上限、坐标校验。
// =============================================================
export default function LiveGalaxy({ domains = {}, stars = [], pulse, center = null, focus = null, bonds = {} }) {
  const canvasRef = useRef(null);
  const nebTexRef = useRef(null);
  const propsRef = useRef({ domains, stars, center, focus, bonds });
  const stateRef = useRef({
    dust: [],
    starObjs: [],
    ripples: [],
    meteors: [],
    trail: [],
    starTrails: makeStarTrails(),
    t: 0,
    mouse: { x: 0, y: 0, active: false, lastX: 0, lastY: 0 },
  });

  propsRef.current = { domains, stars, center, focus, bonds };

  // 初始化星尘：极坐标分布，围绕中心旋转（银河流动感）
  useEffect(() => {
    const s = stateRef.current;
    if (s.dust.length === 0) {
      for (let i = 0; i < 200; i++) {
        s.dust.push({
          angle: Math.random() * Math.PI * 2,
          radius: Math.sqrt(Math.random()),
          speed: 0.0012 + Math.random() * 0.0022,
          r: Math.random() * 1.7 + 0.4,
          tw: Math.random() * 6,
          sp: Math.random() * 0.014 + 0.005,
        });
      }
    }
  }, []);

  // 恒星入场
  useEffect(() => {
    const s = stateRef.current;
    const existing = new Set(s.starObjs.map((o) => o.id));
    for (const st of stars || []) {
      if (!existing.has(st.id)) {
        s.starObjs.push({
          id: st.id,
          name: st.name,
          domain: st.domain,
          ang: Math.random() * Math.PI * 2,
          rad: 44 + Math.random() * 36,
          born: performance.now(),
          orbitSpeed: 0.003 + Math.random() * 0.004,
        });
      }
    }
  }, [stars]);

  // 对话涟漪
  useEffect(() => {
    if (!pulse || !pulse.key) return;
    const s = stateRef.current;
    s.ripples.push({ domain: pulse.domain, tone: pulse.tone, born: performance.now() });
  }, [pulse?.key]);

  // 烟雾星云纹理：加载黑底白烟贴图，染成四个星域颜色（黑底彩烟，供 screen 叠加）
  useEffect(() => {
    const img = new Image();
    img.src = nebulaUrl;
    img.onload = () => {
      const S = 512;
      const make = (rgb) => {
        const c = document.createElement('canvas');
        c.width = S;
        c.height = S;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, S, S);
        g.fillStyle = '#000';
        g.fillRect(S * 0.76, S * 0.88, S * 0.24, S * 0.12); // 遮掉右下角水印
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgb(${rgb})`;
        g.fillRect(0, 0, S, S);
        // 边缘淡出：叠加到深空时不出现硬边
        g.globalCompositeOperation = 'destination-in';
        const fade = g.createRadialGradient(S / 2, S / 2, S * 0.16, S / 2, S / 2, S * 0.5);
        fade.addColorStop(0, 'rgba(0,0,0,1)');
        fade.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = fade;
        g.fillRect(0, 0, S, S);
        g.globalCompositeOperation = 'source-over';
        return c;
      };
      nebTexRef.current = Object.fromEntries(DOMAIN_KEYS.map((k) => [k, make(DOMAINS[k].rgb)]));
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    const s = stateRef.current;

    // 缓存 rect，避免 pointermove 每次触发 layout
    let rect = canvas.getBoundingClientRect();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rect = canvas.getBoundingClientRect();
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e) => {
      s.mouse.x = e.clientX - rect.left;
      s.mouse.y = e.clientY - rect.top;
      s.mouse.active = true;
    };
    const onLeave = () => { s.mouse.active = false; };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);

    const computeLayout = (w, h) => {
      const cx = w / 2, cy = h / 2;
      const ox = Math.min(w * 0.30, 210), oy = Math.min(h * 0.26, 185);
      return {
        Spirit: { x: cx - ox - 60, y: cy - oy + 90 },   // 左上偏左偏下：心绪
        Vocation: { x: cx + ox + 60, y: cy - oy + 90 }, // 右上偏右偏下：热望（与心绪对称）
        Body: { x: cx - ox, y: cy + oy },     // 左下：活力
        Mind: { x: cx + ox, y: cy + oy },     // 右下：思绪
        cx, cy,
      };
    };

    const loop = () => {
      raf = requestAnimationFrame(loop); // 开头调度，防止单帧异常中断动画
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w === 0 || h === 0) return;
      const { domains, focus, bonds } = propsRef.current;
      const mouse = s.mouse;
      s.t += 1;
      const t = s.t;
      const pos = computeLayout(w, h);
      ctx.clearRect(0, 0, w, h);

      // 深空底色
      const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.72);
      bg.addColorStop(0, 'rgba(13,17,40,1)');
      bg.addColorStop(0.6, 'rgba(7,9,22,1)');
      bg.addColorStop(1, 'rgba(3,4,10,1)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 长曝光星轨：天极放在右上，极慢旋转 + 鼠标轻微视差
      const poleX = w * 0.78 + (mouse.active ? (0.5 - mouse.x / w) * 18 : Math.sin(t * 0.002) * 4);
      const poleY = h * 0.26 + (mouse.active ? (0.5 - mouse.y / h) * 12 : Math.cos(t * 0.002) * 3);
      const diag = Math.hypot(w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      for (const a of s.starTrails) {
        const r = a.rn * diag;
        const rot = t * 0.00005 * a.speed;
        ctx.beginPath();
        ctx.arc(poleX, poleY, r, a.start + rot, a.start + rot + a.sweep);
        ctx.strokeStyle = `rgba(190,214,255,${a.o})`;
        ctx.lineWidth = a.w;
        ctx.setLineDash(a.dash.length ? a.dash : []);
        ctx.lineDashOffset = a.offset + t * 0.01 * a.speed;
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      const focusDomain = focus?.domain || null;

      // 光洞：中央极淡的纵深光筒，跟随当前星灵微微变色
      const hx = w * 0.5 + (mouse.active ? (0.5 - mouse.x / w) * 10 : 0);
      const hy = h * 0.42 + (mouse.active ? (0.5 - mouse.y / h) * 8 : 0);
      const holeR = Math.min(w, h) * (0.42 + Math.sin(t * 0.008) * 0.015);
      const holeRgb = DOMAINS[focusDomain]?.rgb || '120,170,255';
      const hole = ctx.createRadialGradient(hx, hy, holeR * 0.08, hx, hy, holeR);
      hole.addColorStop(0, 'rgba(255,255,255,0.16)');
      hole.addColorStop(0.2, `rgba(${holeRgb},0.14)`);
      hole.addColorStop(0.52, `rgba(${holeRgb},0.05)`);
      hole.addColorStop(0.78, 'rgba(255,255,255,0.012)');
      hole.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = hole;
      ctx.beginPath();
      ctx.arc(hx, hy, holeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 星尘：银河式旋转流动 + 鼠标扰动（用平方距离避免 sqrt）
      const pushR = 140;
      const pushR2 = pushR * pushR;
      const baseR = Math.max(w, h) * 0.6;
      const mx = mouse.active ? mouse.x : -1e9;
      const my = mouse.active ? mouse.y : -1e9;
      for (const d of s.dust) {
        d.angle += d.speed * (1.4 - d.radius * 0.8);
        d.tw += d.sp;
        const rr = d.radius * baseR;
        let dx = w / 2 + Math.cos(d.angle) * rr;
        let dy = h / 2 + Math.sin(d.angle) * rr * 0.72;
        if (mouse.active) {
          const ddx = dx - mx, ddy = dy - my;
          const dist2 = ddx * ddx + ddy * ddy;
          if (dist2 < pushR2 && dist2 > 1) {
            const dist = Math.sqrt(dist2);
            const force = (1 - dist / pushR) * 22;
            dx += (ddx / dist) * force;
            dy += (ddy / dist) * force;
          }
        }
        const a = 0.14 + Math.abs(Math.sin(d.tw)) * 0.55;
        ctx.beginPath();
        ctx.arc(dx, dy, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(205,220,255,${a})`;
        ctx.fill();
      }

      // 四色星云（随星域亮度，表示四大光谱能量）
      for (const k of DOMAIN_KEYS) {
        const p = pos[k];
        if (!p) continue;
        let lum = Math.max(0, Math.min(120, domains[k] || 0)) / 120;
        if (focusDomain) lum = k === focusDomain ? Math.min(1, lum + 0.18) : lum * 0.32;
        const R = 70 + lum * 80;
        const { rgb } = DOMAINS[k];
        const breathe = 0.82 + Math.sin(t * 0.018 + p.x * 0.5) * 0.18;
        const rot = t * 0.006 + p.x * 0.001;
        const nx = p.x + Math.cos(rot) * R * 0.14;
        const ny = p.y + Math.sin(rot) * R * 0.14;

        const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, R * breathe);
        g.addColorStop(0, `rgba(${rgb},${0.3 + lum * 0.4})`);
        g.addColorStop(0.45, `rgba(${rgb},${0.1 + lum * 0.15})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.beginPath();
        ctx.arc(nx, ny, R * breathe, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();

        const core = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 12);
        core.addColorStop(0, `rgba(255,255,255,${0.55 + lum * 0.4})`);
        core.addColorStop(1, `rgba(${rgb},0)`);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = core;
        ctx.fill();
      }

      // 烟雾星云：真实烟雾贴图染成星域色，screen 叠加到深空；
      // 熟练度 bond 越高，云越浓、铺得越开
      const nebTex = nebTexRef.current;
      if (nebTex) {
        for (const k of DOMAIN_KEYS) {
          const p = pos[k];
          const tex = nebTex[k];
          if (!p || !tex) continue;
          const bondK = Math.max(0, Math.min(100, bonds?.[k] || 0)) / 100;
          const dim = focusDomain && k !== focusDomain ? 0.35 : 1;
          const size = 70 + bondK * 130;
          const rot = DOMAIN_KEYS.indexOf(k) * 1.7 + t * 0.001; // 各片错开角度 + 极慢流动
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = (0.16 + bondK * 0.42) * dim;
          ctx.translate(p.x, p.y);
          ctx.rotate(rot);
          ctx.drawImage(tex, -size / 2, -size / 2, size, size);
          ctx.restore();
        }

        // 烟雾里的微星点缀：星云中嵌着几颗特别小的星，轻微闪烁
        for (const k of DOMAIN_KEYS) {
          const p = pos[k];
          if (!p) continue;
          const dim = focusDomain && k !== focusDomain ? 0.4 : 1;
          for (let i = 0; i < 6; i++) {
            const seed = hashStr(k + '#s' + i);
            const a = seed * Math.PI * 2;
            const r = 14 + seed * 56;
            const sx = p.x + Math.cos(a) * r;
            const sy = p.y + Math.sin(a) * r * 0.82;
            const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.02 + seed * 6.28));
            ctx.beginPath();
            ctx.arc(sx, sy, 0.5 + tw * 0.9, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${(0.28 + tw * 0.5) * dim})`;
            ctx.fill();
          }
        }
      }

      // 恒星
      for (const o of s.starObjs) {
        const p = pos[o.domain];
        if (!p) continue;
        o.ang += o.orbitSpeed;
        const age = (performance.now() - o.born) / 1000;
        const pop = Math.min(1, age * 1.5);
        const x = p.x + Math.cos(o.ang) * o.rad;
        const y = p.y + Math.sin(o.ang) * o.rad;
        const { rgb } = DOMAINS[o.domain];
        const dim = focusDomain && o.domain !== focusDomain ? 0.35 : 1;
        ctx.beginPath();
        ctx.arc(x, y, 3 * pop, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.9 * pop * dim})`;
        ctx.shadowColor = `rgba(${rgb},${0.9 * dim})`;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
        if (age < 7 && dim === 1) {
          ctx.fillStyle = `rgba(230,235,255,${Math.max(0, 0.85 - age / 8)})`;
          ctx.font = '11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(o.name, x, y - 8);
        }
      }

      // 流星
      if (Math.random() < 0.006) {
        s.meteors.push({
          x: Math.random() * w * 1.1,
          y: Math.random() * h * 0.4,
          vx: -(3 + Math.random() * 3),
          vy: 1.5 + Math.random() * 1.5,
          life: 0,
          max: 40 + Math.random() * 30,
        });
      }
      s.meteors = s.meteors.filter((m) => m.life < m.max);
      for (const m of s.meteors) {
        m.x += m.vx;
        m.y += m.vy;
        m.life++;
        const a = 1 - m.life / m.max;
        const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 7, m.y - m.vy * 7);
        grad.addColorStop(0, `rgba(255,255,255,${a})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 7, m.y - m.vy * 7);
        ctx.stroke();
      }

      // 鼠标粒子尾迹（坐标校验 + 数量上限）
      if (mouse.active && Number.isFinite(mouse.x) && Number.isFinite(mouse.y)) {
        const moving = Math.abs(mouse.x - mouse.lastX) > 1 || Math.abs(mouse.y - mouse.lastY) > 1;
        if (moving && s.trail.length < 100) {
          const speed = Math.hypot(mouse.x - mouse.lastX, mouse.y - mouse.lastY);
          const n = Math.min(2, Math.max(1, Math.round(speed / 9)));
          for (let i = 0; i < n; i++) {
            s.trail.push({
              x: mouse.x + (Math.random() - 0.5) * 6,
              y: mouse.y + (Math.random() - 0.5) * 6,
              vx: (Math.random() - 0.5) * 1.5,
              vy: (Math.random() - 0.5) * 1.5 - 0.45,
              life: 0,
              max: 18 + Math.random() * 20,
              r: 0.8 + Math.random() * 1.8,
            });
          }
        }
        mouse.lastX = mouse.x;
        mouse.lastY = mouse.y;

        const glow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 70);
        glow.addColorStop(0, 'rgba(150,190,255,0.18)');
        glow.addColorStop(1, 'rgba(150,190,255,0)');
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 70, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();
      }

      // 尾迹粒子绘制
      s.trail = s.trail.filter((p) => p.life < p.max);
      for (const p of s.trail) {
        p.x += p.vx;
        p.y += p.vy;
        p.life++;
        const a = Math.max(0, 1 - p.life / p.max);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0, p.r * a), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(205,228,255,${a * 0.95})`;
        ctx.fill();
      }

      // 对话涟漪
      s.ripples = s.ripples.filter((r) => performance.now() - r.born < 1500);
      for (const r of s.ripples) {
        const p = pos[r.domain] || { x: pos.cx, y: pos.cy };
        const age = (performance.now() - r.born) / 1500;
        const R = 24 + age * 130;
        ctx.beginPath();
        ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(r.tone || DOMAINS[r.domain]?.hex || '#6fb4ff', (1 - age) * 0.6);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />;
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h / 4294967295;
}

function hexToRgba(hex, a) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
