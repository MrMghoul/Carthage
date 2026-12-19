import React from 'react';
import Svg, { Path, Circle } from 'react-native-svg';

// Icônes au trait (remplacent les emojis, qui changent d'aspect selon le téléphone)
export type IconName =
  | 'plus' | 'check' | 'back' | 'chevron' | 'more' | 'edit' | 'trash' | 'bell' | 'bellOff'
  | 'service' | 'chef' | 'clock' | 'list' | 'user' | 'users' | 'logout' | 'table' | 'box'
  | 'note' | 'close' | 'refresh' | 'cash';

const PATHS: Record<IconName, string> = {
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 6l6 6-6 6',
  more: '',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2zM10 21h4',
  bellOff: 'M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l2 2H4l2-2M10 21h4M3 3l18 18',
  service: 'M4 17h16M6 17a6 6 0 0 1 12 0M12 8V6M10 6h4',
  chef: 'M7 10a4 4 0 1 1 3-6.7A4 4 0 1 1 17 10v5H7v-5zM7 19h10',
  clock: 'M12 8v4l3 2',
  list: 'M3 6h18M3 12h18M3 18h12',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M18 14a6 6 0 0 1 4 7',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10',
  table: 'M3 9h18M5 9v10M19 9v10M8 5h8l3 4H5l3-4z',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8',
  note: 'M5 4h10l4 4v12H5V4zM9 12h6M9 16h4',
  close: 'M6 6l12 12M18 6L6 18',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  cash: 'M3 7h18v10H3V7zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 10v4M18 10v4',
};

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

const Icon: React.FC<Props> = ({ name, size = 20, color = '#14285A', strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
    {name === 'more' ? (
      <>
        <Circle cx={5} cy={12} r={1.8} fill={color} />
        <Circle cx={12} cy={12} r={1.8} fill={color} />
        <Circle cx={19} cy={12} r={1.8} fill={color} />
      </>
    ) : (
      <>
        {name === 'clock' && <Circle cx={12} cy={12} r={8} stroke={color} strokeWidth={strokeWidth} />}
        <Path d={PATHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      </>
    )}
  </Svg>
);

export default Icon;
