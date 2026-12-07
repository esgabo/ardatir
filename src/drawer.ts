// The phone drawer and the keyboard (docs/DESIGN.md §3.3). A closed drawer is only moved off
// screen, so it is also made `inert`: otherwise Tab goes into controls nobody can see.

export interface Drawer {
  root: { inert: boolean };
  /** Put focus on a control inside the drawer. */
  focusInside(): void;
  /** Put focus on the button that opens it. */
  focusOpener(): void;
}

export interface DrawerState {
  /** Narrow enough that the sidebar is a drawer; wider, it is always on screen. */
  phone: boolean;
  open: boolean;
  /** Focus was in the sidebar before this change. */
  held: boolean;
}

export function syncDrawer(drawer: Drawer, { phone, open, held }: DrawerState): void {
  const was = drawer.root.inert;
  const shut = phone && !open;
  drawer.root.inert = shut;
  if (shut && held) drawer.focusOpener();
  else if (was && phone && open) drawer.focusInside();
}

/**
 * A sidebar link that leads somewhere: the route changes on its own, so the phone drawer has to be
 * put away or it stays over the page the link opened. Every such link goes through here.
 */
export function closesDrawer<T extends { addEventListener(type: 'click', fn: () => void): void }>(link: T, close: () => void): T {
  link.addEventListener('click', close);
  return link;
}
