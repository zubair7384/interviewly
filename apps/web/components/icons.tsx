// Icon set from the milestone 3 prototype, as one hidden SVG sprite plus a small component.
export type IconName = 'mark' | 'eyeoff' | 'home' | 'mic' | 'doc' | 'clock' | 'gear' | 'check' | 'alert' | 'upload' | 'download' | 'flag' | 'chev' | 'card';

export function IconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="mark" viewBox="0 0 24 24"><g fill="#fff"><rect x="5.5" y="5.5" width="13" height="13" /><rect x="5.5" y="5.5" width="13" height="13" transform="rotate(45 12 12)" /></g><rect x="9.6" y="9.6" width="4.8" height="4.8" fill="#F3B62D" /></symbol>
        <symbol id="eyeoff" viewBox="0 0 24 24"><path d="M3 3l18 18" /><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c5 0 8.5 4.5 9.5 7a13 13 0 0 1-2.7 3.9M6.4 6.4C4.4 7.8 3 9.9 2.5 12c1 2.5 4.5 7 9.5 7a9.7 9.7 0 0 0 5.3-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></symbol>
        <symbol id="home" viewBox="0 0 24 24"><path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z" /></symbol>
        <symbol id="mic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></symbol>
        <symbol id="doc" viewBox="0 0 24 24"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></symbol>
        <symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></symbol>
        <symbol id="gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></symbol>
        <symbol id="check" viewBox="0 0 24 24"><path d="M5 12l5 5L20 7" /></symbol>
        <symbol id="alert" viewBox="0 0 24 24"><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17h.01" /></symbol>
        <symbol id="upload" viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></symbol>
        <symbol id="download" viewBox="0 0 24 24"><path d="M12 4v12M7 11l5 5 5-5M4 20h16" /></symbol>
        <symbol id="flag" viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></symbol>
        <symbol id="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></symbol>
        <symbol id="card" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /></symbol>
      </defs>
    </svg>
  );
}

export function Icon({ name, small }: { name: IconName; small?: boolean }) {
  return <svg className={small ? 'i i-sm' : 'i'} aria-hidden="true"><use href={`#${name}`} /></svg>;
}

export function Brand({ href = '/' }: { href?: string }) {
  return <a className="brand" href={href}><span className="mark"><svg aria-hidden="true"><use href="#mark" /></svg></span>Interviewly</a>;
}
