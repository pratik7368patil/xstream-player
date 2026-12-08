import type { GlobalOptions } from '../types';

export const globalOptions: GlobalOptions = {
  hlsLoader: () => import('hls.js'),
  hlsWorkerPath: undefined,
};

export function configure(options: Partial<GlobalOptions>): void {
  Object.assign(globalOptions, options);
}
