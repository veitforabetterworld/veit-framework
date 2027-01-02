import type Svg from 'react-native-svg';

/** Gezeichnetes SVG als PNG (`data:image/png;base64,…`) in seiner Größe auf dem Schirm. */
export function svgImage(svg: Svg, width: number, height: number): Promise<string> {
  const element = (svg as unknown as { elementRef: { current: SVGSVGElement } }).elementRef.current;
  const copy = element.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error('svg'));
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.src = url;
  });
}
