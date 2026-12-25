import { useState, type ReactNode } from 'react';
import { Box, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, ToggleButton, ToggleButtonGroup } from '@mui/material';
import CardsIcon from '@mui/icons-material/ViewAgendaRounded';
import TableIcon from '@mui/icons-material/TableRowsRounded';

export interface Column<T> {
  key: string;
  label: string;
  /** value to sort by; columns without it cannot be sorted */
  sort?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  width?: number | string;
  nowrap?: boolean;
}

/**
 * A numbered, sortable table (the same in the app and the dashboard). The number column follows the order shown;
 * a click on a column title sorts by it, a second click reverses. `stripe` colours the start edge of each row.
 */
export function DataTable<T>({ rows, columns, rowKey, stripe, testid }: {
  rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; stripe?: (row: T) => string; testid?: string;
}) {
  const [by, setBy] = useState<string | null>(null);
  const [asc, setAsc] = useState(true);
  const col = columns.find((c) => c.key === by);
  const shown = col?.sort
    ? [...rows].sort((a, b) => {
      const x = col.sort!(a), y = col.sort!(b);
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return asc ? d : -d;
    })
    : rows;
  return (
    <TableContainer component={Paper} variant="outlined" data-testid={testid}
      sx={{ borderRadius: '16px', borderColor: 'rgba(112,62,152,0.35)', overflowX: 'auto' }}>
      <Table size="small" sx={{ minWidth: 640 }}>
        <TableHead>
          <TableRow sx={{ bgcolor: '#F3EDF8' }}>
            <TableCell sx={{ fontWeight: 800, width: 48 }}>#</TableCell>
            {columns.map((c) => (
              <TableCell key={c.key} sx={{ fontWeight: 800, whiteSpace: 'nowrap', width: c.width }}>
                {c.sort
                  ? <TableSortLabel active={by === c.key} direction={by === c.key && !asc ? 'desc' : 'asc'}
                    onClick={() => { if (by === c.key) setAsc((v) => !v); else { setBy(c.key); setAsc(true); } }}>{c.label}</TableSortLabel>
                  : c.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {shown.map((r, i) => (
            <TableRow key={rowKey(r)} hover data-testid="table-row"
              sx={{ '& td': { borderBottomColor: 'rgba(112,62,152,0.15)' }, '&:nth-of-type(even)': { bgcolor: '#FBF9FD' } }}>
              <TableCell sx={{ borderInlineStart: stripe ? `5px solid ${stripe(r)}` : undefined, fontWeight: 800, color: 'primary.main' }}
                data-testid="row-number">{i + 1}</TableCell>
              {columns.map((c) => <TableCell key={c.key} sx={{ whiteSpace: c.nowrap ? 'nowrap' : undefined }}>{c.render(r)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** Cards or table, remembered per list on this device. */
export function useView(name: string): ['cards' | 'table', (v: 'cards' | 'table') => void] {
  const key = `globalproof:view:${name}`;
  const [v, setV] = useState<'cards' | 'table'>(() => { try { return localStorage.getItem(key) === 'table' ? 'table' : 'cards'; } catch { return 'cards'; } });
  return [v, (x) => { setV(x); try { localStorage.setItem(key, x); } catch { /* private mode */ } }];
}

export function ViewToggle({ value, onChange, labels }: { value: 'cards' | 'table'; onChange: (v: 'cards' | 'table') => void; labels: { cards: string; table: string } }) {
  return (
    <Box>
      <ToggleButtonGroup size="small" exclusive value={value} onChange={(_, v) => v && onChange(v)}
        sx={{ bgcolor: '#fff', borderRadius: '12px',
          '& .MuiToggleButton-root': { gap: 0.75, px: 1.75, fontWeight: 700, fontSize: '1rem', color: '#2D1B3D', opacity: 1, bgcolor: '#fff',
            borderColor: 'rgba(112,62,152,0.45)', textTransform: 'none', fontFamily: 'inherit' },
          '& .MuiToggleButton-root.Mui-selected': { bgcolor: '#703E98', color: '#fff' },
          '& .MuiToggleButton-root.Mui-selected:hover': { bgcolor: '#5E3282' } }}>
        <ToggleButton value="cards" data-testid="view-cards"><CardsIcon fontSize="small" />{labels.cards}</ToggleButton>
        <ToggleButton value="table" data-testid="view-table"><TableIcon fontSize="small" />{labels.table}</ToggleButton>
      </ToggleButtonGroup>
    </Box>
  );
}
