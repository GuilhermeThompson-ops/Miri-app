// Detalhes fofos desenhados em SVG: corações, florzinhas e um cachorrinho.
export const Heart = ({ size = 16, color = '#FF8FBF' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path fill={color} d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5c3.4 0 5.5 3.4 4.1 6.7C19.5 16.4 12 21 12 21z" /></svg>
)
export const Flower = ({ size = 18, color = '#FFB3D4' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={12 + Math.cos(a * Math.PI / 180) * 5.5} cy={12 + Math.sin(a * Math.PI / 180) * 5.5} r="4.6" fill={color} />)}
    <circle cx="12" cy="12" r="3.4" fill="#FFE27A" />
  </svg>
)
export const Puppy = ({ size = 44 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
    <ellipse cx="14" cy="26" rx="8" ry="14" fill="#C48A5C" transform="rotate(18 14 26)" />
    <ellipse cx="50" cy="26" rx="8" ry="14" fill="#C48A5C" transform="rotate(-18 50 26)" />
    <circle cx="32" cy="34" r="20" fill="#F4D9BF" />
    <ellipse cx="32" cy="42" rx="10" ry="8" fill="#FFF4EA" />
    <circle cx="25" cy="32" r="3" fill="#3A2418" /><circle cx="39" cy="32" r="3" fill="#3A2418" />
    <circle cx="26" cy="31" r="1" fill="#fff" /><circle cx="40" cy="31" r="1" fill="#fff" />
    <ellipse cx="32" cy="39" rx="3.4" ry="2.4" fill="#3A2418" />
    <path d="M28.5 43 q3.5 3 7 0" stroke="#3A2418" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <ellipse cx="21" cy="38" rx="3" ry="1.8" fill="#FFB3C7" /><ellipse cx="43" cy="38" rx="3" ry="1.8" fill="#FFB3C7" />
  </svg>
)
export function Sprinkles() {
  return (
    <div className="sprinkles" aria-hidden>
      <span style={{ top: '8%', left: '6%' }}><Heart size={12} color="#FFC2DC" /></span>
      <span style={{ top: '14%', right: '8%' }}><Flower size={16} /></span>
      <span style={{ top: '40%', left: '3%' }}><Flower size={12} color="#FFD3E6" /></span>
      <span style={{ top: '62%', right: '4%' }}><Heart size={10} color="#FFC2DC" /></span>
    </div>
  )
}
