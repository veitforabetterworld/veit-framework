export declare function mapAssetFiles(): Record<string, string>;
export declare function copyMapAssets(target: string): void;
export declare function veitMapAssets(): {
  name: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  configureServer(server: any): void;
  generateBundle(this: { emitFile(file: { type: 'asset'; fileName: string; source: Uint8Array }): string }): void;
};
