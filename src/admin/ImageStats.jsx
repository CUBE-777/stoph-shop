import { useSettings } from '../context/SettingsContext.jsx';
import { formatBytes } from '../lib/imagePlan.js';

// Compression result under a new photo: progress while processing, then "original → final (−x%)".
export default function ImageStats({ im, compact = false }) {
  const { t } = useSettings();
  if (im.processing) {
    return (
      <div className="img-proc" role="status">
        <progress max="100" value={Math.round((im.progress || 0) * 100)} aria-label={t('admin.img.processing')} />
        {!compact && <small>{t('admin.img.processing')}</small>}
      </div>
    );
  }
  const s = im.stats;
  if (!s) return null;
  const sizes = `${formatBytes(s.originalSize)} → ${formatBytes(s.finalSize)}${s.savedPercent > 0 ? ` (−${s.savedPercent}%)` : ''}`;
  if (compact) return <div className="img-stats"><small dir="ltr" title={sizes}>{s.savedPercent > 0 ? `−${s.savedPercent}%` : formatBytes(s.finalSize)}</small></div>;
  const note = s.kept === 'already' ? t('admin.img.already') : s.kept === 'original' ? t('admin.img.keptOriginal') : null;
  return (
    <div className="img-stats">
      <small dir="ltr"><strong>{sizes}</strong></small>
      {s.width > 0 && <small dir="ltr" className="muted">{s.width}×{s.height}</small>}
      {note && <small className="muted">{note}</small>}
      {s.overTarget && <small className="img-warn">{t('admin.img.large')}</small>}
    </div>
  );
}
