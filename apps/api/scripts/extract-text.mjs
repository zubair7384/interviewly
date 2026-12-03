// Text extraction for uploaded resumes, run in a separate process with a memory cap and a timeout by
// apps/api/src/documents/extract.ts, so a malformed or hostile file cannot crash or stall the API.
// Input: the file bytes on stdin and the kind ("pdf" or "docx") as the first argument.
// Output: one JSON line on stdout, {"text": "..."} or {"error": "..."}.
const kind = process.argv[2];
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const buf = Buffer.concat(chunks);

const MAX_CHARS = 60_000;
try {
  let text = '';
  if (kind === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    if (pdf.numPages > 20) throw new Error('The PDF has more than 20 pages.');
    const res = await extractText(pdf, { mergePages: true });
    text = Array.isArray(res.text) ? res.text.join('\n') : res.text;
  } else if (kind === 'docx') {
    const mammoth = (await import('mammoth')).default;
    const res = await mammoth.extractRawText({ buffer: buf });
    text = res.value;
  } else {
    throw new Error(`Unsupported kind ${kind}`);
  }
  process.stdout.write(JSON.stringify({ text: text.slice(0, MAX_CHARS) }) + '\n');
} catch (e) {
  process.stdout.write(JSON.stringify({ error: String(e?.message ?? e).slice(0, 200) }) + '\n');
}
