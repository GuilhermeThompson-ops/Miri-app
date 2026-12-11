import { useState } from 'react'
import { Doll } from '../components/Doll'
import { Heart, Puppy, Sprinkles } from '../components/Deco'
import { isIPad } from '../lib/env'
import { APP_NAME } from '../lib/config'

const Dots = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden><circle cx="14" cy="14" r="13" fill="#fff" stroke="#F3C6DA" />
    <circle cx="8" cy="14" r="2.2" fill="#555" /><circle cx="14" cy="14" r="2.2" fill="#555" /><circle cx="20" cy="14" r="2.2" fill="#555" /></svg>
)
const ShareIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden fill="none" stroke="#0A84FF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>
)
const PlusSquare = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden fill="none" stroke="#333" strokeWidth="1.8" strokeLinecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" /></svg>
)

export function Install({ onPreview }: { onPreview?: () => void }) {
  const ipad = isIPad()
  const [step, setStep] = useState(0)
  const steps = ipad ? [
    { icon: <ShareIcon />, title: 'Tap Share', text: 'It’s the square with the arrow, at the top right of Safari.' },
    { icon: <PlusSquare />, title: 'Add to Home Screen', text: 'Scroll the menu down a little and tap “Add to Home Screen”.' },
    { icon: <span className="add-pill">Add</span>, title: 'Tap Add', text: `Keep “Open as Web App” on, then tap Add. ${APP_NAME} appears on your Home Screen!` },
  ] : [
    { icon: <Dots />, title: 'Tap ••• then Share', text: 'Tap the three dots next to the address bar, then tap Share.' },
    { icon: <PlusSquare />, title: 'Add to Home Screen', text: 'Scroll down a little (tap “View More” if you need) and tap “Add to Home Screen”.' },
    { icon: <span className="add-pill">Add</span>, title: 'Tap Add', text: `Keep “Open as Web App” on, then tap Add. Open ${APP_NAME} from your Home Screen!` },
  ]
  return (
    <div className="install screen-pad">
      <Sprinkles />
      <div className="install-top">
        <Doll mood={step === 2 ? 'celebrating' : 'happy'} size={150} line={step === 0 ? 'Hi! Let’s put me on your Home Screen 💖' : step === 1 ? 'Almost there…' : 'Yay! See you there 🎉'} />
      </div>
      <h1 className="install-title">Install {APP_NAME} <Heart size={22} /></h1>
      <p className="muted center">Three tiny steps in Safari, then open me from your Home Screen.</p>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={i} className={i === step ? 'active' : i < step ? 'past' : ''} onClick={() => setStep(i)}>
            <span className="step-n">{i + 1}</span>
            <span className="step-icon">{s.icon}</span>
            <div><b>{s.title}</b><p>{s.text}</p></div>
          </li>
        ))}
      </ol>
      <button className="btn primary wide" onClick={() => setStep((step + 1) % 3)}>{step < 2 ? 'Next step' : 'Show again'}</button>
      <div className="install-foot"><Puppy size={40} /><span className="muted small">Tip: reminders only work from the Home Screen app.</span></div>
      {onPreview && <button className="link small" onClick={onPreview}>Just looking on a computer? Open a preview</button>}
      {!ipad && <div className="pointer-hint" aria-hidden>↓</div>}
    </div>
  )
}
