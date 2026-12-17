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
