/**
 * Finds an element that the caller markup guarantees is there.
 * A miss is a contract problem!
 *
 * @param root The element or document to search
 * @param selector A CSS selector for the element
 * @returns The first match, typed as `T` (an `HTMLElement` unless told otherwise)
 */
export const qs = <T extends Element = HTMLElement>(root: ParentNode, selector: string): T =>
  root.querySelector<T>(selector)!;

/**
 * Runs `start` now if the page already has a body, otherwise once the document has loaded.
 *
 * @param start What to run once `document.body` exists
 * @returns Function that cancels a `start` still waiting for the document
 */
export const whenBodyReady = (start: () => void): (() => void) => {
  if (document.body) {
    start();
    return () => {};
  }
  document.addEventListener("DOMContentLoaded", start, { once: true });
  return () => document.removeEventListener("DOMContentLoaded", start);
};
