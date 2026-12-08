// Helpers that keep modules importable outside a browser (server rendering, unit tests).

export const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

/** HTMLElement in browsers, an empty class elsewhere, so `class X extends Base` never throws on import. */
export const HTMLElementBase: typeof HTMLElement =
  typeof HTMLElement === 'undefined' ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

export function defineElement(name: string, constructor: CustomElementConstructor): void {
  if (typeof customElements === 'undefined' || customElements.get(name)) return;
  customElements.define(name, constructor);
}

/** Sets an attribute only when the value differs. `null` removes it. */
export function setAttr(el: Element, name: string, value: string | null): void {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value);
  }
}

const sheetCache = new Map<string, CSSStyleSheet>();

/** A constructable stylesheet, shared between all instances that use the same CSS. */
export function sheet(css: string): CSSStyleSheet {
  let result = sheetCache.get(css);
  if (!result) {
    result = new CSSStyleSheet();
    result.replaceSync(css);
    sheetCache.set(css, result);
  }
  return result;
}
