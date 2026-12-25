/**
 * Builds a button
 *
 * @param className - CSS class for the button, or "" for none.
 * @param text - Label shown on the button.
 * @param onClick - Run with the click event each time the button is clicked.
 * @returns The new button, not yet added to the page.
 */
export const makeButton = (
  className: string,
  text: string,
  onClick: (event: MouseEvent) => void,
): HTMLButtonElement => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
};
