import { defineBuiltInControls } from './controls';
import { defineElement } from './core/dom';
import { XStreamPlayer } from './player';
import './skins/default';

export { XStreamPlayer } from './player';
export { XSControl, defineControl, findPlayer } from './controls/base';
export { defineSkin, type SkinDefinition } from './skins/registry';
export { configure } from './core/global';
export { defaultLabels, type Labels } from './core/labels';
export { defaultIcons, type IconName } from './icons';
export { formatTime, spokenTime, spokenProgress } from './core/time';
export type { RecoveryOptions } from './core/recovery';
export type * from './types';

defineElement('xstream-player', XStreamPlayer);
defineBuiltInControls();
