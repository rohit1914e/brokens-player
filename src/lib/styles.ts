export type StyleId =
  | 'ship'
  | 'fisheye'
  | 'visual'
  | 'fisheye-visual'
  | 'codestyle'
  | 'codestyle-visual'
  | 'branches'
  | 'web'
  | 'constellation'
  | 'native'
  | 'native-money'
  | 'native-map'
  | 'native-notifications'

export type StyleGroup = 'Kinetic type' | 'Motion scenes' | 'Phone screens'

export interface StyleMeta {
  id: StyleId
  name: string
  group: StyleGroup
  description: string
  /** Native styles keep their own colours whatever is set in Aesthetics. */
  ownColours?: boolean
}

export const STYLES: StyleMeta[] = [
  { id: 'ship', name: 'Ship', group: 'Kinetic type', description: 'Words land one by one on a wall that drifts in 3D.' },
  { id: 'fisheye', name: 'Fisheye', group: 'Kinetic type', description: 'A tight stack of three words, bulging through a lens.' },
  { id: 'visual', name: 'Visual', group: 'Kinetic type', description: 'A centred stack, with an icon for every word that has one.' },
  { id: 'fisheye-visual', name: 'Fisheye Visual', group: 'Kinetic type', description: 'Fisheye, with icons beside the words that have one.' },
  { id: 'codestyle', name: 'Codestyle', group: 'Motion scenes', description: 'The lyric typed out as code, under a blinking red cursor.' },
  { id: 'codestyle-visual', name: 'Codestyle Visual', group: 'Motion scenes', description: 'Codestyle, with icons beside the words that have one.' },
  { id: 'branches', name: 'Branches', group: 'Motion scenes', description: 'A line draws itself, and each word lights a node on it.' },
  { id: 'web', name: 'Web', group: 'Motion scenes', description: 'Each line spun into a spider’s web, a strand for every word.' },
  { id: 'constellation', name: 'Constellation', group: 'Motion scenes', description: 'Each line traced as a constellation, star by star.' },
  { id: 'native', name: 'Native Design', group: 'Phone screens', description: 'The song as a message thread, a bubble for every line.', ownColours: true },
  { id: 'native-money', name: 'Native Design Money', group: 'Phone screens', description: 'The song as a run of payments, one for every line.', ownColours: true },
  { id: 'native-map', name: 'Native Design Map', group: 'Phone screens', description: 'A walk across the city, with a pin for every line.', ownColours: true },
  { id: 'native-notifications', name: 'Native Design Notifications', group: 'Phone screens', description: 'Lines arrive as lock-screen notifications, stacks and widgets.', ownColours: true },
]

export const STYLE_BY_ID = Object.fromEntries(STYLES.map((s) => [s.id, s])) as Record<StyleId, StyleMeta>

export const GROUPS: { name: StyleGroup; blurb: string }[] = [
  { name: 'Kinetic type', blurb: 'The words themselves move.' },
  { name: 'Motion scenes', blurb: 'The words draw a picture as they go.' },
  { name: 'Phone screens', blurb: 'The song as screens on a phone. These keep their own colours.' },
]
