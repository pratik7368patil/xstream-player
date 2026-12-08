// Template types for Vue 3: import type {} from 'xstream-player/vue';
// Also tell Vue's compiler the tag is a custom element:
//   vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'xstream-player' } } })
import type { DefineComponent } from 'vue';
import type { PlayerConfig, XSEventMap } from 'xstream-player';

type XSEmits = {
  [K in keyof XSEventMap as `on${Capitalize<K>}`]?: (event: XSEventMap[K]) => void;
};

export interface XStreamPlayerAttributes extends XSEmits {
  src?: string;
  type?: string;
  poster?: string;
  skin?: string;
  engine?: 'auto' | 'hls' | 'native';
  keyboard?: 'focus' | 'off';
  label?: string;
  preload?: 'none' | 'metadata' | 'auto';
  crossorigin?: 'anonymous' | 'use-credentials' | '';
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  /** Pass with `:config.prop` (or `.config`) so Vue sets the property, not an attribute. */
  config?: PlayerConfig;
}

declare module 'vue' {
  interface GlobalComponents {
    'xstream-player': DefineComponent<XStreamPlayerAttributes>;
  }
}
