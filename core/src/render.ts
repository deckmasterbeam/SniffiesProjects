import { lookupId } from "@core/ids.js";
import { STRINGS } from "@core/strings.js";

const lookup = (path: string): string => {
  let node: unknown = STRINGS;
  for (const key of path.split(".")) {
    node = (node as Record<string, unknown> | undefined)?.[key];
  }
  if (typeof node !== "string") {
    throw new Error(`Unknown string key: ${path}`);
  }
  return node;
};

/**
 * Replaces each `{{path.to.key}}` in an HTML template with its entry in `STRINGS`, and each
 * `{{ids.name}}` with its entry in `IDS`.
 */
export const render = (html: string): string =>
  html.replace(/\{\{([\w.]+)\}\}/g, (_, path: string) =>
    path.startsWith("ids.") ? lookupId(path.slice(4)) : lookup(path),
  );

/** Replaces each `#__name__` selector in a stylesheet with `#` and that id. */
export const renderCss = (css: string): string =>
  css.replace(/#__([a-zA-Z]+)__/g, (_, name: string) => `#${lookupId(name)}`);
