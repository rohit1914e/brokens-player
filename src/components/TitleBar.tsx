import { useEffect, useState, type ReactNode } from 'react'
import { desktop } from '../lib/desktop'

/** Windows 11 caption glyphs, drawn to match Segoe Fluent Icons at 10px. */
const Glyph = {
  min: <path d="M0.5 5.5h10" stroke="currentColor" strokeWidth="1" />,
  max: <rect x="0.5" y="0.5" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1" />,
  restore: (
    <>
      <rect x="0.5" y="2.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M2.5 2.5V2a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 10.5 2v5A1.5 1.5 0 0 1 9 8.5h-.5" fill="none" stroke="currentColor" strokeWidth="1" />
    </>
  ),
  close: <path d="M0.5 0.5l10 10M10.5 0.5l-10 10" stroke="currentColor" strokeWidth="1" />,
}

function Caption({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`no-drag grid h-full w-[46px] place-items-center text-white/80 transition-colors duration-100 ${danger ? 'hover:bg-[#c42b1c] hover:text-white active:bg-[#c42b1c]/80' : 'hover:bg-white/[0.07] active:bg-white/[0.04]'}`}
    >
      <svg viewBox="0 0 11 11" className="h-[10px] w-[10px]">
        {children}
      </svg>
    </button>
  )
}

export function TitleBar({ title }: { title?: string }) {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => desktop?.window.onState((s) => setMaximized(s.maximized)), [])
  return (
    <header className="drag relative z-40 flex h-[40px] shrink-0 items-center justify-between bg-black" onDoubleClick={() => desktop?.window.toggleMaximize()}>
      <div className="flex items-center gap-[9px] pl-[18px]">
        <span className="text-[12.5px] font-semibold tracking-[0.005em] text-white/75">Broken’s Player</span>
        {title && <span className="ml-2 text-[12px] text-white/35">{title}</span>}
      </div>
      <div className="flex h-full">
        <Caption label="Minimize" onClick={() => desktop?.window.minimize()}>
          {Glyph.min}
        </Caption>
        <Caption label={maximized ? 'Restore' : 'Maximize'} onClick={() => desktop?.window.toggleMaximize()}>
          {maximized ? Glyph.restore : Glyph.max}
        </Caption>
        <Caption label="Close" danger onClick={() => (desktop ? desktop.window.close() : window.close())}>
          {Glyph.close}
        </Caption>
      </div>
    </header>
  )
}
