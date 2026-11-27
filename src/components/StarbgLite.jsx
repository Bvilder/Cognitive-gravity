import React, { useMemo } from 'react';

// 轻量星空背景（纯 DOM，不依赖 Pixi）：作为陪伴对话的氛围底。
// 随「亲密度」intimacy(0~1) 增加星星数量与亮度——关系的可视化。
export default function StarbgLite({ intimacy = 0, color = '111,180,255' }) {
  const stars = useMemo(() => {
    const n = 60 + Math.round(intimacy * 120);
    return Array.from({ length: n }, () => ({
      x: Math.random() * 100,
      y: Math.random() * 100,
      s: Math.random() * 2 + 0.4,
      d: Math.random() * 4 + 2,
      delay: Math.random() * 4,
      o: Math.random() * 0.6 + 0.2,
    }));
  }, [intimacy]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* 深空渐变 + 极光式主题光晕 */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(130% 110% at 50% 0%, rgba(${color},0.14), transparent 55%), radial-gradient(90% 70% at 15% 25%, rgba(${color},0.06), transparent 50%), radial-gradient(90% 70% at 85% 65%, rgba(${color},0.05), transparent 50%), radial-gradient(120% 120% at 50% 100%, #0a0f24 0%, #070913 50%, #04050d 100%)`,
        }}
      />
      {/* 大型柔光星云团（几团漂浮的光晕，增强纵深） */}
      <div className="absolute -left-10 top-10 h-56 w-56 rounded-full" style={{ background: `radial-gradient(circle, rgba(${color},0.10), transparent 70%)`, filter: 'blur(20px)', animation: 'float 7s ease-in-out infinite' }} />
      <div className="absolute -right-12 bottom-16 h-64 w-64 rounded-full" style={{ background: `radial-gradient(circle, rgba(${color},0.08), transparent 70%)`, filter: 'blur(26px)', animation: 'float 9s ease-in-out infinite' }} />
      {stars.map((st, i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: st.s,
            height: st.s,
            borderRadius: '50%',
            background: '#fff',
            opacity: st.o,
            boxShadow: `0 0 ${st.s * 2}px rgba(${color},0.7)`,
            animation: `twinkle ${st.d}s ease-in-out ${st.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}
