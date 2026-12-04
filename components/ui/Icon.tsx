// Icons: <IconSprite /> (once, in the layout) holds every shape; <Icon name="..." /> draws one.
// The shapes are in icon-defs.ts (generated from the prototype's sprite).
import { ICON_DEFS } from './icon-defs';

// One hidden <svg> with all symbols, rendered once in the layout.
export function IconSprite() {
  return (
    // inline size wins over the global `svg { width: 22px }` rule, which would push the page sideways
    <svg width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
      <defs dangerouslySetInnerHTML={{ __html: ICON_DEFS }} />
    </svg>
  );
}

// Decorative by default; pass a label when the icon is the only content.
export function Icon({ name, className, label }: { name: string; className?: string; label?: string }) {
  return (
    <svg className={className} aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      <use href={`#i-${name}`} />
    </svg>
  );
}
