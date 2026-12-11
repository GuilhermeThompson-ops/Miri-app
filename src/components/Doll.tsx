import { useEffect, useMemo, useState } from 'react'
import type { Mood } from '../lib/logic'
import { haptic } from '../lib/haptics'

const MOODS: Mood[] = ['happy', 'proud', 'nagging', 'sad', 'sleepy', 'celebrating', 'studying', 'gym']
// pré-carrega as expressões para a troca ser instantânea
if (typeof window !== 'undefined') for (const m of MOODS) { const i = new Image(); i.src = `/doll/${m}.png` }

const PARTICLES: Partial<Record<Mood, string[]>> = {
  proud: ['💖', '✨', '💗', '🌸'],
  celebrating: ['🎉', '💖', '✨', '🌸', '💗', '⭐'],
  sleepy: ['z', 'Z', 'z'],
  happy: ['💗'],
  sad: ['💧'],
  nagging: ['💢'],
  gym: ['💦'],
  studying: ['✏️'],
}

export function Doll({ mood, line, pulse, size = 132, onTap }: { mood: Mood; line?: string; pulse?: number; size?: number; onTap?: () => void }) {
  const [burst, setBurst] = useState(0)
  useEffect(() => { if (pulse) setBurst((b) => b + 1) }, [pulse])
  const parts = useMemo(() => {
    const set = PARTICLES[mood] || []
    const n = mood === 'celebrating' ? 10 : mood === 'proud' ? 6 : mood === 'sleepy' ? 3 : 2
    return Array.from({ length: set.length ? n : 0 }, (_, i) => ({
      ch: set[i % set.length], left: 15 + Math.random() * 70, delay: (mood === 'sleepy' ? i * 0.9 : Math.random() * 0.5), dur: 1.4 + Math.random() * 1.2,
    }))
  }, [mood, burst])
  return (
    <div className="doll-wrap">
      <button className={`doll doll-${mood}`} style={{ width: size, height: size * 1.1 }} aria-label="Your Miri buddy"
        onClick={() => { haptic(); setBurst((b) => b + 1); onTap?.() }}>
        <img key={mood + burst} src={`/doll/${mood}.png`} alt="" draggable={false} className={pulse || burst ? 'doll-img hop' : 'doll-img'} />
        <span className="doll-shadow" />
        <span className={`doll-particles ${mood === 'sleepy' ? 'zzz' : ''} ${mood === 'sad' || mood === 'nagging' ? 'still' : ''}`} key={'p' + burst}>
          {parts.map((p, i) => (
            <i key={i} style={{ left: p.left + '%', animationDelay: p.delay + 's', animationDuration: p.dur + 's' }}>{p.ch}</i>
          ))}
        </span>
      </button>
      {line && <div className="bubble" key={line}><span>{line}</span></div>}
    </div>
  )
}
