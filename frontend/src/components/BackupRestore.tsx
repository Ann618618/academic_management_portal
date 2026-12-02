import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';

type Snapshot = {
  name: string;
  reason: 'startup' | 'auto' | 'manual' | 'pre-restore';
  size: number;
  createdAt: string;
  integrity: string;
  foreignKeys: number;
};

type Policy = {
  enabled: boolean;
  dailyAt: string;
  directory: string;
  keep: Record<string, number>;
  nextRunAt: string | null;
};

const API = import.meta.env.VITE_API_PATH;

const REASON_LABEL: Record<string, string> = {
  auto: 'Scheduled',
  manual: 'Manual',
  startup: 'Server start',
  'pre-restore': 'Before restore',
};

const REASON_COLOR: Record<string, 'default' | 'primary' | 'success' | 'warning'> = {
  auto: 'primary',
  manual: 'success',
  startup: 'default',
  'pre-restore': 'warning',
};

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function when(value: string) {
  const date = new Date(value);
  return date.toLocaleString();
}

async function call(path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, { credentials: 'include', ...init });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status}).`);
  return data;
}

export default function BackupRestore({ user }: { user: any }) {
  const isStaff = user?.UserType === 'Staff';
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [target, setTarget] = useState<Snapshot | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Snapshot | null>(null);
  const [result, setResult] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, rules] = await Promise.all([call('/backup'), call('/backup/policy')]);
      setSnapshots(list.snapshots ?? []);
      setPolicy(rules.policy ?? null);
    } catch (e: any) {
      setError(e.message || 'Unable to load backups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const createSnapshot = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const data = await call('/backup', { method: 'POST' });
      setNotice(`Snapshot saved: ${data.snapshot?.name ?? ''}`);
      await load();
    } catch (e: any) {
      setError(e.message || 'Unable to create a snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!target) return;
    setBusy(true); setError(''); setNotice(''); setResult(null);
    try {
      const data = await call(`/backup/${encodeURIComponent(target.name)}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText }),
      });
      setResult(data.result ?? null);
      setNotice(data.message || 'Restore finished.');
      setTarget(null);
      setConfirmText('');
      await load();
    } catch (e: any) {
      setError(e.message || 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removeTarget) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await call(`/backup/${encodeURIComponent(removeTarget.name)}`, { method: 'DELETE' });
      setNotice('Snapshot deleted.');
      setRemoveTarget(null);
      await load();
    } catch (e: any) {
      setError(e.message || 'Unable to delete the snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const download = async (snapshot: Snapshot) => {
    try {
      const response = await fetch(`${API}/backup/${encodeURIComponent(snapshot.name)}/download`, { credentials: 'include' });
      if (!response.ok) throw new Error('Download failed.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = snapshot.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e.message || 'Download failed.');
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', maxWidth: 1040, mx: 'auto', py: 3 }}>
      <Stack direction="row" sx={{ mb: 2, alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 600 }}>Backup &amp; Restore</Typography>
          <Typography variant="body2" color="text.secondary">
            The whole database is copied to a single file. Restoring puts every table back to the selected snapshot.
          </Typography>
        </Box>
        <Button variant="contained" onClick={createSnapshot} disabled={busy || !isStaff}>
          Back up now
        </Button>
      </Stack>

      {policy && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Box>
              <Typography variant="caption" color="text.secondary">Scheduled backup</Typography>
              <Typography variant="body2">
                {policy.enabled ? `Every day at ${policy.dailyAt}` : 'Disabled'}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Next run</Typography>
              <Typography variant="body2">
                {policy.nextRunAt ? when(policy.nextRunAt) : 'Not scheduled'}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Retention</Typography>
              <Typography variant="body2">
                {policy.keep?.auto ?? 0} scheduled, {policy.keep?.manual ?? 0} manual
              </Typography>
            </Box>
          </Stack>
        </Paper>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

      {result && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>Restore report</Typography>
          <Typography variant="body2">
            Tables restored: {result.tables?.length ?? 0}. Rows: {Object.entries(result.counts ?? {})
              .map(([table, total]) => `${table} ${total}`)
              .join(', ')}
          </Typography>
          <Typography variant="body2">
            Safety snapshot taken beforehand: {result.safetySnapshot}
          </Typography>
          {result.skippedTables?.length > 0 && (
            <Typography variant="body2">
              Left untouched because the snapshot has no such table: {result.skippedTables.join(', ')}
            </Typography>
          )}
        </Alert>
      )}

      <Paper variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Taken</TableCell>
              <TableCell>Type</TableCell>
              <TableCell align="right">Size</TableCell>
              <TableCell>Health</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {snapshots.map(snapshot => (
              <TableRow key={snapshot.name} hover>
                <TableCell>
                  <Typography variant="body2">{when(snapshot.createdAt)}</Typography>
                  <Typography variant="caption" color="text.secondary">{snapshot.name}</Typography>
                </TableCell>
                <TableCell>
                  <Chip size="small" label={REASON_LABEL[snapshot.reason] ?? snapshot.reason}
                    color={REASON_COLOR[snapshot.reason] ?? 'default'} variant="outlined" />
                </TableCell>
                <TableCell align="right">{size(snapshot.size)}</TableCell>
                <TableCell>
                  {snapshot.integrity === 'ok' && snapshot.foreignKeys === 0
                    ? <Chip size="small" label="Verified" color="success" variant="outlined" />
                    : <Chip size="small" label="Damaged" color="error" variant="outlined" />}
                </TableCell>
                <TableCell align="right">
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                    <Button size="small" onClick={() => download(snapshot)}>Download</Button>
                    <Button size="small" onClick={() => setRemoveTarget(snapshot)}>Delete</Button>
                    <Button size="small" color="warning" variant="outlined"
                      onClick={() => { setTarget(snapshot); setConfirmText(''); setResult(null); }}>
                      Restore
                    </Button>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
            {snapshots.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                  <Typography variant="body2" color="text.secondary">No snapshots yet.</Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Paper>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Stored in {policy?.directory}
      </Typography>

      <Dialog open={!!target} onClose={() => setTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Restore this snapshot?</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            Every table will be replaced with the contents of this snapshot. Anything saved
            after {target ? when(target.createdAt) : ''} will be lost. A safety snapshot of the
            current database is taken automatically first.
          </Alert>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Type <strong>RESTORE</strong> to confirm.
          </Typography>
          <TextField fullWidth size="small" value={confirmText} onChange={e => setConfirmText(e.target.value)}
            placeholder="RESTORE" autoFocus />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTarget(null)} disabled={busy}>Cancel</Button>
          <Button color="warning" variant="contained" onClick={restore}
            disabled={busy || confirmText !== 'RESTORE'}>
            {busy ? 'Restoring...' : 'Restore'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!removeTarget} onClose={() => setRemoveTarget(null)}>
        <DialogTitle>Delete snapshot?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {removeTarget?.name} will be removed from disk. This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveTarget(null)} disabled={busy}>Cancel</Button>
          <Button color="error" variant="contained" onClick={remove} disabled={busy}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
