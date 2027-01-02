import type Svg from 'react-native-svg';

export function svgImage(svg: Svg, width: number, height: number): Promise<string> {
  return new Promise((resolve) => svg.toDataURL((base64) => resolve(`data:image/png;base64,${base64}`), { width: width * 2, height: height * 2 }));
}
