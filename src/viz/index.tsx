import { memo, type CSSProperties, type JSX } from 'react'
import type { StyleId } from '../lib/styles'
import { useSettings } from '../lib/settings'
import { useCursor, useTrack } from '../lib/playback'
import { Backdrop, LookContext, Stage, type VizProps } from './common'
import { useResolvedLook } from '../theme/store'
import { Fisheye, Ship, Visual } from './Kinetic'
import { Branches, Codestyle, Constellation, Web } from './Scenes'
import { NativeMap, NativeMessages, NativeMoney, NativeNotifications } from './Native'
import { EmptyStage } from '../components/LiveStatus'

const RENDER: Record<StyleId, (p: VizProps) => JSX.Element> = {
  ship: Ship,
  fisheye: (p) => <Fisheye {...p} />,
  visual: Visual,
  'fisheye-visual': (p) => <Fisheye {...p} icons />,
  codestyle: (p) => <Codestyle {...p} />,
  'codestyle-visual': (p) => <Codestyle {...p} icons />,
  branches: Branches,
  web: Web,
  constellation: Constellation,
  native: NativeMessages,
  'native-money': NativeMoney,
  'native-map': NativeMap,
  'native-notifications': NativeNotifications,
}

interface PreviewProps {
  styleId: StyleId
  mini?: boolean
  /** Opacity of the backdrop (overlay transparency). */
  backdropOpacity?: number
  showBackdrop?: boolean
  className?: string
  /** Where the scaled canvas sits inside the box (defaults to the whole box). */
  stageStyle?: CSSProperties
}

/** A live visualisation of the playing track, scaled into its box. */
export const StylePreview = memo(function StylePreview({
  styleId,
  mini,
  backdropOpacity = 1,
  showBackdrop = true,
  className = '',
  stageStyle,
}: PreviewProps) {
  const track = useTrack()
  const cursor = useCursor()
  const s = useSettings()
  const Render = RENDER[styleId]
  const look = useResolvedLook(`classic:${styleId}`)
  return (
    <LookContext.Provider value={look}>
    <div className={`absolute inset-0 overflow-hidden ${className}`} data-style={styleId}>
      {showBackdrop && <Backdrop track={track} s={s} opacity={backdropOpacity} />}
      {track.lines.length ? (
        <Stage style={stageStyle}>
          <Render track={track} cursor={cursor} s={s} mini={mini} />
        </Stage>
      ) : (
        <div className="absolute inset-0" style={stageStyle}>
          <EmptyStage compact={mini} />
        </div>
      )}
    </div>
    </LookContext.Provider>
  )
})
