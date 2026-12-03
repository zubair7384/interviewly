// Uploaded file to plain text. The file type is decided from its first bytes, not its name or the
// browser's content type. PDF and Word files are parsed in a child process (scripts/extract-text.mjs)
// with 256 MB of memory and a 15-second limit. Originals are not stored: only the extracted text is
// kept (encrypted), which is all the assistant needs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export type FileKind = 'pdf' | 'docx' | 'text';

export class ExtractError extends Error { constructor(readonly status: 415 | 422, message: string) { super(message); } }

export function sniff(buf: Buffer): FileKind | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  // DOCX is a ZIP archive containing word/document.xml.
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf.includes(Buffer.from('word/'))) return 'docx';
  // Plain text: valid UTF-8 without NUL bytes.
  const sample = buf.subarray(0, 8192);
  if (!sample.includes(0) && Buffer.from(sample.toString('utf8'), 'utf8').equals(sample)) return 'text';
  return null;
}

function scriptPath() {
  // Works from src/documents (tests) and dist/documents (build).
  const p = path.join(__dirname, '..', '..', 'scripts', 'extract-text.mjs');
  if (!existsSync(p)) throw new Error(`Text extraction script missing at ${p}`);
  return p;
}

function runChild(kind: 'pdf' | 'docx', buf: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--max-old-space-size=256', scriptPath(), kind], { stdio: ['pipe', 'pipe', 'ignore'], env: {} });
    let out = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new ExtractError(422, 'Reading the file took too long. Try a simpler PDF or paste the text.')); }, 15_000);
    child.stdout.on('data', (d) => { out += d; if (out.length > 300_000) child.kill('SIGKILL'); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out.trim().split('\n').pop() || '{}');
        if (r.error) reject(new ExtractError(422, `Could not read this file (${r.error}).`));
        else resolve(String(r.text ?? ''));
      } catch {
        reject(new ExtractError(422, 'Could not read this file.'));
      }
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(buf);
  });
}

export async function extractText(buf: Buffer): Promise<{ kind: FileKind; text: string }> {
  if (buf.length > MAX_UPLOAD_BYTES) throw new ExtractError(422, 'The file is larger than 5 MB.');
  const kind = sniff(buf);
  if (!kind) throw new ExtractError(415, 'Upload a PDF, a Word file (.docx) or a text file.');
  const raw = kind === 'text' ? buf.toString('utf8') : await runChild(kind, buf);
  const text = raw.replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 40) throw new ExtractError(422, kind === 'pdf' ? 'No text found. A scanned PDF needs to be pasted as text for now.' : 'The file has almost no text.');
  return { kind, text: text.slice(0, 40_000) };
}
