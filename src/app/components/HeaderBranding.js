"use client";

import GooeyText from './GooeyText';

export default function HeaderBranding() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: '0px',
      position: 'relative',
    }}>
      {/* Liquid glass container */}
      <div style={{
        background: 'rgba(255, 255, 255, 0.02)',
        backdropFilter: 'blur(20px) saturate(1.8)',
        WebkitBackdropFilter: 'blur(20px) saturate(1.8)',
        border: '1px solid rgba(255, 255, 255, 0.06)',
        borderRadius: '16px',
        padding: '0.75rem 1.5rem',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: `
          0 8px 32px rgba(0, 0, 0, 0.6),
          inset 0 1px 0 rgba(255, 255, 255, 0.08),
          inset 0 -1px 0 rgba(255, 255, 255, 0.02)
        `,
      }}>
        {/* Glass refraction highlight */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '1px',
          background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)',
        }} />
        
        {/* Gooey morphing text */}
        <div style={{
          fontSize: '1.1rem',
          fontWeight: '200',
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          color: 'var(--text-primary)',
          minWidth: '120px',
          textAlign: 'center',
        }}>
          <GooeyText
            texts={["idea", "by", "suraj"]}
            morphTime={1}
            cooldownTime={0.25}
          />
        </div>
      </div>
    </div>
  );
}
