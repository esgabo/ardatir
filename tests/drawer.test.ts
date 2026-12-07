import { describe, expect, it } from 'vitest';
import { closesDrawer, syncDrawer, type DrawerState } from '../src/drawer';

/** Run one layout change and say what happened: whether the sidebar is inert, and where focus went. */
function sync(wasInert: boolean, state: DrawerState) {
  const root = { inert: wasInert };
  const moved: string[] = [];
  syncDrawer({ root, focusInside: () => moved.push('inside'), focusOpener: () => moved.push('opener') }, state);
  return { inert: root.inert, moved };
}

describe('the phone drawer and the keyboard', () => {
  it('is inert while closed, so Tab never reaches its controls', () => {
    expect(sync(false, { phone: true, open: false, held: false })).toEqual({ inert: true, moved: [] });
  });

  it('is reachable when opened, and focus moves into it', () => {
    expect(sync(true, { phone: true, open: true, held: false })).toEqual({ inert: false, moved: ['inside'] });
  });

  it('leaves focus where it is when redrawn while open', () => {
    expect(sync(false, { phone: true, open: true, held: true })).toEqual({ inert: false, moved: [] });
  });

  it('hands focus back to the menu button when it closes on a control that had it', () => {
    expect(sync(false, { phone: true, open: false, held: true })).toEqual({ inert: true, moved: ['opener'] });
  });

  it('is never inert on a wide screen, where the sidebar is no drawer', () => {
    expect(sync(false, { phone: false, open: false, held: true })).toEqual({ inert: false, moved: [] });
    // A phone turned or a window widened past the breakpoint: reachable again, focus not taken.
    expect(sync(true, { phone: false, open: false, held: false })).toEqual({ inert: false, moved: [] });
  });
});

describe('a sidebar link that leads somewhere', () => {
  it('puts the phone drawer away when it is followed, and returns the link', () => {
    let onClick: (() => void) | undefined;
    const link = { addEventListener: (_: 'click', fn: () => void) => { onClick = fn; } };
    let open = true;
    expect(closesDrawer(link, () => { open = false; })).toBe(link);
    expect(open).toBe(true); // not before it is followed
    onClick!();
    expect(open).toBe(false);
  });
});
