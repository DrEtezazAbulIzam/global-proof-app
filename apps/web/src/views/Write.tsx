import Serial from '../components/Serial';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Card, CardContent, CircularProgress, Container, Divider, Stack, TextField, Typography, alpha } from '@mui/material';
import EditNoteIcon from '@mui/icons-material/EditNoteRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import { categoryOf, type DocText, type Finding } from '@global-proof/core';
import PageHeader from '../components/PageHeader';
import ErrorMark, { suggestionText } from '../components/ErrorMark';
import { runCheck } from '../engine';
import { useI18n } from '../i18n';
import { load, save } from '../storage';
import { typeColor, FS } from '../theme';

/** Plain text as a one-page document, so the same checks run on it. */
function textDoc(text: string): DocText {
  const lines = new Int32Array(text.length * 2);
  let line = 1;
  for (let i = 0; i < text.length; i++) { lines[2 * i] = 1; lines[2 * i + 1] = line; if (text[i] === '\n') line++; }
  return { text, boxes: new Array(text.length).fill(null), lines, pages: 1, pageSizes: [{ width: 595, height: 842 }],
    words: (text.match(/[A-Za-z]+/g) ?? []).length };
}

/** Live checking: levels 1 and 2 run on the device as the text is typed. */
export default function Write() {
  const { c, f, msg } = useI18n();
  const [text, setText] = useState<string>(() => load('draft', ''));
  const [findings, setFindings] = useState<Finding[]>([]);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<string | null>(null); // the text the shown results belong to
  const run = useRef(0);

  useEffect(() => {
    save('draft', text);
    if (!text.trim()) { setFindings([]); setChecked(text); return; }
    const id = ++run.current;
    setBusy(true);
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await runCheck(textDoc(text), {
          dialect: load('dialect', 'us'), levels: [1, 2], domains: load('medical', true) ? ['medical'] : [], dictionary: load<string[]>('dictionary', []), live: true,
        }, () => {});
        if (id === run.current) { setFindings(res.sort((a, b) => a.start - b.start)); setChecked(text); }
      } finally { if (id === run.current) setBusy(false); }
    }, 700);
    return () => clearTimeout(t);
  }, [text]);

  const apply = (fi: Finding) => {
    const s = fi.suggestions[0];
    if (s === undefined) return;
    setText((t) => t.slice(0, fi.start) + s + t.slice(fi.end));
  };

  // the text with every error marked
  const marked: React.ReactNode[] = [];
  let last = 0;
  findings.forEach((fi) => {
    if (fi.start < last) return;
    marked.push(text.slice(last, fi.start));
    marked.push(<ErrorMark key={fi.id} text={text.slice(fi.start, fi.end) || ' '} color={typeColor(categoryOf(fi))} />);
    last = fi.end;
  });
  marked.push(text.slice(last));

  return (
    <Container maxWidth="md" sx={{ py: { xs: 2.5, md: 4 } }} className="tq-page">
      <PageHeader icon={<EditNoteIcon />} title={c.app.writeTitle} />
      <Card className="tq-accent" sx={{ mb: 2 }}>
        <CardContent>
          <TextField fullWidth multiline minRows={7} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="The trainee recieve feedback after every session." slotProps={{ htmlInput: { dir: 'ltr', 'data-testid': 'write-input', spellCheck: false } }} />
          {text.trim() && (
            <Box dir="ltr" sx={{ mt: 2, p: { xs: 1.5, sm: 2 }, borderRadius: '14px', border: '1.5px solid', borderColor: (t: import('@mui/material').Theme) => (t.palette.mode === 'dark' ? 'rgba(255,255,255,.16)' : '#B8A3CF'),  bgcolor: (t) => alpha(t.palette.primary.main, 0.04), whiteSpace: 'pre-wrap', lineHeight: 2, textAlign: 'start', fontSize: FS.body }}>
              {marked}
            </Box>
          )}
        </CardContent>
      </Card>

      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1, px: 0.5 }}>
        <Typography sx={{ fontWeight: 800, flex: 1 }} data-testid="write-count">
          {text.trim() && checked !== null ? (findings.length ? f(c.app.findings, { n: findings.length }) : checked === text && !busy ? c.app.noErrorsText : '') : ''}
        </Typography>
        {busy && <CircularProgress size={18} />}
      </Stack>
      {findings.length > 0 && (
        <Card>
          {findings.map((fi, i) => (
            <Box key={fi.id}>
              {i > 0 && <Divider />}
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', p: { xs: 1.5, sm: 1.8 } }}>
                <Serial n={i + 1} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="caption" sx={{ color: typeColor(categoryOf(fi)), fontWeight: 800, display: 'block' }}>{c.cat[categoryOf(fi)]}</Typography>
                  <Typography sx={{ fontSize: FS.text }}>{msg(fi.code, fi.params)}</Typography>
                </Box>
                {fi.suggestions[0] !== undefined && (
                  <Button size="small" variant="contained" color="secondary" startIcon={<CheckIcon />} onClick={() => apply(fi)} data-testid="apply">
                    <span dir="ltr">{suggestionText(fi.problem, fi.suggestions[0], c.app)}</span>
                  </Button>
                )}
              </Stack>
            </Box>
          ))}
        </Card>
      )}
    </Container>
  );
}
