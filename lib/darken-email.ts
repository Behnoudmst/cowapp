function isLight(color: string) {
  const [red, green, blue] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return red * 0.299 + green * 0.587 + blue * 0.114 >= 128;
}

function isVisible(color: string) {
  const alpha = color.match(/[\d.]+/g)?.[3];
  return alpha === undefined || Number(alpha) > 0.5;
}

/** Swaps light and dark but keeps the hue. White becomes the app's dark background. */
function flip(color: string, minLightness = 0) {
  return `oklab(from ${color} max(${minLightness}, calc(1 - 0.83 * l)) a calc(b - 0.015 * l))`;
}

/**
 * Turns light backgrounds dark and dark text light. Pictures, dark areas and the text on them stay as
 * designed. All colors are read before the first change, because children inherit from their parents.
 */
export function darkenEmail(body: HTMLElement, showImages: boolean) {
  const onLight = new Map<Element | null, boolean>();
  const changes: [HTMLElement, string, string][] = [];

  for (const element of [body, ...body.querySelectorAll<HTMLElement>("*")]) {
    const style = getComputedStyle(element);
    const background = style.backgroundColor;
    const picture = showImages ? style.backgroundImage !== "none" : /gradient|data:/.test(style.backgroundImage);
    const filled = isVisible(background);
    const light = !picture && (filled ? isLight(background) : (onLight.get(element.parentElement) ?? true));
    onLight.set(element, light);

    if (light && filled) changes.push([element, "background-color", flip(background)]);
    if (light && !isLight(style.color)) changes.push([element, "color", flip(style.color, 0.65)]);
    for (const side of ["top", "right", "bottom", "left"]) {
      const border = style.getPropertyValue(`border-${side}-color`);
      if (light && isLight(border)) changes.push([element, `border-${side}-color`, flip(border, 0.3)]);
    }
  }
  for (const [element, property, value] of changes) element.style.setProperty(property, value, "important");
}
