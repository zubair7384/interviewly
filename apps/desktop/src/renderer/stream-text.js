// Smooth streaming text, like chat assistants: incoming text is buffered and revealed frame by frame
// at an easing rate (fast when far behind, steady near the end), each revealed piece fades in, and the
// DOM is only appended to, never rebuilt. Text is always inserted with textContent.

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class TextStreamer {
  /**
   * @param {HTMLElement} container
   * @param {{ structured?: boolean, minCharsPerFrame?: number, catchUp?: number, onFrame?: () => void }} [opts]
   *   structured: first line becomes a headline, lines starting with "-", "*" or "•" become bullets.
   */
  constructor(container, opts = {}) {
    this.el = container;
    this.structured = Boolean(opts.structured);
    this.minChars = opts.minCharsPerFrame ?? 1;
    this.catchUp = opts.catchUp ?? 0.14;
    this.onFrame = opts.onFrame ?? (() => {});
    this.reset();
  }

  /** Clear everything and stop any animation. */
  reset() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.target = '';
    this.shown = 0;
    this.finished = false;
    this.el.replaceChildren();
    this.block = null;      // current headline, paragraph or bullet element
    this.lineStart = true;  // at the start of a line, waiting to see whether it is a bullet
    this.lineBuf = '';
    this.lines = 0;
    this.list = null;
    this.caret = document.createElement('span');
    this.caret.className = 'caret';
    this.caret.setAttribute('aria-hidden', 'true');
  }

  /** Append streamed text. */
  push(text) {
    if (!text) return;
    this.target += text;
    this.finished = false;
    this.kick();
  }

  /** Replace the whole text; animates only the new tail if the old text is a prefix. */
  set(text) {
    const shownText = this.target.slice(0, this.shown);
    if (text.startsWith(shownText)) { this.target = text; this.kick(); return; }
    this.reset();
    this.push(text);
  }

  /** No more text is coming: reveal the rest promptly and hide the caret when done. */
  finish() {
    this.finished = true;
    this.kick();
  }

  kick() {
    if (reduceMotion()) { this.reveal(this.target.length - this.shown); this.afterFrame(); return; }
    if (!this.raf) this.raf = requestAnimationFrame(() => this.tick());
  }

  tick() {
    this.raf = 0;
    const backlog = this.target.length - this.shown;
    if (backlog > 0) {
      const rate = this.finished ? Math.max(4, Math.ceil(backlog * 0.3)) : Math.max(this.minChars, Math.ceil(backlog * this.catchUp));
      this.reveal(Math.min(backlog, rate));
    }
    this.afterFrame();
    if (this.target.length > this.shown) this.raf = requestAnimationFrame(() => this.tick());
  }

  afterFrame() {
    const done = this.finished && this.shown >= this.target.length;
    if (done) this.caret.remove();
    else if (this.block && this.caret.parentNode !== this.block) this.block.append(this.caret);
    this.onFrame();
  }

  reveal(n) {
    if (n <= 0) return;
    const chunk = this.target.slice(this.shown, this.shown + n);
    this.shown += n;
    let out = '';
    for (const ch of chunk) {
      if (!this.structured) { out += ch; continue; }
      if (ch === '\r') continue;
      if (ch === '\n') { if (out) { this.emit(out); out = ''; } this.lineStart = true; this.lineBuf = ''; continue; }
      if (this.lineStart) {
        this.lineBuf += ch;
        const t = this.lineBuf.trimStart();
        if (!t) continue;
        if (/^[-*•]\s/.test(t)) { this.openBlock('bullet'); this.lineStart = false; continue; }
        if (/^[-*•]$/.test(t)) continue; // wait for the next character to decide
        this.openBlock(this.lines === 0 ? 'headline' : 'para');
        this.lineStart = false;
        out += t.replace(/\*/g, '');
        continue;
      }
      if (ch !== '*') out += ch; // drop Markdown emphasis markers
    }
    if (out) this.emit(out);
  }

  openBlock(kind) {
    this.lines++;
    if (kind === 'bullet') {
      if (!this.list) { this.list = document.createElement('ul'); this.el.append(this.list); }
      this.block = document.createElement('li');
      this.list.append(this.block);
    } else {
      this.list = null;
      this.block = document.createElement('p');
      this.block.className = kind === 'headline' ? 'headline' : 'para';
      this.el.append(this.block);
    }
  }

  emit(text) {
    if (!this.block) {
      if (this.structured) this.openBlock(this.lines === 0 ? 'headline' : 'para');
      else { this.block = document.createElement('span'); this.el.append(this.block); }
    }
    const span = document.createElement('span');
    span.className = reduceMotion() ? 'tok' : 'tok fade';
    span.textContent = text;
    if (this.caret.parentNode === this.block) this.block.insertBefore(span, this.caret);
    else this.block.append(span);
  }
}
