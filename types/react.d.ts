// JSX types for React 19: import type {} from 'xstream-player/react';
// React 19 sets unknown props on custom elements as properties when the element has them
// (so `config={{...}}` works) and adds `on<event-name>` props as event listeners.
import type { HTMLAttributes, Ref } from 'react';
import type { PlayerConfig, XSEventMap, XStreamPlayer } from 'xstream-player';

type XSEventProps = {
  [K in keyof XSEventMap as `on${K}`]?: (event: XSEventMap[K]) => void;
};

export interface XStreamPlayerProps extends HTMLAttributes<XStreamPlayer>, XSEventProps {
  ref?: Ref<XStreamPlayer>;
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
  config?: PlayerConfig;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'xstream-player': XStreamPlayerProps;
    }
  }
}
