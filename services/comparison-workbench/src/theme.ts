import { createLightTheme } from '@fluentui/react-components';
import type { BrandVariants, Theme } from '@fluentui/react-components';

const brand: BrandVariants = {
  10: '#061B12', 20: '#092D20', 30: '#0B3D2C', 40: '#0E4A35',
  50: '#11553C', 60: '#145E43', 70: '#166247', 80: '#176447',
  90: '#287858', 100: '#40896B', 110: '#5E9D81', 120: '#7AB197',
  130: '#A0C9B4', 140: '#C1DDCB', 150: '#DFEDE2', 160: '#F0F7F1',
};

export const theme: Theme = {
  ...createLightTheme(brand),
  fontFamilyBase: '"IBM Plex Sans", "Segoe UI", sans-serif',
  fontFamilyNumeric: '"IBM Plex Sans", "Segoe UI", sans-serif',
  fontFamilyMonospace: 'Consolas, "Liberation Mono", monospace',
  colorNeutralBackground1: '#FFFFFF',
  colorNeutralBackground2: '#F5F7F5',
  colorNeutralBackground3: '#EAF0EB',
  colorNeutralForeground1: '#202823',
  colorNeutralForeground2: '#56635B',
  colorNeutralForeground3: '#56635B',
  colorNeutralStroke1: '#CDD5CF',
  colorNeutralStroke2: '#CDD5CF',
  borderRadiusSmall: '4px',
  borderRadiusMedium: '4px',
  borderRadiusLarge: '4px',
  borderRadiusXLarge: '4px',
};