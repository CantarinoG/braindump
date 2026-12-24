// Thin line icons (24x24, round caps), drawn the same way as Habitlock's.
const paths = {
  dump: 'M4 7H20M4 12H15M4 17H10',
  projects: 'M4 6H8L10 8.5H20V19H4Z',
  history: 'M4 6H20V20H4ZM4 10H20M8 3V7M16 3V7',
  settings: 'M4 7H13M17 7H20M15 5V9M4 16H7M11 16H20M9 14V18',
  close: 'M7 7L17 17M17 7L7 17',
  eye: 'M2 12S5.6 5 12 5S22 12 22 12S18.4 19 12 19S2 12 2 12ZM12 9A3 3 0 1 0 12 15A3 3 0 1 0 12 9',
  eyeOff: 'M2 12S5.6 5 12 5S22 12 22 12S18.4 19 12 19S2 12 2 12ZM12 9A3 3 0 1 0 12 15A3 3 0 1 0 12 9M3 3L21 21',
  check: 'M5 12.5L10 17L19 7',
  mic: 'M12 3C14 3 15 4.4 15 6V11C15 12.6 14 14 12 14C10 14 9 12.6 9 11V6C9 4.4 10 3 12 3M5.5 11C5.5 20 18.5 20 18.5 11M12 18V21',
  up: 'M12 19V5M6 11L12 5L18 11',
  alert: 'M12 4L21 19H3ZM12 10V14M12 16.6V16.7',
  undo: 'M9 6L5 10L9 14M5 10H14A5 5 0 0 1 14 20H10',
  trash: 'M5 7H19M9 7V4H15V7M7 7L8 20H16L17 7',
  edit: 'M5 19L6 15L16 5L19 8L9 18ZM14 7L17 10',
  logout: 'M14 5H5V19H14M10 12H20M17 9L20 12L17 15',
  offline: 'M7 18H17A4 4 0 0 0 18 10.2A6 6 0 0 0 9 7.2M6.5 10A4 4 0 0 0 7 18M4 4L20 20',
  more: 'M5.5 12H5.6M12 12H12.1M18.4 12H18.5',
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 2.6 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
