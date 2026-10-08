'use client'

import { useRef, useState } from 'react'

function MiniBars({ values, delay = 0 }: { values: number[]; delay?: number }) {
  return (
    <div className="flex items-end gap-1.5 h-10">
      {values.map((v, i) => (
        <span
          key={i}
          className="w-2 rounded-sm auth-anim"
          style={{
            height: `${v}%`,
            background: 'linear-gradient(180deg, rgba(212,175,55,0.95), rgba(212,175,55,0.45))',
            transformOrigin: 'bottom',
            animation: `authBarPulse 2.8s ease-in-out ${delay + i * 0.16}s infinite`,
          }}
        />
      ))}
    </div>
  )
}

function FloatCard({
  position,
  delay,
  float,
  floatKey,
  rotateY,
  children,
}: {
  position: string
  delay: number
  float: string
  floatKey: 'authFloatA' | 'authFloatB' | 'authFloatC'
  rotateY: number
  children: React.ReactNode
}) {
  return (
    <div className={`absolute ${position} auth-entrance`} style={{ animationDelay: `${delay}s` }}>
      <div style={{ transform: `rotateY(${rotateY}deg) rotateX(4deg)` }}>
        <div className="auth-anim" style={{ animation: `${floatKey} ${float} ease-in-out infinite` }}>
          {children}
        </div>
      </div>
    </div>
  )
}

const cardStyle = {
  background: 'linear-gradient(160deg, rgba(20,26,33,0.94), rgba(11,15,20,0.9))',
  boxShadow: '0 26px 50px -22px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.06)',
}

export function HeroScene() {
  const ref = useRef<HTMLDivElement>(null)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    setTilt({ x: -py * 7, y: px * 10 })
  }

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      className="relative h-64 mt-9 auth-entrance select-none"
      style={{ perspective: '1000px', animationDelay: '0.28s' }}
      aria-hidden
    >
      <div
        className="absolute inset-0"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: 'preserve-3d',
          transition: 'transform 0.4s ease-out',
        }}
      >
        <div
          className="absolute left-[-20%] right-[-20%] bottom-[-6%] h-[58%] auth-anim"
          style={{
            transform: 'rotateX(70deg)',
            transformOrigin: '50% 100%',
            backgroundImage:
              'linear-gradient(rgba(212,175,55,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(212,175,55,0.16) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at 50% 90%, black 15%, transparent 72%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 50% 90%, black 15%, transparent 72%)',
            animation: 'authFloor 6s linear infinite',
          }}
        />

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-36 h-36 auth-anim" style={{ animation: 'authPulseDot 5.5s ease-in-out infinite' }}>
            <div
              className="absolute inset-0 rounded-full"
              style={{ background: 'radial-gradient(circle, rgba(212,175,55,0.30), transparent 65%)' }}
            />
            <svg
              className="absolute inset-0 w-full h-full auth-anim"
              style={{ animation: 'authSpinSlow 26s linear infinite' }}
              viewBox="0 0 100 100"
            >
              <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(212,175,55,0.5)" strokeWidth="1" strokeDasharray="6 10" />
              <circle cx="50" cy="50" r="31" fill="none" stroke="rgba(74,144,217,0.4)" strokeWidth="1" strokeDasharray="2 8" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="w-2 h-2 rounded-full bg-primary" style={{ boxShadow: '0 0 14px 4px rgba(212,175,55,0.55)' }} />
            </div>
          </div>
        </div>

        <FloatCard position="left-0 top-2" delay={0.42} float="7s" floatKey="authFloatA" rotateY={-14}>
          <div className="w-44 rounded-2xl p-4 border border-white/10" style={cardStyle}>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Production</span>
            </div>
            <p className="text-xl font-bold text-text-primary leading-none">98.2<span className="text-sm text-primary">%</span></p>
            <div className="mt-2.5">
              <MiniBars values={[45, 70, 55, 85, 65, 95]} />
            </div>
          </div>
        </FloatCard>

        <FloatCard position="right-1 top-14" delay={0.58} float="8s" floatKey="authFloatB" rotateY={12}>
          <div className="w-40 rounded-2xl p-4 border border-white/10" style={cardStyle}>
            <div className="flex items-center gap-3">
              <div className="relative w-11 h-11 shrink-0">
                <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
                  <circle cx="22" cy="22" r="20" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                  <circle
                    cx="22" cy="22" r="20" fill="none" stroke="rgba(63,185,80,0.9)" strokeWidth="4" strokeLinecap="round"
                    strokeDasharray="126" className="auth-anim"
                    style={{ animation: 'authRingDraw 1.6s ease-out 0.9s both' }}
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center">
                  <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="#3FB950" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
              </div>
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted">Quality</span>
                <span className="block text-lg font-bold text-text-primary leading-tight">99.6%</span>
              </div>
            </div>
          </div>
        </FloatCard>

        <FloatCard position="left-16 bottom-1" delay={0.74} float="6.4s" floatKey="authFloatC" rotateY={-8}>
          <div className="w-44 rounded-2xl p-4 border border-white/10" style={cardStyle}>
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted">Inventory</span>
            <div className="flex items-end justify-between gap-3 mt-1">
              <div>
                <p className="text-xl font-bold text-text-primary leading-none">1,284</p>
                <p className="text-[11px] text-success mt-1">+36 SKUs today</p>
              </div>
              <svg width="56" height="28" viewBox="0 0 56 28" fill="none">
                <path
                  d="M2 22 L12 16 L22 19 L32 10 L42 13 L54 4"
                  stroke="rgba(212,175,55,0.9)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  strokeDasharray="90" className="auth-anim"
                  style={{ animation: 'authLineDraw 1.4s ease-out 1.1s both' }}
                />
              </svg>
            </div>
          </div>
        </FloatCard>
      </div>
    </div>
  )
}
