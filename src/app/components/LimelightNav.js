"use client";

import React, { useState, useRef, useLayoutEffect, cloneElement } from 'react';

export const DefaultQuickIcon = (props) => <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>;
export const DefaultDeepIcon = (props) => <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" /></svg>;

export function LimelightNav({
  items,
  defaultActiveIndex = 0,
  onTabChange,
  style = {}
}) {
  const [activeIndex, setActiveIndex] = useState(defaultActiveIndex);
  const [isReady, setIsReady] = useState(false);
  const navItemRefs = useRef([]);
  const limelightRef = useRef(null);

  useLayoutEffect(() => {
    if (items.length === 0) return;

    const limelight = limelightRef.current;
    const activeItem = navItemRefs.current[activeIndex];
    
    if (limelight && activeItem) {
      const newLeft = activeItem.offsetLeft + activeItem.offsetWidth / 2 - limelight.offsetWidth / 2;
      limelight.style.left = `${newLeft}px`;

      if (!isReady) {
        setTimeout(() => setIsReady(true), 50);
      }
    }
  }, [activeIndex, isReady, items]);

  if (items.length === 0) return null; 

  const handleItemClick = (index, onClick) => {
    setActiveIndex(index);
    if (onTabChange) onTabChange(index);
    if (onClick) onClick();
  };

  return (
    <nav style={{
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      height: '4rem',
      borderRadius: '16px',
      background: 'rgba(255, 255, 255, 0.02)',
      border: '1px solid rgba(255, 255, 255, 0.06)',
      padding: '0 0.5rem',
      backdropFilter: 'blur(20px) saturate(1.8)',
      WebkitBackdropFilter: 'blur(20px) saturate(1.8)',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      ...style
    }}>
      {/* Refraction highlight */}
      <div style={{
        position: 'absolute',
        top: 0, left: 0, right: 0, height: '1px',
        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)'
      }} />

      {items.map((item, index) => (
        <a
          key={item.id}
          ref={el => (navItemRefs.current[index] = el)}
          style={{
            position: 'relative',
            zIndex: 20,
            display: 'flex',
            height: '100%',
            cursor: 'pointer',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.25rem 2rem',
            gap: '0.5rem',
            color: activeIndex === index ? 'var(--text-primary)' : 'var(--text-secondary)',
            fontWeight: activeIndex === index ? '500' : '400',
            transition: 'all 0.3s ease',
            textDecoration: 'none',
            userSelect: 'none'
          }}
          onClick={() => handleItemClick(index, item.onClick)}
        >
          {cloneElement(item.icon, {
            style: {
              width: '1.25rem',
              height: '1.25rem',
              transition: 'opacity 0.2s ease-in-out',
              opacity: activeIndex === index ? 1 : 0.4
            }
          })}
          {item.label}
        </a>
      ))}

      <div 
        ref={limelightRef}
        style={{
          position: 'absolute',
          top: 0,
          zIndex: 10,
          width: '3rem',
          height: '4px',
          borderRadius: '9999px',
          background: 'var(--text-primary)',
          boxShadow: '0 2px 10px rgba(255, 255, 255, 0.6), 0 0 20px rgba(255, 255, 255, 0.3)',
          left: '-999px',
          transition: isReady ? 'left 0.5s cubic-bezier(0.16, 1, 0.3, 1)' : 'none'
        }}
      >
        <div style={{
          position: 'absolute',
          left: '-30%',
          top: '4px',
          width: '160%',
          height: '3.8rem',
          clipPath: 'polygon(15% 100%, 35% 0, 65% 0, 85% 100%)',
          background: 'linear-gradient(to bottom, rgba(255,255,255,0.12), transparent)',
          pointerEvents: 'none'
        }} />
      </div>
    </nav>
  );
}
