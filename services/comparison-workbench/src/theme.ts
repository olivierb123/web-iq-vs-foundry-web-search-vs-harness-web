import { createDarkTheme } from '@fluentui/react-components';
import type { BrandVariants, Theme } from '@fluentui/react-components';

const brand: BrandVariants = {
  10: '#061B12', 20: '#092D20', 30: '#0B3D2C', 40: '#0E4A35',
  50: '#11553C', 60: '#145E43', 70: '#166247', 80: '#176447',
  90: '#287858', 100: '#40896B', 110: '#5E9D81', 120: '#7AB197',
  130: '#A0C9B4', 140: '#C1DDCB', 150: '#DFEDE2', 160: '#F0F7F1',
};

export const theme: Theme = {
  ...createDarkTheme(brand),
  fontFamilyBase: '"IBM Plex Sans", "Segoe UI", sans-serif',
  fontFamilyNumeric: '"IBM Plex Sans", "Segoe UI", sans-serif',
  fontFamilyMonospace: 'Consolas, "Liberation Mono", monospace',
  colorNeutralBackground1: '#1D2220',
  colorNeutralBackground2: '#141716',
  colorNeutralBackground3: '#181C1B',
  colorNeutralForeground1: '#EEF2EF',
  colorNeutralForeground2: '#B8C2BC',
  colorNeutralForeground3: '#B8C2BC',
  colorNeutralStroke1: '#414A45',
  colorNeutralStroke2: '#414A45',
  colorBrandBackground: '#7DD9B2',
  colorBrandBackgroundHover: '#9DE5C8',
  colorBrandBackgroundPressed: '#60BF98',
  colorBrandForeground1: '#7DD9B2',
  colorNeutralForegroundOnBrand: '#112B20',
  borderRadiusSmall: '4px',
  borderRadiusMedium: '4px',
  borderRadiusLarge: '4px',
  borderRadiusXLarge: '4px',
};