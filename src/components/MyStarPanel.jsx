import React, { useState, useRef, useEffect } from 'react';
import { galaxySummary } from '../logic/galaxyStore.js';
import { stageOf, starNarration, starColorById } from '../logic/star.js';
import { DOMAINS, DOMAIN_KEYS } from '../logic/galaxy.js';
import { insightOverview } from '../logic/insights.js';
import { monthlySummary } from '../logic/moodStats.js';
import { careStreak } from '../logic/bodyCare.js';
import { wishState } from '../logic/wish.js';
import StarDetail from './StarDetail.jsx';
import StarReport from './StarReport.jsx';

function fmt(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
// 稳定伪随机：FNV-1a 哈希，同一字符串永远返回均匀分布的 0~1 值
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// 四个场景：四光谱各化一片景致（森林 / 湖泊 / 溶洞 / 山峰）
const ZONES = [
  { key: 'Mind', name: '雪漠', hint: '越清明，雪原越净' },
  { key: 'Body', name: '溪流', hint: '越有活力，溪水越清' },
  { key: 'Spirit', name: '萤火林', hint: '被安抚的心绪，萤火会亮起来' },
  { key: 'Vocation', name: '山峰', hint: '越想出发，峰顶越亮' },
];

// ★ 熟练度档位 → 生长参数（0~1）：熟练度越高，元素从中心向外扩散越广、动效越活。
//    Lv.1（初始）→ Lv.4（完全体）。等级由各光谱能量派生（见 energyToProficiency）。
const GROWTH_BY_LEVEL = [0.3, 0.5, 0.75, 1.0];
const LEVEL_MAX = 4;

// 能量（0~120）→ 熟练度档位（L1~L4）：熟练度越高，地貌越完整、动效越活。
// 真实熟练度接入前，先用各光谱能量粗略映射到 4 档。
function energyToProficiency(energy) {
  const e = Math.max(0, Number(energy) || 0);
  if (e >= 90) return 4;
  if (e >= 60) return 3;
  if (e >= 30) return 2;
  return 1;
}

// =============================================================
// 四个地貌的小插画绘制（横向窄带内，y0 为带上缘，bh 为带高）
// 元素一律从「段中心 cx」开始，向两侧扩散的幅度/数量由 growth 控制（预留生长）。
// =============================================================

function drawSnowDesert(ctx, x0, w, y0, bh, e, t, rgb, g, lv) {
  const bottom = y0 + bh;
  const cx = x0 + w / 2;
  // 呼吸（雪丘轻微起伏，熟练度越高越明显）
  const breathe = Math.sin(t * 0.7) * bh * (0.004 + lv * 0.003);
  // 天光（熟练度越高越清朗：L1 昏暗荒芜 → L4 清朗明亮）
  const light = (lv - 1) / 3;

  // 冷色天空渐变（深蓝 → 浅蓝 → 雪地白）
  const bg = ctx.createLinearGradient(0, y0, 0, bottom);
  bg.addColorStop(0, 'rgba(15,21,42,1)');
  bg.addColorStop(0.5, 'rgba(30,42,72,1)');
  bg.addColorStop(0.75, `rgba(${Math.round(70 + 90 * light)},${Math.round(90 + 90 * light)},${Math.round(130 + 80 * light)},1)`);
  bg.addColorStop(1, `rgba(${Math.round(120 + 80 * light)},${Math.round(140 + 75 * light)},${Math.round(180 + 60 * light)},1)`);
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y0, w, bh);

  // 主雪丘（中心，圆润沙丘状，左亮右暗；越熟练越饱满）
  const duneW = w * (0.2 + g * 0.16);
  const duneH = bh * (0.24 + g * 0.2);
  const peakX = cx;
  const peakY = bottom - duneH + breathe;

  const dune = ctx.createLinearGradient(cx - duneW, 0, cx + duneW, 0);
  dune.addColorStop(0, 'rgba(222,236,252,0.95)');
  dune.addColorStop(0.55, 'rgba(190,212,242,0.92)');
  dune.addColorStop(1, 'rgba(132,160,198,0.88)');
  ctx.fillStyle = dune;
  ctx.beginPath();
  ctx.moveTo(cx - duneW, bottom);
  ctx.quadraticCurveTo(cx - duneW * 0.5, peakY - duneH * 0.25, peakX, peakY);
  ctx.quadraticCurveTo(cx + duneW * 0.5, peakY - duneH * 0.25, cx + duneW, bottom);
  ctx.closePath();
  ctx.fill();

  // 雪丘顶部高光
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(peakX - duneW * 0.08, peakY + duneH * 0.22, duneW * 0.26, duneH * 0.16, -0.28, 0, Math.PI * 2);
  ctx.fill();

  // ★ 冰晶（熟练度生长：L1 荒芜无冰晶 → L2 冒出几根 → L3 成簇 → L4 冰晶林）
  const icicles = lv >= 2 ? (lv - 1) * 2 : 0;
  for (let i = 0; i < icicles; i++) {
    const s = hashStr('ice' + i);
    const dir = i % 2 === 0 ? -1 : 1;
    const ix = cx + dir * (0.12 + s * 0.38) * w;
    const ih = bh * (0.1 + s * 0.12 + (lv - 1) * 0.06);
    const iw = ih * (0.2 + s * 0.14);
    const ibase = bottom - bh * (0.02 + s * 0.08);
    const ig = ctx.createLinearGradient(ix - iw, 0, ix + iw, 0);
    ig.addColorStop(0, 'rgba(168,210,255,0.85)');
    ig.addColorStop(0.5, 'rgba(232,246,255,0.95)');
    ig.addColorStop(1, 'rgba(150,196,244,0.82)');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(ix, ibase - ih);
    ctx.lineTo(ix + iw, ibase);
    ctx.lineTo(ix - iw, ibase);
    ctx.closePath();
    ctx.fill();
    // 冰晶高光棱线
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(ix, ibase - ih);
    ctx.lineTo(ix + iw * 0.18, ibase);
    ctx.lineTo(ix, ibase);
    ctx.closePath();
    ctx.fill();
  }

  // 侧雪丘（growth 控制，向两侧延伸）
  const sideDunes = Math.round(g * 3);
  for (let i = 0; i < sideDunes; i++) {
    const s = hashStr('sd' + i);
    const dir = i % 2 === 0 ? -1 : 1;
    const dx = cx + dir * (duneW * (0.85 + s * 0.5) + s * 0.2 * g * w);
    const sw = duneW * (0.36 + s * 0.22);
    const sh = duneH * (0.36 + s * 0.3);
    const sd = ctx.createLinearGradient(dx - sw, 0, dx + sw, 0);
    sd.addColorStop(0, 'rgba(206,226,248,0.82)');
    sd.addColorStop(1, 'rgba(128,156,194,0.78)');
    ctx.fillStyle = sd;
    ctx.beginPath();
    ctx.moveTo(dx - sw, bottom);
    ctx.quadraticCurveTo(dx - sw * 0.3, bottom - sh * 1.5, dx, bottom - sh);
    ctx.quadraticCurveTo(dx + sw * 0.6, bottom - sh * 0.6, dx + sw, bottom);
    ctx.closePath();
    ctx.fill();
  }

  // 雪面反光点（growth 控制，克制）
  const glints = Math.round(2 + g * 7);
  for (let i = 0; i < glints; i++) {
    const s = hashStr('sg' + i);
    const dir = i % 2 === 0 ? -1 : 1;
    const gx = cx + dir * (0.05 + s * 0.36) * g * w;
    const gy = bottom - bh * (0.05 + hashStr('sgy' + i) * 0.3);
    const tw = 0.5 + 0.5 * Math.abs(Math.sin(t * 1.3 + i * 2.0));
    ctx.beginPath();
    ctx.arc(gx, gy, 0.5 + s * 1.0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${(0.15 + tw * 0.32) * (0.4 + e * 0.6)})`;
    ctx.fill();
  }

  // 主题蓝微光（峰顶，克制）
  const glow = ctx.createRadialGradient(peakX, peakY, 0, peakX, peakY, w * 0.11);
  glow.addColorStop(0, `rgba(${rgb},${0.1 + e * 0.2})`);
  glow.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(peakX, peakY, w * 0.11, 0, Math.PI * 2);
  ctx.fill();

  // ★ 落雪：乱序六边形雪花，横向随机、起始高低不平，各自独立飘落
  const snowCount = Math.round(26 + lv * 5);
  for (let i = 0; i < snowCount; i++) {
    const k = i * 7919 + 13; // 大质数扰动，让相邻序号的随机值彻底分散
    const s = hashStr('snow' + k);
    // 完全随机横向位置，不再按序号排队
    const sx = x0 + hashStr('sx' + k) * w;
    const speed = 0.04 + s * 0.06;
    // 随机起始相位 → 高低错落，不会齐刷刷一排
    const fall = (t * speed + hashStr('snowp' + k)) % 1;
    const sy = y0 + fall * bh;
    const sway = Math.sin(t * (0.5 + s) + i * 1.3) * w * 0.012;
    const r = (1.1 + hashStr('sr' + k) * 1.5) * (0.8 + (lv / 4) * 0.3);
    const a = Math.min(0.95, 0.35 + Math.sin(fall * Math.PI) * (0.4 + s * 0.4));
    if (a <= 0.02) continue;
    const rot = t * (0.25 + s * 0.4) + i; // 缓慢自转
    ctx.save();
    ctx.translate(sx + sway, sy);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 3) * k - Math.PI / 2;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(255,255,255,${a * 0.82})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(230,244,255,${a})`;
    ctx.lineWidth = 0.5;
    ctx.stroke();
    // 中心小亮点
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fill();
    ctx.restore();
  }
}

function drawStream(ctx, x0, w, y0, bh, e, t, rgb, g, lv) {
  const bottom = y0 + bh;
  const cx = x0 + w / 2;

  // 青绿柔和渐变背景（上深下浅）
  const bg = ctx.createLinearGradient(0, y0, 0, bottom);
  bg.addColorStop(0, 'rgba(10,18,28,1)');
  bg.addColorStop(0.5, 'rgba(14,34,32,1)');
  bg.addColorStop(0.75, 'rgba(30,68,58,1)');
  bg.addColorStop(1, 'rgba(52,104,88,1)');
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y0, w, bh);

  // 溪流：整片水面是一条会起伏、会流动的带子；越熟练越宽、越清亮
  const baseY = y0 + bh * 0.54;
  const halfH = bh * (0.09 + g * 0.09);
  // 上下边界用随时间平移的正弦波，水面像真的在淌
  const waveTop = (px) => baseY - halfH + Math.sin(px / w * 7 - t * 1.1) * halfH * 0.32 + Math.sin(px / w * 3 - t * 0.6) * halfH * 0.18;
  const waveBot = (px) => baseY + halfH + Math.sin(px / w * 6 - t * 1.0 + 1.2) * halfH * 0.28;
  const water = ctx.createLinearGradient(0, baseY - halfH, 0, baseY + halfH);
  water.addColorStop(0, `rgba(${Math.round(120 + 50 * g)},${Math.round(200 + 45 * g)},${Math.round(190 + 40 * g)},0.92)`);
  water.addColorStop(0.45, `rgba(${Math.round(70 + 40 * g)},${Math.round(160 + 45 * g)},${Math.round(150 + 40 * g)},0.9)`);
  water.addColorStop(1, `rgba(${Math.round(28 + 25 * g)},${Math.round(90 + 40 * g)},${Math.round(85 + 35 * g)},0.88)`);
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.moveTo(x0, waveTop(x0));
  for (let px = x0; px <= x0 + w; px += 6) ctx.lineTo(px, waveTop(px));
  for (let px = x0 + w; px >= x0; px -= 6) ctx.lineTo(px, waveBot(px));
  ctx.closePath();
  ctx.fill();

  // ★ 大尺度流动明暗：几道横向的柔光晕在水面里缓缓移动，制造水波起伏的体积感
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, waveTop(x0));
  for (let px = x0; px <= x0 + w; px += 6) ctx.lineTo(px, waveTop(px));
  for (let px = x0 + w; px >= x0; px -= 6) ctx.lineTo(px, waveBot(px));
  ctx.closePath();
  ctx.clip();
  const swells = 5;
  for (let i = 0; i < swells; i++) {
    const s = hashStr('swell' + i);
    const phase = (t * (0.05 + s * 0.04) + s) % 1;
    const sx = x0 + phase * w * 1.3 - w * 0.15;
    const sy = baseY + (s - 0.5) * halfH;
    const sr = w * (0.14 + s * 0.12);
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    const bright = 0.06 + 0.09 * Math.sin(t * 0.8 + i);
    sg.addColorStop(0, `rgba(210,250,240,${Math.max(0, bright)})`);
    sg.addColorStop(1, 'rgba(210,250,240,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ★ 水面流动高光：沿水面平移的柔和亮纹（渐变淡入淡出，像波光粼粼）
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, waveTop(x0));
  for (let px = x0; px <= x0 + w; px += 6) ctx.lineTo(px, waveTop(px));
  for (let px = x0 + w; px >= x0; px -= 6) ctx.lineTo(px, waveBot(px));
  ctx.closePath();
  ctx.clip();
  const gleams = Math.round(12 + g * 8);
  for (let i = 0; i < gleams; i++) {
    const s = hashStr('gleam' + i);
    const speed = 0.09 + s * 0.08;
    const phase = (t * speed + s) % 1;
    const gx = x0 + phase * (w + w * 0.3) - w * 0.15;
    const gy = waveTop(gx) + halfH * (0.3 + s * 1.1);
    const gw = w * (0.035 + s * 0.055); // 更短，避免长条
    const gh = bh * (0.01 + s * 0.012);
    const fade = Math.sin(phase * Math.PI); // 两端自然淡出
    const gg = ctx.createLinearGradient(gx - gw, 0, gx + gw, 0);
    gg.addColorStop(0, 'rgba(210,245,238,0)');
    gg.addColorStop(0.5, `rgba(205,240,235,${(0.12 + 0.16 * fade) * (0.6 + e * 0.4)})`);
    gg.addColorStop(1, 'rgba(210,245,238,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(gx, gy, gw, gh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 水波纹路：一组横向延展、随水流起伏的细波纹（连续曲线，不是短线）
  const rippleRows = Math.round(6 + g * 5);
  for (let r = 0; r < rippleRows; r++) {
    const rs = hashStr('riprow' + r);
    const ry = waveTop(x0) + halfH * (0.25 + rs * 1.5);
    const phase = t * (0.8 + rs * 0.5) + r * 1.3;
    ctx.strokeStyle = `rgba(200,245,235,${(0.1 + 0.14 * (0.5 + 0.5 * Math.sin(phase))) * (0.7 + e * 0.3)})`;
    ctx.lineWidth = 0.8 + rs * 0.6;
    ctx.beginPath();
    for (let px = x0; px <= x0 + w; px += 8) {
      const yy = ry + Math.sin(px / w * 12 - t * 1.6 + r) * halfH * 0.12;
      if (px === x0) ctx.moveTo(px, yy);
      else ctx.lineTo(px, yy);
    }
    ctx.stroke();
  }

  // 顺流漂移的细小泡沫点（柔光，不是横线）
  const foam = Math.round(10 + g * 10);
  for (let i = 0; i < foam; i++) {
    const s = hashStr('foam' + i);
    const phase = (t * (0.12 + s * 0.1) + s) % 1;
    const fx = x0 + phase * w;
    const fy = waveTop(fx) + halfH * (0.2 + hashStr('foamy' + i) * 1.4);
    const r = (0.6 + s * 1.0) * Math.sin(phase * Math.PI);
    if (r <= 0) continue;
    const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, r * 2.5);
    fg.addColorStop(0, `rgba(240,255,250,${0.5 * (0.5 + e * 0.5)})`);
    fg.addColorStop(1, 'rgba(240,255,250,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ★ 水草（熟练度生长：L2 起岸边冒出柔软水草，随水流轻摆）
  const reeds = lv >= 2 ? Math.round((lv - 1) * 2) : 0;
  for (let i = 0; i < reeds; i++) {
    const s = hashStr('reed' + i);
    const rx = x0 + (0.12 + s * 0.76) * w;
    const ry = waveBot(rx) + bh * 0.02;
    const rh = bh * (0.08 + s * 0.1 + (lv - 1) * 0.03);
    const sway = Math.sin(t * 1.1 + i * 1.4) * rh * 0.25;
    ctx.strokeStyle = 'rgba(120,205,165,0.5)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + sway * 0.5, ry - rh * 0.6, rx + sway, ry - rh);
    ctx.stroke();
  }

  // 少量萤火（克制；熟练度越高，萤火越多）
  const flies = Math.round(2 + g * 6 + (lv - 1) * 2);
  for (let i = 0; i < flies; i++) {
    const s = hashStr('firefly' + i);
    const dir = i % 2 === 0 ? -1 : 1;
    const fx = cx + dir * (0.06 + s * 0.32) * g * w;
    const fy = y0 + bh * (0.12 + hashStr('ffy' + i) * 0.42);
    const float = Math.sin(t * 1.4 + i * 1.9) * 5;
    ctx.beginPath();
    ctx.arc(fx, fy + float, 0.5 + s * 1.1, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgb},${0.18 + Math.abs(Math.sin(t * 1.6 + i)) * 0.3})`;
    ctx.fill();
  }
}

function drawCave(ctx, x0, w, y0, bh, e, t, rgb, g, lv) {
  const bottom = y0 + bh;
  const cx = x0 + w / 2;
  const light = (lv - 1) / 3;

  // —— 夜空：深靛蓝 → 静谧蓝紫，细腻渐变 ——
  const bg = ctx.createLinearGradient(0, y0, 0, bottom);
  bg.addColorStop(0, 'rgba(8,12,30,1)');
  bg.addColorStop(0.45, `rgba(${Math.round(24 + 14 * light)},${Math.round(32 + 12 * light)},${Math.round(64 + 18 * light)},1)`);
  bg.addColorStop(1, `rgba(${Math.round(38 + 18 * light)},${Math.round(52 + 16 * light)},${Math.round(78 + 18 * light)},1)`);
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y0, w, bh);

  // —— 细小星星（克制的微光）——
  for (let i = 0; i < 36; i++) {
    const k = i * 7919 + 7;
    const sx = x0 + hashStr('star' + k) * w;
    const sy = y0 + hashStr('starY' + k) * bh * 0.55;
    const sr = 0.4 + hashStr('starR' + k) * 0.7;
    const tw = 0.35 + 0.45 * Math.abs(Math.sin(t * (0.6 + hashStr('starT' + k)) + i));
    ctx.fillStyle = `rgba(220,232,255,${tw})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // —— 月亮：小巧、柔和月晕 ——
  const moonX = cx + w * 0.22;
  const moonY = y0 + bh * 0.2;
  const moonR = bh * 0.048;
  const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR, moonX, moonY, moonR * 5);
  moonHalo.addColorStop(0, 'rgba(232,238,255,0.22)');
  moonHalo.addColorStop(1, 'rgba(200,215,255,0)');
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(252,252,255,0.96)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();

  // —— 远山：柔和起伏剪影 ——
  ctx.fillStyle = `rgba(30,38,68,${0.55 + 0.1 * (1 - light)})`;
  ctx.beginPath();
  ctx.moveTo(x0, bottom - bh * 0.18);
  ctx.quadraticCurveTo(x0 + w * 0.16, bottom - bh * 0.34, x0 + w * 0.32, bottom - bh * 0.2);
  ctx.quadraticCurveTo(x0 + w * 0.5, bottom - bh * 0.4, x0 + w * 0.68, bottom - bh * 0.22);
  ctx.quadraticCurveTo(x0 + w * 0.84, bottom - bh * 0.35, x0 + w, bottom - bh * 0.2);
  ctx.lineTo(x0 + w, bottom);
  ctx.lineTo(x0, bottom);
  ctx.closePath();
  ctx.fill();

  // —— 中景树林：细致松树（层叠三角）+ 圆冠树，错落有致 ——
  const treeLine = bottom - bh * 0.06;
  const treeCount = 5 + Math.round(lv);
  for (let i = 0; i < treeCount; i++) {
    const k = i * 7919 + 101;
    const tx = x0 + ((i + 0.5) / treeCount) * w + (hashStr('tx' + k) - 0.5) * w / treeCount * 0.5;
    const th = bh * (0.3 + hashStr('th' + k) * 0.24);
    const tw = th * (0.16 + hashStr('tw' + k) * 0.06);
    const isPine = i % 3 !== 1;
    ctx.fillStyle = `rgba(16,22,44,${0.88 + 0.08 * (1 - light)})`;
    if (isPine) {
      // 松树：树干
      ctx.fillRect(tx - tw * 0.06, treeLine - th * 0.28, tw * 0.12, th * 0.28);
      // 层叠三角树冠
      for (let layer = 0; layer < 3; layer++) {
        const ly = treeLine - th * (0.28 + layer * 0.22);
        const lw = tw * (1 - layer * 0.22);
        const lh = th * 0.42;
        ctx.beginPath();
        ctx.moveTo(tx, ly - lh);
        ctx.lineTo(tx + lw, ly);
        ctx.lineTo(tx - lw, ly);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // 圆冠树：细树干 + 柔和圆冠
      ctx.fillRect(tx - tw * 0.05, treeLine - th * 0.4, tw * 0.1, th * 0.4);
      ctx.beginPath();
      ctx.ellipse(tx, treeLine - th * 0.6, tw * 0.8, th * 0.26, 0, 0, Math.PI * 2);
      ctx.ellipse(tx - tw * 0.5, treeLine - th * 0.52, tw * 0.55, th * 0.18, 0, 0, Math.PI * 2);
      ctx.ellipse(tx + tw * 0.5, treeLine - th * 0.52, tw * 0.55, th * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // —— 近景草地：柔和草坡 + 细草叶 ——
  const ground = ctx.createLinearGradient(0, bottom - bh * 0.1, 0, bottom);
  ground.addColorStop(0, 'rgba(26,42,48,0)');
  ground.addColorStop(1, `rgba(20,36,42,${0.9 + 0.08 * light})`);
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(x0, bottom);
  ctx.quadraticCurveTo(cx, bottom - bh * 0.12, x0 + w, bottom);
  ctx.closePath();
  ctx.fill();
  // 细草叶剪影
  ctx.strokeStyle = `rgba(28,48,50,${0.7 + 0.2 * light})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const k = i * 7919 + 211;
    const gx = x0 + hashStr('gx' + k) * w;
    const gh = bh * (0.015 + hashStr('gh' + k) * 0.035);
    const gy = bottom - bh * 0.01;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + (hashStr('gd' + k) - 0.5) * 6, gy - gh * 0.6, gx + (hashStr('gd' + k) - 0.5) * 10, gy - gh);
    ctx.stroke();
  }

  // —— 萤火虫：细小的点点柔光，缓缓漂浮明灭 ——
  const fires = Math.round(24 + lv * 10);
  for (let i = 0; i < fires; i++) {
    const k = i * 7919 + 31;
    const s = hashStr('fire' + k);
    const baseX = x0 + hashStr('fx' + k) * w;
    const baseY = y0 + bh * (0.22 + hashStr('fy' + k) * 0.6);
    const fx = baseX + Math.sin(t * (0.3 + s * 0.4) + i) * w * 0.016;
    const fy = baseY + Math.cos(t * (0.4 + s * 0.3) + i * 1.3) * bh * 0.03;
    const r = bh * (0.005 + s * 0.006); // 颗粒缩小
    const twinkle = 0.5 + 0.5 * Math.sin(t * (1.2 + s * 1.5) + i * 2.1);
    const a = (0.5 + 0.5 * twinkle) * (0.7 + 0.3 * light);
    const warm = i % 3 !== 0;
    const core = warm ? '255,242,190' : '205,245,255';
    const glow = warm ? '255,210,100' : '140,218,255';
    // 收敛的小光晕
    const halo = ctx.createRadialGradient(fx, fy, 0, fx, fy, r * 4);
    halo.addColorStop(0, `rgba(${core},${a})`);
    halo.addColorStop(0.35, `rgba(${glow},${a * 0.5})`);
    halo.addColorStop(1, `rgba(${glow},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 4, 0, Math.PI * 2);
    ctx.fill();
    // 亮核
    ctx.fillStyle = `rgba(${core},${a})`;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPeak(ctx, x0, w, y0, bh, e, t, rgb, g, lv) {
  const bottom = y0 + bh;
  const cx = x0 + w / 2;

  // 暖色柔和渐变背景（深蓝夜空 → 暖棕大地）
  const bg = ctx.createLinearGradient(0, y0, 0, bottom);
  bg.addColorStop(0, 'rgba(14,12,32,1)');
  bg.addColorStop(0.45, 'rgba(30,22,48,1)');
  bg.addColorStop(0.72, 'rgba(74,52,60,1)');
  bg.addColorStop(1, 'rgba(118,88,74,1)');
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y0, w, bh);

  // ★ 侧峰（熟练度生长：L3 起两侧长出侧峰，L4 连绵成山脉，画在主峰之后作远景）
  if (lv >= 3) {
    const sidePeaks = (lv - 2) * 2;
    for (let i = 0; i < sidePeaks; i++) {
      const s = hashStr('pk' + i);
      const dir = i % 2 === 0 ? -1 : 1;
      const px = cx + dir * (w * (0.16 + s * 0.16) + s * 0.08 * w);
      const pw = w * (0.06 + s * 0.06);
      const ph = bh * (0.18 + s * 0.3);
      const pg = ctx.createLinearGradient(px - pw, 0, px + pw, 0);
      pg.addColorStop(0, 'rgba(210,160,115,0.8)');
      pg.addColorStop(1, 'rgba(125,92,72,0.72)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(px - pw, bottom);
      ctx.lineTo(px, bottom - ph);
      ctx.lineTo(px + pw, bottom);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 主峰：干净的三角形（恢复原样）
  const mW = w * (0.14 + g * 0.14);
  const mH = bh * (0.2 + g * 0.38);
  const peakX = cx;
  const peakY = bottom - mH;
  const m = ctx.createLinearGradient(cx - mW, 0, cx + mW, 0);
  m.addColorStop(0, 'rgba(255,222,176,0.92)');
  m.addColorStop(0.5, 'rgba(228,172,120,0.88)');
  m.addColorStop(1, 'rgba(146,104,86,0.82)');
  ctx.fillStyle = m;
  ctx.beginPath();
  ctx.moveTo(cx - mW, bottom);
  ctx.lineTo(peakX, peakY);
  ctx.lineTo(cx + mW, bottom);
  ctx.closePath();
  ctx.fill();

  // ★ 雪顶（熟练度生长：L2 起峰顶积雪，越熟练雪越多）
  if (lv >= 2) {
    const snowW = mW * (0.1 + (lv - 1) * 0.05);
    const snowH = mH * (0.1 + (lv - 1) * 0.05);
    ctx.fillStyle = `rgba(255,250,240,${0.55 + (lv - 1) * 0.1})`;
    ctx.beginPath();
    ctx.moveTo(peakX, peakY);
    ctx.lineTo(peakX - snowW, peakY + snowH);
    ctx.lineTo(peakX + snowW, peakY + snowH);
    ctx.closePath();
    ctx.fill();
  }

  // 峰顶金光（越熟练越亮：L1 微光 → L4 强光）
  const glow = ctx.createRadialGradient(peakX, peakY, 0, peakX, peakY, w * 0.12);
  glow.addColorStop(0, `rgba(${rgb},${0.08 + e * 0.22 + (lv - 1) * 0.07})`);
  glow.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(peakX, peakY, w * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // 少量上升火星（克制；熟练度越高，火星越多）
  const sparks = Math.round(2 + g * 5 + (lv - 1) * 2);
  for (let i = 0; i < sparks; i++) {
    const s = hashStr('sp' + i);
    const dir = i % 2 === 0 ? -1 : 1;
    const sx = cx + dir * (0.04 + s * 0.18) * g * w;
    const cycle = (t * 0.2 + s) % 1;
    const sy = bottom - bh * (0.1 + 0.55 * (1 - cycle));
    ctx.beginPath();
    ctx.arc(sx + Math.sin(t * 2 + i * 1.3) * 4, sy, 0.7 + s * 1.2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgb},${(1 - cycle) * (0.3 + e * 0.4)})`;
    ctx.fill();
  }

  // ★ 候鸟：按等级精确数量（Lv1=2, Lv2=4, Lv3=6, Lv4=7），各自分散飞过天空
  const birdCount = [2, 4, 6, 7][lv - 1] ?? 2;
  for (let i = 0; i < birdCount; i++) {
    const k = i * 7919 + 53;
    const s = hashStr('bird' + k);
    // 每只鸟独立循环，横向分散在整个画面，纵向分散在天空不同高度
    const cycle = (t * (0.045 + s * 0.025) + hashStr('birdp' + k)) % 1;
    const bx = x0 - w * 0.06 + cycle * w * 1.12;
    const by = y0 + bh * (0.12 + hashStr('birdy' + k) * 0.28) + Math.sin(t * 0.6 + i) * bh * 0.012;
    const size = (6 + s * 3) * (0.9 + e * 0.2); // 缩小
    const flap = Math.sin(t * 5.5 + i * 0.9) * 0.5;
    const alpha = Math.min(1, Math.min(cycle, 1 - cycle) * 14);
    // 金光/白亮的人字飞鸟，带柔和辉影
    ctx.save();
    ctx.shadowColor = `rgba(255,205,120,${alpha})`;
    ctx.shadowBlur = 5;
    ctx.strokeStyle = `rgba(255,238,195,${alpha})`;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - size, by - flap * size * 0.6);
    ctx.quadraticCurveTo(bx - size * 0.5, by + size * 0.2, bx, by);
    ctx.quadraticCurveTo(bx + size * 0.5, by + size * 0.2, bx + size, by - flap * size * 0.6);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255,252,240,${alpha * 0.9})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
}

const ZONE_DRAW = [drawSnowDesert, drawStream, drawCave, drawPeak];

// =============================================================
// 我的星球：星球表面横向窄带（四地貌连成一串），横滑 + 吸附
// =============================================================
export default function MyStarPanel({ star, onClose }) {
  const starColor = starColorById(star?.colorId);
  const [summary, setSummary] = useState(() => galaxySummary());
  const [detailId, setDetailId] = useState(null);
  const [showStars, setShowStars] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [insight, setInsight] = useState(() => insightOverview());
  const [mood, setMood] = useState(() => monthlySummary());
  const [streak, setStreak] = useState(() => careStreak());
  const [wish, setWish] = useState(() => wishState());
  const [zoneIdx, setZoneIdx] = useState(0);
  const [lvPreview, setLvPreview] = useState(null); // null=自动；1~4=手动预览熟练度
  const canvasRef = useRef(null);
  const offsetRef = useRef(0);
  const tweenRef = useRef(null);
  const dragRef = useRef(null);
  const dataRef = useRef({ summary });

  dataRef.current = { summary, lvPreview };

  const stage = stageOf(summary.domains);
  const narration = starNarration(summary.domains, star.name);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let raf = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w === 0 || h === 0) return;
      const t = performance.now() / 1000;
      const { summary, lvPreview } = dataRef.current;

      const tw = tweenRef.current;
      if (tw) {
        const k = Math.min(1, (performance.now() - tw.startAt) / 420);
        const ease = 1 - Math.pow(1 - k, 3);
        offsetRef.current = tw.from + (tw.to - tw.from) * ease;
        if (k >= 1) tweenRef.current = null;
      }
      const offset = offsetRef.current;

      ctx.clearRect(0, 0, w, h);

      // 深空背景（窄带上下）
      const bg = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.8);
      bg.addColorStop(0, 'rgba(14,18,42,1)');
      bg.addColorStop(0.55, 'rgba(8,10,26,1)');
      bg.addColorStop(1, 'rgba(3,4,10,1)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 稀疏星点
      for (let i = 0; i < 80; i++) {
        const s = hashStr('bg' + i);
        const x = s * w;
        const y = hashStr('bgy' + i) * h;
        const twk = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + s) + s * 6.28));
        ctx.beginPath();
        ctx.arc(x, y, 0.4 + s * 1.0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(210,225,255,${0.08 + twk * 0.26})`;
        ctx.fill();
      }

      // 横向窄带几何
      const bandTop = h * 0.18;
      const bandH = Math.min(h * 0.4, 320);

      // 四地貌横向连成一串
      for (let i = 0; i < 4; i++) {
        const x0 = i * w + offset;
        const x1 = x0 + w;
        if (x1 < -20 || x0 > w + 20) continue;
        const k = DOMAIN_KEYS[i];
        const e = clamp((summary.domains[k] || 0) / 120, 0, 1);
        const rgb = DOMAINS[k].rgb;
        const lv = lvPreview || energyToProficiency(summary.domains[k]);
        const g = GROWTH_BY_LEVEL[lv - 1];

        ZONE_DRAW[i](ctx, x0, w, bandTop, bandH, e, t, rgb, g, lv);

        // 能量低则压暗（克制）；预览模式下按预览等级还原亮度，让 Lv1-4 差异真实可见
        const dim = lvPreview ? (1 - lv / 4) * 0.32 : (e < 1 ? (1 - e) * 0.5 : 0);
        if (dim > 0) {
          ctx.fillStyle = `rgba(3,4,12,${dim})`;
          ctx.fillRect(x0, bandTop, w, bandH);
        }
      }

      // 窄带上下羽化，让它嵌进深空
      const fadeTop = ctx.createLinearGradient(0, bandTop - 14, 0, bandTop + 8);
      fadeTop.addColorStop(0, 'rgba(3,4,10,1)');
      fadeTop.addColorStop(1, 'rgba(3,4,10,0)');
      ctx.fillStyle = fadeTop;
      ctx.fillRect(0, bandTop - 14, w, 22);
      const fadeBot = ctx.createLinearGradient(0, bandTop + bandH - 8, 0, bandTop + bandH + 14);
      fadeBot.addColorStop(0, 'rgba(3,4,10,0)');
      fadeBot.addColorStop(1, 'rgba(3,4,10,1)');
      ctx.fillStyle = fadeBot;
      ctx.fillRect(0, bandTop + bandH - 8, w, 22);

      // 因你而生的恒星（长在对应地貌上方的深空）
      for (const st of (summary.stars || []).slice(0, 90)) {
        const zi = DOMAIN_KEYS.indexOf(st.domain);
        if (zi < 0) continue;
        const sx = (zi + 0.5) * w + offset + (hashStr(st.id) - 0.5) * w * 0.7;
        if (sx < -20 || sx > w + 20) continue;
        const sy = bandTop * (0.2 + hashStr(st.id + '#y') * 0.7);
        const twinkle = 0.5 + 0.5 * Math.sin(t * 2 + hashStr(st.id) * 6.28);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.3 + twinkle * 1.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.5 + twinkle * 0.42})`;
        ctx.shadowColor = `rgba(${DOMAINS[st.domain].rgb},0.85)`;
        ctx.shadowBlur = 7;
        ctx.fill();
        ctx.shadowBlur = 0;
        if (Date.now() - st.at < 8000) {
          ctx.fillStyle = 'rgba(235,240,255,0.88)';
          ctx.font = '10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(st.name, sx, sy - 6);
        }
      }
    };

    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);

  const jumpTo = (i) => {
    const w = canvasRef.current?.clientWidth || 0;
    const to = -i * w;
    tweenRef.current = { from: offsetRef.current, to, startAt: performance.now() };
    setZoneIdx(i);
  };

  const onPointerDown = (e) => {
    tweenRef.current = null;
    dragRef.current = { x: e.clientX, start: offsetRef.current };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const w = canvasRef.current?.clientWidth || 0;
    const dx = e.clientX - dragRef.current.x;
    offsetRef.current = clamp(dragRef.current.start + dx, -(3 * w), 0);
  };
  const onPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    const w = canvasRef.current?.clientWidth || 0;
    const idx = clamp(Math.round(-offsetRef.current / w), 0, 3);
    tweenRef.current = { from: offsetRef.current, to: -idx * w, startAt: performance.now() };
    setZoneIdx(idx);
  };

  const zone = ZONES[zoneIdx];

  return (
    <div className="fixed inset-0 z-[66] bg-void">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      {/* 顶部 HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-[max(16px,env(safe-area-inset-top))]">
        <button onClick={onClose} className="btn-ghost pointer-events-auto rounded-full px-3.5 py-1.5 text-[13px]">← 返回星空</button>
        <div className="text-center">
          <div className="text-[16px] font-bold text-gray-100" style={{ textShadow: `0 0 16px rgba(${starColor?.rgb || '255,255,255'},0.5)` }}>{star.name}</div>
          <div className="text-[10px] text-gray-500">{stage.stage.name} · 第 {summary.days} 天</div>
        </div>
        <span className="w-[64px]" />
      </div>

      {/* 当前场景名（窄带下方） */}
      <div className="pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center" style={{ top: '57%' }}>
        <div className="text-[16px] font-semibold" style={{ color: DOMAINS[zone.key].hex, textShadow: `0 0 14px ${DOMAINS[zone.key].hex}aa` }}>
          {zone.name}
        </div>
        <div className="mt-0.5 text-[10px] text-gray-400">{zone.hint}</div>
      </div>

      {/* 底部：光谱指示器 + 恒星 */}
      <div className="absolute inset-x-0 bottom-0 z-10 px-4 pb-[max(18px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[460px]">
          <p className="mb-2 text-center text-[12px] leading-relaxed text-gray-300">{narration}</p>

          {/* 熟练度预览：实时查看 Lv1-4 的星球效果 */}
          <div className="glass mb-2 flex items-center rounded-2xl p-1.5">
            <span className="shrink-0 px-2 text-[11px] text-gray-400">预览</span>
            {[null, 1, 2, 3, 4].map((v) => {
              const active = lvPreview === v;
              const label = v === null ? '自动' : `Lv${v}`;
              return (
                <button
                  key={label}
                  onClick={() => setLvPreview(v)}
                  className={'flex-1 rounded-xl py-1.5 text-center text-[12px] font-semibold transition active:scale-95 ' + (active ? 'text-white' : 'text-gray-400')}
                  style={active ? { background: 'rgba(255,255,255,0.16)', boxShadow: '0 0 12px rgba(160,190,255,0.25)' } : undefined}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="glass mb-2 flex rounded-2xl p-1.5">
            {ZONES.map((z, i) => {
              const k = z.key;
              const lum = clamp((summary.domains[k] || 0) / 120, 0, 1);
              const active = i === zoneIdx;
              return (
                <button
                  key={k}
                  onClick={() => jumpTo(i)}
                  className="flex-1 rounded-xl px-1 py-2 text-center transition active:scale-95"
                  style={{
                    background: active ? `${DOMAINS[k].hex}1f` : 'transparent',
                    border: active ? `1px solid ${DOMAINS[k].hex}55` : '1px solid transparent',
                  }}
                >
                  <div className="text-[12px] font-semibold" style={{ color: DOMAINS[k].hex }}>{z.name}</div>
                  <div className="mx-auto mt-1 h-1 w-10 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${lum * 100}%`, background: DOMAINS[k].hex }} />
                  </div>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowReport(true)}
            className="mb-2 w-full rounded-2xl px-4 py-3 text-left text-[13px] font-semibold transition active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg, rgba(111,165,230,0.22), rgba(165,140,225,0.18))', border: '1px solid rgba(160,190,255,0.4)', color: '#dce9ff', boxShadow: '0 0 18px rgba(111,165,230,0.18)' }}
          >
            <span className="mr-2">📖 我的星图总结</span>
            <span className="text-[11px] font-normal text-blue-200/70">这一年，你和星球的故事 →</span>
          </button>

          <button onClick={() => setShowStars((v) => !v)} className="glass mb-2 w-full rounded-2xl px-4 py-2.5 text-left text-[12px] text-gray-200">
            <span className="mr-2">✦ 因你而生的恒星</span>
            <span className="text-gray-500">{summary.stars.length} 颗 {showStars ? '▲' : '▼'}</span>
          </button>

          {showStars && (
            <div className="glass mt-2 max-h-[180px] overflow-y-auto rounded-2xl p-2">
              {summary.stars.length === 0 ? (
                <p className="px-2 py-3 text-center text-[12px] text-gray-500">当你说出一件做成的事，星球上会长出一颗以它命名的恒星。</p>
              ) : (
                summary.stars.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setDetailId(st.id)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-white/5"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: DOMAINS[st.domain]?.hex, boxShadow: `0 0 6px ${DOMAINS[st.domain]?.hex}` }} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-gray-100">{st.name}</span>
                    <span className="shrink-0 text-[10px] text-gray-500">{fmt(st.at)}</span>
                  </button>
                ))
              )}
            </div>
          )}

          <button onClick={() => setShowAchievements((v) => !v)} className="glass mt-2 w-full rounded-2xl px-4 py-2.5 text-left text-[12px] text-gray-200">
            <span className="mr-2">🌟 四星灵成果总览</span>
            <span className="text-gray-500">{showAchievements ? '▲' : '▼'}</span>
          </button>

          {showAchievements && (
            <div className="glass mt-2 max-h-[220px] overflow-y-auto rounded-lg p-2">
              {/* 洞察 · 栖 */}
              <div className="card-accent mb-2 rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)', ['--accent']: 'rgba(110,155,235,0.6)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-200">洞察 · 栖</span>
                  <span className="text-[10px] text-gray-500">{insight.patterns} 个模式</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-gray-500">
                  记录 {insight.days} 天 · {insight.entries} 条心情{insight.unread > 0 ? ` · ${insight.unread} 条新发现` : ''}
                </p>
              </div>

              {/* 心情 · 汐 */}
              <div className="card-accent mb-2 rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)', ['--accent']: 'rgba(165,140,225,0.6)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-200">心情 · 汐</span>
                  <span className="text-[10px] text-gray-500">{mood.month} {mood.total} 条</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-gray-500">
                  开心 {mood.pctPositive}% · 平静 {mood.pctCalm}% · 其他 {mood.pctNegative}%
                </p>
              </div>

              {/* 目标 · 焰 */}
              <div className="card-accent mb-2 rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)', ['--accent']: 'rgba(230,175,110,0.6)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-200">目标 · 焰</span>
                  <span className="text-[10px] text-gray-500">{wish.doingCount} 个进行中</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-gray-500">
                  已完成 {wish.doneCount} · 未开始 {wish.pendingCount}
                </p>
              </div>

              {/* 休息 · 眠 */}
              <div className="card-accent rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)', ['--accent']: 'rgba(90,200,170,0.6)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-200">休息 · 眠</span>
                  <span className="text-[10px] text-gray-500">{streak > 0 ? `连续 ${streak} 天` : '未开始'}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-gray-500">
                  呼吸练习与身体信号记录
                </p>
              </div>
            </div>
          )}

        </div>
      </div>

      {showReport && <StarReport star={star} onClose={() => setShowReport(false)} />}

      {detailId && (
        <StarDetail
          starId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={() => setSummary(galaxySummary())}
          onConnect={() => {}}
        />
      )}
    </div>
  );
}
