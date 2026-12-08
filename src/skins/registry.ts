import { isBrowser, sheet } from '../core/dom';
import { defaultIcons, type IconName } from '../icons';

export interface SkinDefinition {
  /** Name of a skin to start from. Only what differs needs to be given. */
  extends?: string;
  /** Trusted developer HTML. Replaces the parent's layout. */
  layout?: string;
  /** CSS added after the parent's styles. */
  styles?: string;
  icons?: Partial<Record<IconName, string>>;
}

export interface ResolvedSkin {
  name: string;
  layout: string;
  styles: string[];
  icons: Record<IconName, string>;
}

const skins = new Map<string, SkinDefinition>();
const resolvedCache = new Map<string, ResolvedSkin | null>();

export const SKIN_DEFINED_EVENT = 'xs-skindefined';

export function defineSkin(name: string, definition: SkinDefinition): void {
  if (name === 'none') throw new Error('"none" is reserved');
  skins.set(name, definition);
  resolvedCache.clear();
  if (isBrowser) document.dispatchEvent(new CustomEvent(SKIN_DEFINED_EVENT, { detail: { name } }));
}

export function hasSkin(name: string): boolean {
  return skins.has(name);
}

/** Merges a skin with its `extends` chain. Null if the skin (or a parent) is not defined. */
export function resolveSkin(name: string): ResolvedSkin | null {
  if (resolvedCache.has(name)) return resolvedCache.get(name) ?? null;
  const chain: SkinDefinition[] = [];
  const seen = new Set<string>();
  let current: string | undefined = name;
  while (current !== undefined) {
    if (seen.has(current)) throw new Error(`Skin "${name}" extends itself`);
    seen.add(current);
    const definition = skins.get(current);
    if (!definition) {
      resolvedCache.set(name, null);
      return null;
    }
    chain.unshift(definition);
    current = definition.extends;
  }
  const resolved: ResolvedSkin = { name, layout: '', styles: [], icons: { ...defaultIcons } };
  for (const definition of chain) {
    if (definition.layout !== undefined) resolved.layout = definition.layout;
    if (definition.styles) resolved.styles.push(definition.styles);
    Object.assign(resolved.icons, definition.icons);
  }
  resolvedCache.set(name, resolved);
  return resolved;
}

export function skinSheets(skin: ResolvedSkin): CSSStyleSheet[] {
  return skin.styles.map(sheet);
}
