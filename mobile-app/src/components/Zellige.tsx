import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, Pattern, Rect, G, Circle, Path, Ellipse, Polygon } from 'react-native-svg';
import { colors } from '../theme';

// Motifs repris des boîtes de pâtisserie et du menu Carthage :
// carreaux bleus façon Nabeul et frise de losanges.

const navy = colors.ink;
const blue = colors.primary;
const cream = colors.sand;

// Fleur en pointe sur le bord du carreau
const Palm: React.FC<{ rotate: number }> = ({ rotate }) => (
  <G transform={`rotate(${rotate} 48 48)`}>
    <Path d="M48 2 C 39 8 39 19 48 27 C 57 19 57 8 48 2 Z" fill={navy} />
    <Path d="M48 8 C 45 11 45 16 48 20 C 51 16 51 11 48 8 Z" fill={cream} />
    <Circle cx={48} cy={14} r={2} fill={blue} />
    <Path d="M47 25 C 39 25 33 19 33 10" fill="none" stroke={navy} strokeWidth={2.6} strokeLinecap="round" />
    <Path d="M49 25 C 57 25 63 19 63 10" fill="none" stroke={navy} strokeWidth={2.6} strokeLinecap="round" />
    <Circle cx={33} cy={9} r={2.6} fill={blue} />
    <Circle cx={63} cy={9} r={2.6} fill={blue} />
  </G>
);

// Petite branche en diagonale
const Diag: React.FC<{ rotate: number }> = ({ rotate }) => (
  <G transform={`rotate(${rotate} 48 48)`}>
    <Path d="M36 36 C 30 27 23 22 17 17" fill="none" stroke={blue} strokeWidth={2.6} strokeLinecap="round" />
    <Ellipse cx={27} cy={27} rx={8} ry={3.4} fill={blue} transform="rotate(45 27 27)" />
    <Ellipse cx={27} cy={27} rx={6} ry={2.4} fill={navy} transform="rotate(-45 27 27)" />
  </G>
);

// Rosace de coin (se rejoint d'un carreau à l'autre)
const Corner: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <G>
    <Circle cx={x} cy={y} r={16} fill={navy} />
    <Circle cx={x} cy={y} r={9} fill={cream} />
    <Circle cx={x} cy={y} r={5} fill={blue} />
  </G>
);

// Un carreau complet de 96 × 96
const Tile: React.FC = () => (
  <G>
    <Rect width={96} height={96} fill={cream} />
    {[[31, 15], [65, 15], [15, 31], [81, 31], [15, 65], [81, 65], [31, 81], [65, 81]].map(([cx, cy]) => (
      <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3} fill={colors.tile} />
    ))}
    {[0, 90, 180, 270].map(r => <Diag key={`d${r}`} rotate={r} />)}
    {[0, 90, 180, 270].map(r => <Palm key={`p${r}`} rotate={r} />)}
    {[[63, 48], [58.6, 58.6], [48, 63], [37.4, 58.6], [33, 48], [37.4, 37.4], [48, 33], [58.6, 37.4]].map(([cx, cy]) => (
      <Circle key={`r${cx}-${cy}`} cx={cx} cy={cy} r={7} fill={navy} />
    ))}
    <Circle cx={48} cy={48} r={16} fill={navy} />
    <Rect x={41} y={41} width={14} height={14} fill={cream} />
    <Rect x={41} y={41} width={14} height={14} fill={cream} transform="rotate(45 48 48)" />
    <Circle cx={48} cy={48} r={4} fill={blue} />
    <Corner x={0} y={0} />
    <Corner x={96} y={0} />
    <Corner x={0} y={96} />
    <Corner x={96} y={96} />
    <Rect width={96} height={96} fill="none" stroke="#D3C8B3" strokeWidth={2} />
  </G>
);

// Bande de carreaux (taille d'un carreau = height)
export const TileBand: React.FC<{ height?: number }> = ({ height = 56 }) => (
  <View style={{ height, width: '100%', overflow: 'hidden' }}>
    <Svg width="100%" height={height}>
      <Defs>
        <Pattern id="zellige" width={height} height={height} patternUnits="userSpaceOnUse">
          <G scale={height / 96}>
            <Tile />
          </G>
        </Pattern>
      </Defs>
      <Rect width="100%" height={height} fill="url(#zellige)" />
    </Svg>
  </View>
);

// Frise de losanges entre deux filets marine
export const Frise: React.FC<{ height?: number; withRules?: boolean }> = ({ height = 16, withRules = true }) => {
  const s = height;
  return (
    <View style={{ height: s + (withRules ? 4 : 0), width: '100%', overflow: 'hidden' }}>
      <Svg width="100%" height={s + (withRules ? 4 : 0)}>
        <Defs>
          <Pattern id={`frise${s}`} width={s} height={s} patternUnits="userSpaceOnUse" y={withRules ? 2 : 0}>
            <Rect width={s} height={s} fill={cream} />
            <Polygon points={`${s / 2},${s * 0.12} ${s * 0.88},${s / 2} ${s / 2},${s * 0.88} ${s * 0.12},${s / 2}`} fill={navy} />
            <Polygon points={`${s / 2},${s * 0.33} ${s * 0.67},${s / 2} ${s / 2},${s * 0.67} ${s * 0.33},${s / 2}`} fill={cream} />
            <Circle cx={s / 2} cy={s / 2} r={s * 0.07} fill={blue} />
            <Circle cx={0} cy={s / 2} r={s * 0.09} fill={blue} />
            <Circle cx={s} cy={s / 2} r={s * 0.09} fill={blue} />
          </Pattern>
        </Defs>
        <Rect width="100%" height={s + (withRules ? 4 : 0)} fill={`url(#frise${s})`} />
        {withRules && (
          <>
            <Rect width="100%" height={2} fill={navy} />
            <Rect y={s + 2} width="100%" height={2} fill={navy} />
          </>
        )}
      </Svg>
    </View>
  );
};

// Filet décoratif : trait — losange — trait
export const Ornament: React.FC<{ width?: number; color?: string }> = ({ width = 120, color = navy }) => (
  <Svg width={width} height={20} viewBox="0 0 120 20">
    <Path d="M0 10 H46" stroke={color} strokeWidth={1.5} />
    <Polygon points="60,2 68,10 60,18 52,10" fill={color} />
    <Circle cx={60} cy={10} r={2.5} fill={cream} />
    <Path d="M74 10 H120" stroke={color} strokeWidth={1.5} />
  </Svg>
);
