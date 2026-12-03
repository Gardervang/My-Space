// How the player gives orders: right-click with a mouse, long-press on a touch screen.
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const rc = TOUCH ? 'long-press' : 'right-click';
export const RC = TOUCH ? 'Long-press' : 'Right-click';
