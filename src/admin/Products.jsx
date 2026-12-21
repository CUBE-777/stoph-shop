import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { Async, Field } from '../components/ui.jsx';
import { IconPipette } from '../components/Icons.jsx';
import ColorPickerDialog from './ColorPicker.jsx';
import ColorsEditor from './ColorsEditor.jsx';
import ImageStats from './ImageStats.jsx';
import SizeGuideEditor from './SizeGuideEditor.jsx';
import { fromRows, normalizeGuide, toRows } from '../lib/sizeGuide.js';
import ImageFrameDialog from './ImageFrame.jsx';
import FitImage from '../components/FitImage.jsx';
import { isDefaultFrame, normFrame } from '../lib/framing.js';
import { optimizeImage } from '../lib/image.js';
import { IMAGE_MAX_INPUT_BYTES, classifyImageType } from '../lib/imagePlan.js';
import { filterProducts, productAttention } from '../lib/adminStats.js';
import { cssColor, nearestColorName } from '../lib/color.js';
import { optKey } from '../lib/variants.js';
import { addColorGroup, autoLabels, canGroup, groupVariants, matrixProblem, removedIds, setGroupColor } from '../lib/variantGroups.js';
import { errorKey, imageUrl } from '../lib/supabase.js';
import { productAvailability } from '../lib/shop.js';
import { useAdmin } from './context.js';
import { ALLOWED_IMAGES, adminCategories, adminProduct, adminProducts, deleteProduct, saveProduct, setProductFlags } from '../services/admin.js';

export function ProductList() {
  const { t, loc, money } = useSettings();
  const { can } = useAdmin();
  const state = useAsync(adminProducts, []);
  const [q, setQ] = useState('');
  const [chip, setChip] = useState('all');
  const [pending, setPending] = useState(null);   // product id being toggled
  const [err, setErr] = useState(null);
  const remove = async (p) => {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try { await deleteProduct(p.id); state.reload(); } catch (e) { window.alert(t(errorKey(e))); }
  };
  const toggle = async (p, patch) => {
    setPending(p.id); setErr(null);
    try { await setProductFlags(p.id, patch); state.reload(); } catch (e) { setErr(t(errorKey(e))); } finally { setPending(null); }
  };
  const all = state.data || [];
  const att = useMemo(() => productAttention(all), [all]);
  const shown = useMemo(() => filterProducts(all, { q, state: chip }), [all, q, chip]);
  const chips = [['all', all.length], ['published', all.filter((p) => p.is_published).length], ['hidden', all.filter((p) => !p.is_published).length], ['soldout', att.soldOut.length], ['partial', att.partial.length]];
  const soldSet = new Set(att.soldOut); const partSet = new Set(att.partial);
  const filtering = q.trim() !== '' || chip !== 'all';
  return (
    <>
      <div className="row"><h1>{t('admin.nav.products')}</h1>{can('products.create') && <Link className="btn btn-primary" to="/admin/products/new">{t('admin.products.new')}</Link>}</div>
      {all.length > 0 && (
        <div className="orders-filters" role="search">
          <div className="orders-search">
            <input type="search" aria-label={t('admin.prod.search')} placeholder={t('admin.prod.search')} autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} />
          </div>
          <div className="chips" role="group" aria-label={t('admin.orders.filter')}>
            {chips.map(([k, n]) => <button type="button" key={k} className={`chip${chip === k ? ' active' : ''}`} aria-pressed={chip === k} onClick={() => setChip(k)}>{t(`admin.prod.f.${k}`)} ({n})</button>)}
          </div>
          <p className="muted result-count" aria-live="polite">{shown.length} {t('admin.prod.of')} {all.length} {t('admin.prod.count')}</p>
        </div>
      )}
      {err && <p className="bad" role="alert">{err}</p>}
      <Async state={state} empty={t('admin.products.empty')} isEmpty={(d) => d.length === 0}>
        {() => (shown.length === 0 ? (
          <section className="state" role="status"><p>{t('admin.prod.noMatch')}</p>{filtering && <button className="btn" onClick={() => { setQ(''); setChip('all'); }}>{t('admin.prod.reset')}</button>}</section>
        ) : (
          <div className="table-wrap"><table className="cards cards-products">
            <thead><tr><th></th><th>{t('admin.f.nameFr')}</th><th>{t('admin.f.price')}</th><th>{t('common.active')}</th><th>{t('product.available')}</th><th>{t('common.actions')}</th></tr></thead>
            <tbody>{shown.map((p) => {
              const img = [...p.product_images].sort((a, b) => a.sort_order - b.sort_order)[0];
              const { available } = productAvailability(p);
              return (
                <tr key={p.id}>
                  <td className="c-thumb">{img ? <img className="thumb" src={imageUrl(img.path)} alt="" loading="lazy" /> : <span className="thumb img-ph" />}</td>
                  <td className="c-title">{loc(p, 'name')}{soldSet.has(p) && <span className="pill st-cancelled tag">{t('admin.prod.soldoutTag')}</span>}{partSet.has(p) && <span className="pill tag">{t('admin.prod.partialTag')}</span>}</td>
                  <td data-label={t('admin.f.price')}>{money(p.sale_price ?? p.price)}</td>
                  <td data-label={t('common.active')}>{p.is_published ? t('common.yes') : t('common.no')}</td>
                  <td data-label={t('product.available')}>{available ? t('common.yes') : t('common.no')}</td>
                  <td className="actions c-actions">{can('products.update') && <Link className="btn" to={`/admin/products/${p.id}`}>{t('common.edit')}</Link>}
                    {can('products.update') && <button className="btn btn-ghost" disabled={pending === p.id} onClick={() => toggle(p, { is_published: !p.is_published })}>{p.is_published ? t('admin.prod.unpublish') : t('admin.prod.publish')}</button>}
                    {can('products.update') && !productAvailability(p).hasVariants && <button className="btn btn-ghost" disabled={pending === p.id} onClick={() => toggle(p, { is_available: !p.is_available })}>{p.is_available ? t('admin.prod.setUnavail') : t('admin.prod.setAvail')}</button>}
                    {can('products.delete') && <button className="btn btn-ghost" onClick={() => remove(p)}>{t('common.delete')}</button>}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        ))}
      </Async>
    </>
  );
}

const toLocal = (iso) => {
  if (!iso) return '';
  const d = new Date(iso); const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
};
const EMPTY = { sale_starts_at: '', sale_ends_at: '', name_ar: '', name_fr: '', description_ar: '', description_fr: '', price: '', sale_price: '', category_id: '', is_published: false, is_featured: false, is_available: true };
const EMPTY_VARIANT = { label_ar: '', label_fr: '', color: '', size: '', capacity: '', is_available: true };

export function ProductForm() {
  const { id } = useParams();
  const state = useAsync(() => (id ? adminProduct(id) : Promise.resolve(null)), [id]);
  if (id && state.loading) return <p className="state" role="status">…</p>;
  if (id && state.error) return <Async state={state}>{() => null}</Async>;
  return <FormBody initial={state.data} />;
}

function FormBody({ initial }) {
  const { t, loc, lang } = useSettings();
  const navigate = useNavigate();
  const cats = useAsync(adminCategories, []);
  const [p, setP] = useState(initial ? { ...EMPTY, ...initial, sale_price: initial.sale_price ?? '', sale_starts_at: toLocal(initial.sale_starts_at), sale_ends_at: toLocal(initial.sale_ends_at) } : EMPTY);
  const [variants, setVariants] = useState(initial?.product_variants || []);
  const [removedVariantIds, setRemovedVariantIds] = useState([]);
  const [images, setImages] = useState(initial?.product_images || []);
  const [removedImages, setRemovedImages] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [storedGuide] = useState(() => normalizeGuide(initial?.size_guide));
  const [guide, setGuide] = useState(() => ({ enabled: !!storedGuide?.enabled, rows: toRows(storedGuide?.sizes), image: storedGuide?.image || null, file: null, preview: null, processing: false }));
  const [uploadPct, setUploadPct] = useState(null);   // null = not uploading
  const [imgErrs, setImgErrs] = useState([]);
  const imagesRef = useRef(images); imagesRef.current = images;
  const gone = useRef(new Set());                     // keys of photos removed while still being compressed
  const dead = useRef(false);
  const queue = useRef(Promise.resolve());           // photos are compressed one at a time (keeps phone memory low)
  const [picker, setPicker] = useState(null);   // { kind: 'row' | 'group' | 'new', index?, key? }: what the eyedropper is filling
  const [grouped] = useState(() => canGroup(initial?.product_variants || []));   // colours → sizes → photos editor, unless the product has capacity-only rows
  useEffect(() => () => { dead.current = true; imagesRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)); }, []);

  const set = (k) => (e) => setP({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setV = (i, k, v) => setVariants(variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const delV = (i) => { if (variants[i].id) setRemovedVariantIds([...removedVariantIds, variants[i].id]); setVariants(variants.filter((_, j) => j !== i)); };
  const move = (i, d) => { const n = [...images]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setImages(n); };
  const delImg = (i) => { const im = images[i]; if (im.key) gone.current.add(im.key); if (im.id) setRemovedImages([...removedImages, im]); if (im.preview) URL.revokeObjectURL(im.preview); setImages(images.filter((_, j) => j !== i)); };

  // Eyedropper result. Legacy row: store the hex and fill EMPTY labels with the colour name (+ size).
  // Colour group: rename the group (its photos follow). New colour: add a group that starts with the previous colour's sizes.
  const applyColor = ({ hex, name }) => {
    const k = picker;
    setPicker(null);
    if (k.kind === 'group') { renameColor(k.key, hex); return; }
    if (k.kind === 'new') {
      const next = addColorGroup(variants, hex);
      if (next === variants) setMsg({ type: 'bad', text: t('admin.cv.dupColor') }); else { setMsg(null); changeVariants(next); }
      return;
    }
    setVariants(variants.map((x, j) => {
      if (j !== k.index) return x;
      const size = (x.size || '').trim();
      const lab = (n) => (size ? `${n} / ${size}` : n);
      return { ...x, color: hex, label_ar: x.label_ar.trim() ? x.label_ar : lab(name.ar), label_fr: x.label_fr.trim() ? x.label_fr : lab(name.fr) };
    }));
  };

  // Every product photo path (main picker and the per-colour pickers) lands here: validate, show a preview at once,
  // then compress in the browser (WebP, max 1600 px). The file that gets uploaded is the compressed one; no original copy is kept.
  const addFiles = (list, color = null) => {
    const files = [...list];
    if (files.length === 0) return;
    const errs = []; const items = [];
    for (const f of files) {
      const kind = classifyImageType(f.type);
      if (kind !== 'ok') errs.push([f.name, kind === 'unsupported' ? 'type' : kind]);
      else if (f.size > IMAGE_MAX_INPUT_BYTES) errs.push([f.name, 'tooLarge']);
      else items.push({ key: crypto.randomUUID(), file: f, preview: URL.createObjectURL(f), color, processing: true, progress: 0 });
    }
    setMsg(null);
    setImgErrs(errs.map(([n, c]) => `${n}: ${t(`admin.img.err.${c}`)}`));
    if (items.length) setImages((cur) => [...cur, ...items]);
    const patch = (key, p) => setImages((cur) => cur.map((x) => (x.key === key ? { ...x, ...p } : x)));
    for (const it of items) {
      queue.current = queue.current.then(async () => {
        if (gone.current.has(it.key) || dead.current) return;
        try {
          const r = await optimizeImage(it.file, { onProgress: (v) => { if (!gone.current.has(it.key)) patch(it.key, { progress: v }); } });
          if (gone.current.has(it.key) || dead.current) return;
          const preview = r.file === it.file ? it.preview : URL.createObjectURL(r.file);
          const { originalSize, finalSize, savedPercent, width, height, kept, overTarget } = r;
          patch(it.key, { file: r.file, preview, processing: false, optimized: true, stats: { originalSize, finalSize, savedPercent, width, height, kept, overTarget } });
          if (preview !== it.preview) URL.revokeObjectURL(it.preview);
        } catch (e) {
          URL.revokeObjectURL(it.preview);
          if (!dead.current) {
            setImages((cur) => cur.filter((x) => x.key !== it.key));
            setImgErrs((cur) => [...cur, `${it.file.name}: ${t(`admin.img.err.${e.code || 'unreadable'}`)}`]);
          }
        }
      });
    }
  };
  const onFiles = (e) => { addFiles(e.target.files); e.target.value = ''; };
  const [framing, setFraming] = useState(null);           // index of the photo being framed
  const applyFrame = (f) => { setImages((cur) => cur.map((x, j) => (j === framing ? { ...x, focus_x: f.x, focus_y: f.y, zoom: f.zoom } : x))); setFraming(null); };
  const setImgColor = (i, color) => setImages(images.map((x, j) => (j === i ? { ...x, color: color || null } : x)));

  // grouped editor: variants change as a whole; ids that disappeared are deleted in the database on save
  const changeVariants = (next) => { setRemovedVariantIds([...removedVariantIds, ...removedIds(variants, next)]); setVariants(next); };
  const renameColor = (oldKey, hex) => {   // the colour value changed: its photos follow it
    changeVariants(setGroupColor(variants, oldKey, hex));
    setImages(images.map((im) => (optKey(im.color) === oldKey ? { ...im, color: optKey(hex) } : im)));
  };
  const dialog = (() => {
    if (!picker) return null;
    const own = (im) => picker.kind === 'group' && optKey(im.color) === picker.key;
    const list = [...images.filter(own), ...images.filter((im) => !own(im))];
    const initialColor = picker.kind === 'row' ? variants[picker.index]?.color : picker.kind === 'group' ? groupVariants(variants).find((g) => g.key === picker.key)?.color : '';
    return { images: list.map((im) => ({ key: im.id || im.preview, src: im.preview || imageUrl(im.path) })), initial: initialColor || '' };
  })();
  const colorChoices = grouped ? groupVariants(variants).filter((g) => g.key !== '').map((g) => ({ key: g.key, name: `${g.color.startsWith('#') ? nearestColorName(g.color)?.[lang === 'fr' ? 'fr' : 'ar'] : g.color} (${g.color})` })) : [];

  const valid = (vs) => {
    const price = Number(p.price);
    const sale = p.sale_price === '' ? null : Number(p.sale_price);
    return p.name_ar.trim() && p.name_fr.trim() && p.price !== '' && price >= 0 && (sale == null || (sale >= 0 && sale < price))
      && !(p.sale_starts_at && p.sale_ends_at && new Date(p.sale_ends_at) <= new Date(p.sale_starts_at))
      && vs.every((v) => v.label_ar.trim() && v.label_fr.trim());
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (images.some((i) => i.processing)) { setMsg({ type: 'bad', text: t('admin.img.wait') }); return; }
    const vs = grouped ? autoLabels(variants) : variants;   // grouped editor: labels are generated ("كحلي / L")
    const problem = grouped ? matrixProblem(vs) : null;
    if (problem) { setMsg({ type: 'bad', text: t(problem) }); return; }
    if (!valid(vs)) { setMsg({ type: 'bad', text: t('admin.f.invalid') }); return; }
    // a disabled guide keeps its sizes and image for later; unfinished rows never block saving then
    if (guide.processing) { setMsg({ type: 'bad', text: t('admin.img.wait') }); return; }
    const parsed = fromRows(guide.rows, guide.enabled, !!(guide.image || guide.file));
    if (parsed.error && guide.enabled) { setMsg({ type: 'bad', text: [t(`admin.sg.err.${parsed.error}`), parsed.size, parsed.dim && t(`sg.${parsed.dim}`)].filter(Boolean).join(' — ') }); return; }
    const sizes = parsed.error ? storedGuide?.sizes || [] : parsed.sizes;
    const value = guide.enabled || sizes.length || guide.image || guide.file ? { enabled: guide.enabled, image: guide.image, sizes } : null;
    // untouched guides are not written at all, so products keep saving even before migration 18
    const changed = !!guide.file || JSON.stringify(value) !== JSON.stringify(storedGuide);
    const sizeGuide = changed ? { value, file: guide.file, oldImage: storedGuide?.image || null } : null;
    setBusy(true); setMsg(null);
    if (images.some((i) => !i.id)) setUploadPct(0);
    try {
      await saveProduct({
        product: p, variants: vs, removedVariantIds, images, removedImages, sizeGuide,
        onProgress: ({ loaded, total }) => setUploadPct(total > 0 ? Math.round((loaded / total) * 100) : 0),
      });
      navigate('/admin/products');
    } catch (err) { setMsg({ type: 'bad', text: t(errorKey(err)) }); }
    finally { setBusy(false); setUploadPct(null); }
  };
  const processing = images.some((i) => i.processing);

  return (
    <form className="admin-form" onSubmit={submit} noValidate>
      <h1>{initial ? t('common.edit') : t('admin.products.new')}</h1>
      <div className="two">
        <Field label={t('admin.f.nameAr')} htmlFor="n_ar"><input id="n_ar" dir="rtl" value={p.name_ar} onChange={set('name_ar')} maxLength={200} required /></Field>
        <Field label={t('admin.f.nameFr')} htmlFor="n_fr"><input id="n_fr" dir="ltr" value={p.name_fr} onChange={set('name_fr')} maxLength={200} required /></Field>
        <Field label={t('admin.f.descAr')} htmlFor="d_ar"><textarea id="d_ar" dir="rtl" rows="4" value={p.description_ar} onChange={set('description_ar')} /></Field>
        <Field label={t('admin.f.descFr')} htmlFor="d_fr"><textarea id="d_fr" dir="ltr" rows="4" value={p.description_fr} onChange={set('description_fr')} /></Field>
        <Field label={t('admin.f.price')} htmlFor="price"><input id="price" type="number" min="0" step="0.01" value={p.price} onChange={set('price')} required /></Field>
        <Field label={t('admin.f.sale')} htmlFor="sale"><input id="sale" type="number" min="0" step="0.01" value={p.sale_price} onChange={set('sale_price')} /></Field>
        <Field label={t('admin.f.saleStart')} htmlFor="ss"><input id="ss" type="datetime-local" value={p.sale_starts_at} onChange={set('sale_starts_at')} /></Field>
        <Field label={t('admin.f.saleEnd')} htmlFor="se"><input id="se" type="datetime-local" value={p.sale_ends_at} onChange={set('sale_ends_at')} /></Field>
        <Field label={t('admin.f.category')} htmlFor="cat">
          <select id="cat" value={p.category_id || ''} onChange={set('category_id')}>
            <option value="">{t('admin.f.none')}</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{loc(c, 'name')}</option>)}
          </select>
        </Field>
      </div>
      <div className="checks">
        <label><input type="checkbox" checked={p.is_published} onChange={set('is_published')} /> {t('admin.f.published')}</label>
        <label><input type="checkbox" checked={p.is_featured} onChange={set('is_featured')} /> {t('admin.f.featured')}</label>
        <label><input type="checkbox" checked={p.is_available} onChange={set('is_available')} /> {t('admin.f.available')}</label>
        <small className="hint">{t('admin.f.variantsNote')}</small>
      </div>

      {grouped ? (
        <fieldset>
          <legend>{t('admin.cv.legend')}</legend>
          <p className="hint">{t('admin.cv.help')}</p>
          <ColorsEditor variants={variants} images={images} onVariants={changeVariants} onImages={setImages} onAddFiles={addFiles} onRemoveImage={delImg}
            onRename={renameColor} onPickColor={(key) => setPicker({ kind: 'group', key })} onNewColor={() => setPicker({ kind: 'new' })} />
        </fieldset>
      ) : (
      <fieldset>
        <legend>{t('admin.variants')}</legend>
        {variants.map((v, i) => (
          <div className="variant-row" key={v.id || `n${i}`}>
            <input aria-label={t('admin.v.labelAr')} placeholder={t('admin.v.labelAr')} dir="rtl" value={v.label_ar} onChange={(e) => setV(i, 'label_ar', e.target.value)} />
            <input aria-label={t('admin.v.labelFr')} placeholder={t('admin.v.labelFr')} dir="ltr" value={v.label_fr} onChange={(e) => setV(i, 'label_fr', e.target.value)} />
            <div className="color-cell">
              <button type="button" className="cp-swatch" style={{ '--sw': cssColor(v.color) || 'transparent' }} onClick={() => setPicker({ kind: 'row', index: i })} title={t('admin.cp.open')} aria-label={t('admin.cp.open')}><IconPipette width={16} height={16} /></button>
              <input aria-label={t('admin.v.color')} placeholder={t('admin.v.color')} dir="ltr" value={v.color || ''} onChange={(e) => setV(i, 'color', e.target.value)} />
            </div>
            <input aria-label={t('admin.v.size')} placeholder={t('admin.v.size')} value={v.size || ''} onChange={(e) => setV(i, 'size', e.target.value)} />
            <input aria-label={t('admin.v.capacity')} placeholder={t('admin.v.capacity')} value={v.capacity || ''} onChange={(e) => setV(i, 'capacity', e.target.value)} />
            <label className="inline"><input type="checkbox" checked={v.is_available} onChange={(e) => setV(i, 'is_available', e.target.checked)} /> {t('admin.v.available')}</label>
            <button type="button" className="btn btn-ghost" onClick={() => delV(i)}>{t('common.delete')}</button>
          </div>
        ))}
        <button type="button" className="btn" onClick={() => setVariants([...variants, { ...EMPTY_VARIANT }])}>{t('admin.variants.add')}</button>
      </fieldset>
      )}

      <SizeGuideEditor value={guide} onChange={setGuide} variantSizes={[...new Map(variants.filter((v) => (v.size || '').trim()).map((v) => [optKey(v.size), v.size.trim()])).values()]} />

      <fieldset>
        <legend>{t('admin.images')}</legend>
        <p className="hint">{t('admin.images.first')}</p>
        <p className="hint">{t('admin.img.note')}</p>
        <ul className="img-list">
          {images.map((im, i) => (
            <li key={im.id || im.key || im.preview}>
              <FitImage className="img-fit" src={im.preview || imageUrl(im.path)} frame={im} />
              <ImageStats im={im} />
              {colorChoices.length > 0 && (
                <select className="img-color" aria-label={t('admin.cv.imgColor')} value={optKey(im.color)} onChange={(e) => setImgColor(i, e.target.value)}>
                  <option value="">{t('admin.cv.allColors')}</option>
                  {colorChoices.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
                </select>
              )}
              <div>
                <button type="button" className="btn btn-ghost" onClick={() => setFraming(i)} disabled={!!im.processing}>{t('admin.fr.adjust')}{isDefaultFrame(im) ? '' : ' •'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => move(i, -1)} disabled={i === 0}>{t('admin.images.up')}</button>
                <button type="button" className="btn btn-ghost" onClick={() => move(i, 1)} disabled={i === images.length - 1}>{t('admin.images.down')}</button>
                <button type="button" className="btn btn-ghost" onClick={() => delImg(i)}>{t('common.delete')}</button>
              </div>
            </li>
          ))}
        </ul>
        <Field label={t('admin.images.upload')} htmlFor="files"><input id="files" type="file" accept={ALLOWED_IMAGES.join(',')} multiple onChange={onFiles} /></Field>
        {imgErrs.length > 0 && <ul className="bad img-errs" role="alert">{imgErrs.map((m, i) => <li key={i}>{m}</li>)}</ul>}
      </fieldset>

      {framing !== null && images[framing] && <ImageFrameDialog src={images[framing].preview || imageUrl(images[framing].path)} value={normFrame(images[framing])} onApply={applyFrame} onClose={() => setFraming(null)} />}
      {dialog && <ColorPickerDialog images={dialog.images} initial={dialog.initial} onApply={applyColor} onClose={() => setPicker(null)} />}

      {msg && <p className={msg.type === 'bad' ? 'bad' : 'ok'} role="alert">{msg.text}</p>}
      {uploadPct !== null && <div className="upload-progress" role="status"><progress max="100" value={uploadPct} aria-label={t('admin.img.uploading')} /><small>{t('admin.img.uploading')} {uploadPct}%</small></div>}
      <div className="row">
        <button className="btn btn-primary" disabled={busy || processing}>{busy ? (uploadPct !== null ? `${t('admin.img.uploading')} ${uploadPct}%` : t('common.loading')) : processing ? t('admin.img.processing') : t('common.save')}</button>
        <Link className="btn btn-ghost" to="/admin/products">{t('common.cancel')}</Link>
      </div>
    </form>
  );
}
