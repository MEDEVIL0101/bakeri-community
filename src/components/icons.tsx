import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = ({ size = 20, ...p }: P) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p,
});

export const IHome = (p: P) => <svg {...base(p)}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h5v-6h4v6h5V9.5" /></svg>;
export const IFlame = (p: P) => <svg {...base(p)}><path d="M12 21c-4 0-7-2.7-7-6.6 0-3.1 2-5.2 3.6-7 .4 1.8 1.4 3 2.6 3.4C11 7.5 12.6 5 15 3c-.3 2.6.7 4.5 2 6.1 1.2 1.5 2 3 2 5.3 0 3.9-3 6.6-7 6.6Z" /></svg>;
export const ISpark = (p: P) => <svg {...base(p)}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" /></svg>;
export const ITrophy = (p: P) => <svg {...base(p)}><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M16 5h3a3 3 0 0 1-3 4M8 5H5a3 3 0 0 0 3 4M12 13v4M8 20h8" /></svg>;
export const ICompass = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" /></svg>;
export const IPlus = (p: P) => <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>;
export const ISearch = (p: P) => <svg {...base(p)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
export const IMenu = (p: P) => <svg {...base(p)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
export const IClose = (p: P) => <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>;
export const IUp = (p: P) => <svg {...base(p)}><path d="M12 4 5 12h4.5v8h5v-8H19L12 4Z" /></svg>;
export const IDown = (p: P) => <svg {...base(p)}><path d="M12 20 5 12h4.5V4h5v8H19l-7 8Z" /></svg>;
export const IComment = (p: P) => <svg {...base(p)}><path d="M4 12a8 8 0 1 1 3.3 6.5L4 20l1.2-3.5A8 8 0 0 1 4 12Z" /></svg>;
export const IShare = (p: P) => <svg {...base(p)}><path d="M14 5l6 6-6 6" /><path d="M20 11H11a7 7 0 0 0-7 7" /></svg>;
export const IDots = (p: P) => <svg {...base(p)}><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></svg>;
export const IChevron = (p: P) => <svg {...base(p)}><path d="m6 9 6 6 6-6" /></svg>;
export const IImage = (p: P) => <svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></svg>;
export const IStore = (p: P) => <svg {...base(p)}><path d="M4 9 5.5 4h13L20 9M4 9h16M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5 11v9h14v-9" /><path d="M10 20v-5h4v5" /></svg>;
export const IBack = (p: P) => <svg {...base(p)}><path d="M15 6l-6 6 6 6" /></svg>;
export const IUser = (p: P) => <svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
export const IInbox = (p: P) => <svg {...base(p)}><path d="M4 13.5 6.2 5.6A2 2 0 0 1 8.1 4h7.8a2 2 0 0 1 1.9 1.6L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.5Z" /><path d="M4 13.5h4.5l1.2 2h4.6l1.2-2H20" /></svg>;
export const ISend = (p: P) => <svg {...base(p)}><path d="M4 12 20 4l-6 16-2.5-6.5L4 12Z" /><path d="m11.5 13.5 4-4" /></svg>;
export const IMail = (p: P) => <svg {...base(p)}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>;
export const IGlobe = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></svg>;
export const ICake = (p: P) => <svg {...base(p)}><path d="M4 20h16M5 20v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7" /><path d="M5 15c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 11V8M12 5.5v.01" /></svg>;
export const IBook = (p: P) => <svg {...base(p)}><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7h6" /></svg>;
export const IChat = (p: P) => <svg {...base(p)}><path d="M12 3.5c4.7 0 8.5 3.4 8.5 7.6s-3.8 7.6-8.5 7.6c-1 0-2-.2-2.9-.5L4.5 20l1.1-3.6C4.3 15 3.5 13.1 3.5 11.1c0-4.2 3.8-7.6 8.5-7.6Z" /><path d="M8.5 11.2h.01M12 11.2h.01M15.5 11.2h.01" strokeWidth="2.6" /></svg>;
export const IBell = (p: P) => <svg {...base(p)}><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15l1.5-2Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg>;
export const IShield = (p: P) => <svg {...base(p)}><path d="M12 3 5 5.8v5.4c0 4.4 2.9 8.2 7 9.8 4.1-1.6 7-5.4 7-9.8V5.8L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>;
