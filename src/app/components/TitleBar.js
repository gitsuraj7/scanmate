"use client";

import React, { useState, useEffect } from 'react';

export default function TitleBar() {
  const [isElectron, setIsElectron] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI) {
      setIsElectron(true);
    }
  }, []);

  if (!isElectron) return null;

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      width: '100%',
      height: '32px',
      background: 'rgba(10, 10, 10, 0.95)',
      backdropFilter: 'blur(10px)',
      borderBottom: '1px solid rgba(255,255,255,0.05)',
      WebkitAppRegion: 'drag', // Makes the window draggable
      position: 'fixed',
      top: 0,
      left: 0,
      zIndex: 9999,
      color: '#fff',
      paddingLeft: '1rem',
      fontSize: '0.8rem',
      fontFamily: 'sans-serif'
    }}>
      <div style={{ opacity: 0.7, fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
        ScanMate
      </div>
      <div style={{ display: 'flex', height: '100%', WebkitAppRegion: 'no-drag' }}>
        <button onClick={() => window.electronAPI.windowMinimize()} className="window-btn" style={btnStyle}>
          &#8211;
        </button>
        <button onClick={() => window.electronAPI.windowMaximize()} className="window-btn" style={btnStyle}>
          &#10064;
        </button>
        <button onClick={() => window.electronAPI.windowClose()} className="window-btn close-btn" style={{ ...btnStyle, fontSize: '1rem' }}>
          &#10005;
        </button>
      </div>
      
      <style jsx>{`
        .window-btn {
          background: transparent;
          border: none;
          color: rgba(255,255,255,0.6);
          width: 46px;
          height: 100%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.1s;
        }
        .window-btn:hover {
          background: rgba(255,255,255,0.1);
          color: #fff;
        }
        .close-btn:hover {
          background: #e81123 !important;
          color: #fff !important;
        }
      `}</style>
    </div>
  );
}

const btnStyle = {
  background: 'transparent',
  border: 'none',
  color: 'rgba(255,255,255,0.6)',
  width: '46px',
  height: '100%',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};
