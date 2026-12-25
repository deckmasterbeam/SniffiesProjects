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

/** Adds each stylesheet to the page in its own `<style>` element. */
export const injectStyles = (...sheets: string[]): void => {
  for (const css of sheets) {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
  }
};

/**
 * Fills one of the panel or popup's mount points with a section's markup.
 *
 * @param root Where to look for the mount point
 * @param id Id of the mount point
 * @param html The section's markup
 * @returns The mount point, ready to be wired up
 */
export const mountSection = (root: ParentNode, id: string, html: string): HTMLElement => {
  const section = qs(root, `#${id}`);
  section.innerHTML = html;
  return section;
};
