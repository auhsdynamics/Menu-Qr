import { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { ArrowDown, ArrowUp, ImagePlus, ListPlus, Pencil, Plus, Trash2, UtensilsCrossed, X, Flame, Tag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Empty, Field, LockedNote, Modal, PageHeader, Spinner, Tabs, Toggle, useConfirm, useToast } from '../../components/ui';
import { cn, fileToDataUrl, formatPrice, friendlyError } from '../../lib/utils';
import { normalizeItem } from '../../lib/options';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const EMOJIS = ['🍔', '🍕', '🍟', '🍗', '🥗', '🍝', '🍛', '🥙', '🌮', '🍣', '🥩', '🍳', '🥞', '🍰', '🍦', '☕', '🥤', '🍹', '🍜', '🥪'];

/* ---------------- Category modal ---------------- */
function CategoryModal({ open, onClose, rid, cat, bilingual, nextOrder }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', nameUr: '', emoji: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setF({ name: cat?.name || '', nameUr: cat?.nameUr || '', emoji: cat?.emoji || '' });
  }, [open, cat]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const data = { name: f.name.trim(), nameUr: f.nameUr.trim(), emoji: f.emoji };
      if (cat) await updateDoc(doc(db, 'restaurants', rid, 'categories', cat.id), data);
      else await addDoc(collection(db, 'restaurants', rid, 'categories'), { ...data, order: nextOrder, createdAt: serverTimestamp() });
      toast(cat ? 'Category updated' : 'Category added');
      onClose();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={cat ? 'Edit category' : 'New category'}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button form="cat-form" className="btn-primary" disabled={busy}>{busy && <Spinner />} Save</button></>}>
      <form id="cat-form" onSubmit={save} className="space-y-4">
        <Field label="Name"><input className="input" required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Burgers" /></Field>
        {bilingual && <Field label="Name in Urdu"><input dir="rtl" className="input font-urdu" value={f.nameUr} onChange={(e) => setF({ ...f, nameUr: e.target.value })} /></Field>}
        <Field label="Icon (optional)">
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((em) => (
              <button type="button" key={em} onClick={() => setF({ ...f, emoji: f.emoji === em ? '' : em })} className={cn('grid h-9 w-9 place-items-center rounded-lg text-xl ring-1', f.emoji === em ? 'bg-brand/10 ring-brand' : 'ring-slate-200 hover:bg-slate-50')}>{em}</button>
            ))}
          </div>
        </Field>
      </form>
    </Modal>
  );
}

/* ---------------- Item modal ---------------- */
function ItemModal({ open, onClose, rid, item, cats, defaultCat, P, nextOrder }) {
  const toast = useToast();
  const blank = { name: '', nameUr: '', description: '', descriptionUr: '', price: '', categoryId: '', image: '', available: true, popular: false, isDeal: false, variants: [], optionGroups: [], dealSteps: [] };
  const [f, setF] = useState(blank);
  const [migratedLegacy, setMigratedLegacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    if (open) {
      const normalized = item ? normalizeItem(item) : null;
      setMigratedLegacy(Boolean(item?.variants?.length && !item?.optionGroups?.length));
      setF(item ? { ...blank, ...item, price: item.price ?? '', variants: item.variants || [], optionGroups: normalized.optionGroups, dealSteps: normalized.dealSteps } : { ...blank, categoryId: defaultCat || cats[0]?.id || '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  const setVariant = (i, k, v) => setF((s) => ({ ...s, variants: s.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));

  const save = async (e) => {
    e.preventDefault();
    if (!f.categoryId) return toast.error('Choose a category first.');
    if (P.has('optionGroups')) {
      if (f.optionGroups.length > 8) return toast.error('An item can have at most 8 option groups.');
      for (const group of [...f.optionGroups, ...(f.isDeal ? f.dealSteps : [])]) {
        const label = group.name || group.title || 'Option group';
        if (!group.options?.length) return toast.error(`${label} needs at least one option.`);
        if ([...(group.name ? [group.name, group.nameUr || ''] : [group.title || ''])].some((value) => value.length > 120)) return toast.error(`${label} names must be 120 characters or less.`);
        if (group.options.length > 30) return toast.error(`${label} can have at most 30 options.`);
        if (group.options.some((option) => !option.name.trim() || option.name.length > 120 || String(option.nameUr || '').length > 120 || option.price === '' || Number(option.price) < 0 || !Number.isFinite(Number(option.price)))) return toast.error(`${label} has an invalid option name or price.`);
        if (group.required && Number(group.min || 0) < 1) return toast.error(`${label} is required and must have a minimum of 1.`);
      }
    }
    setBusy(true);
    try {
      const variants = P.has('variants') ? f.variants.filter((v) => v.name.trim() && v.price !== '').map((v) => ({ name: v.name.trim(), price: Number(v.price) })) : [];
      const optionGroups = f.optionGroups.map((group) => {
        const { halfPriceRule, title, ...fields } = group;
        return {
          ...fields,
          name: group.name.trim(),
          nameUr: (group.nameUr || '').trim(),
          ...(group.halfAndHalf ? { halfPriceRule: 'higher' } : {}),
          options: group.options.map((option) => ({ ...option, name: option.name.trim(), nameUr: (option.nameUr || '').trim(), price: Number(option.price), available: option.available !== false })),
        };
      });
      const dealSteps = f.dealSteps.map((step) => ({
        ...step,
        title: step.title.trim(),
        options: step.options.map((option) => ({ ...option, name: option.name.trim(), price: Number(option.price), available: option.available !== false })),
      }));
      const data = {
        name: f.name.trim(), nameUr: f.nameUr.trim(), description: f.description.trim(), descriptionUr: f.descriptionUr.trim(),
        price: Number(f.price || (variants.length ? variants[0].price : 0)),
        categoryId: f.categoryId, image: f.image, available: f.available, popular: f.popular,
        isDeal: P.has('deals') ? f.isDeal : false, variants,
        ...(P.has('optionGroups') ? { optionGroups, dealSteps: f.isDeal ? dealSteps : [] } : {}),
      };
      if (item) await updateDoc(doc(db, 'restaurants', rid, 'items', item.id), data);
      else await addDoc(collection(db, 'restaurants', rid, 'items'), { ...data, order: nextOrder, createdAt: serverTimestamp() });
      toast(item ? 'Item updated' : 'Item added');
      onClose();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const bilingual = P.has('bilingual');
  const hasVariants = P.has('variants') && f.variants.length > 0;
  const optionTemplates = {
    'Size': { name: 'Size', required: true, min: 1, max: 1, priceMode: 'absolute', options: [{ name: 'Small', price: '' }, { name: 'Medium', price: '' }, { name: 'Large', price: '' }] },
    'Half / Full': { name: 'Portion', required: true, min: 1, max: 1, priceMode: 'absolute', options: [{ name: 'Half', price: '' }, { name: 'Full', price: '' }] },
    'Flavour': { name: 'Flavour', required: true, min: 1, max: 1, priceMode: 'delta', halfAndHalf: true, options: [{ name: '', price: '0' }, { name: '', price: '0' }] },
    'Spice level': { name: 'Spice level', required: false, min: 0, max: 1, priceMode: 'delta', options: [{ name: 'Mild', price: '0' }, { name: 'Medium', price: '0' }, { name: 'Hot', price: '0' }] },
    'Crust': { name: 'Crust', required: false, min: 0, max: 1, priceMode: 'delta', options: [{ name: 'Regular', price: '0' }, { name: 'Stuffed', price: '0' }] },
    'Extras': { name: 'Extras', required: false, min: 0, max: 0, priceMode: 'delta', options: [{ name: '', price: '0' }] },
    'Drinks': { name: 'Drinks', required: true, min: 1, max: 1, priceMode: 'delta', options: [{ name: '', price: '0' }] },
    'Blank group': { name: '', required: false, min: 0, max: 0, priceMode: 'delta', options: [{ name: '', price: '0' }] },
  };
  const newOption = () => ({ id: crypto.randomUUID(), name: '', nameUr: '', price: '0', available: true });
  const addGroup = (template, isDeal = false) => {
    const data = structuredClone(template);
    const id = crypto.randomUUID();
    const group = { id, ...data, ...(isDeal ? { title: data.name } : {}), options: data.options.map((o) => ({ ...newOption(), ...o, id: crypto.randomUUID(), available: true })) };
    delete group.name;
    if (!isDeal) group.name = template.name;
    setF((s) => ({ ...s, [isDeal ? 'dealSteps' : 'optionGroups']: [...s[isDeal ? 'dealSteps' : 'optionGroups'], group] }));
  };
  const setGroupValue = (key, index, field, value, isDeal = false) => setF((s) => {
    const groups = [...s[key]]; groups[index] = { ...groups[index], [field]: value };
    return { ...s, [key]: groups };
  });
  const setOptionValue = (key, gi, oi, field, value) => setF((s) => {
    const groups = [...s[key]]; const options = [...groups[gi].options]; options[oi] = { ...options[oi], [field]: value };
    groups[gi] = { ...groups[gi], options }; return { ...s, [key]: groups };
  });
  const moveEntry = (key, index, direction) => setF((s) => {
    const list = [...s[key]]; const target = index + direction;
    if (target < 0 || target >= list.length) return s;
    [list[index], list[target]] = [list[target], list[index]]; return { ...s, [key]: list };
  });

  return (
    <Modal open={open} onClose={onClose} wide title={item ? 'Edit item' : 'New item'}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button form="item-form" className="btn-primary" disabled={busy}>{busy && <Spinner />} Save item</button></>}>
      <form id="item-form" onSubmit={save} className="space-y-4">
        {migratedLegacy && P.has('optionGroups') && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">Your sizes were moved to an option group. Save this item to store the new shape.</p>}
        <div className="flex gap-4">
          <div className="flex-1 space-y-3">
            <Field label="Item name"><input className="input" required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Zinger Burger" /></Field>
            <Field label="Image URL (for photo)">
              <div className="flex gap-2">
                <input className="input" value={f.image} onChange={(e) => setF({ ...f, image: e.target.value })} placeholder="https://example.com/image.jpg" />
                <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost h-10 shrink-0 px-3"><ImagePlus size={16} /> Upload</button>
                <input ref={fileRef} type="file" accept="image/*" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await fileToDataUrl(file, 600, 0.7);
                    setF((s) => ({ ...s, image: url }));
                  } catch (err) { toast.error(err.message); }
                  e.target.value = '';
                }} className="hidden" />
              </div>
            </Field>
            {f.image && <button type="button" onClick={() => setF({ ...f, image: '' })} className="text-xs font-semibold text-red-600">Remove photo</button>}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <select className="input" required value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
            </select>
          </Field>
          <Field label={hasVariants ? 'Price (set by sizes below)' : 'Price'}>
            <input className="input" type="number" min="0" step="any" required={!hasVariants} disabled={hasVariants} value={hasVariants ? f.variants[0]?.price : f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          </Field>
        </div>

        <Field label="Description (optional)"><textarea className="input" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Crispy chicken, lettuce, house sauce" /></Field>

        {bilingual && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name in Urdu"><input dir="rtl" className="input font-urdu" value={f.nameUr} onChange={(e) => setF({ ...f, nameUr: e.target.value })} /></Field>
            <Field label="Description in Urdu"><input dir="rtl" className="input font-urdu" value={f.descriptionUr} onChange={(e) => setF({ ...f, descriptionUr: e.target.value })} /></Field>
          </div>
        )}

        {/* Basic plans keep the simple legacy size editor; higher plans use option groups. */}
        {!P.has('optionGroups') && <div>
          <div className="flex items-center justify-between">
            <label className="label !mb-0">Sizes and variants</label>
            {P.has('variants') && <button type="button" className="text-[13px] font-semibold text-brand" onClick={() => setF({ ...f, variants: [...f.variants, { name: '', price: '' }] })}>+ Add size</button>}
          </div>
          {!P.has('variants') ? (
            <div className="mt-2"><LockedNote>Sizes like Small / Large are available on higher plans. <Link to="/app/billing" className="font-bold underline">See plans</Link></LockedNote></div>
          ) : f.variants.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-500">Optional. Add sizes such as Small, Medium, Large, each with its own price.</p>
          ) : (
            <div className="mt-2 space-y-2">
              {f.variants.map((v, i) => (
                <div key={i} className="flex gap-2">
                  <input className="input" placeholder="Large" value={v.name} onChange={(e) => setVariant(i, 'name', e.target.value)} />
                  <input className="input w-32" type="number" min="0" placeholder="Price" value={v.price} onChange={(e) => setVariant(i, 'price', e.target.value)} />
                  <button type="button" aria-label="Remove size" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><X size={18} /></button>
                </div>
              ))}
            </div>
          )}
        </div>}

        <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">Available <Toggle checked={f.available} onChange={(v) => setF({ ...f, available: v })} label="Available" /></label>
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">Popular <Toggle checked={f.popular} onChange={(v) => setF({ ...f, popular: v })} label="Popular" /></label>
          <label className={cn('flex items-center justify-between gap-3 text-sm font-semibold', !P.has('deals') && 'opacity-50')}>Deal <Toggle disabled={!P.has('deals')} checked={f.isDeal} onChange={(v) => setF({ ...f, isDeal: v })} label="Deal" /></label>
        </div>
        {!P.has('deals') && <LockedNote>Mark items as deals to show them at the top of your menu. Available on higher plans.</LockedNote>}

        {!P.has('optionGroups') ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-4"><p className="font-semibold">Option groups</p><p className="mt-1 text-sm text-slate-500">Advanced option groups and deal choices are available on Advance and Premium. Basic continues to support simple sizes and variants.</p><Link to="/app/billing" className="mt-2 inline-block text-sm font-bold text-brand underline">See plans</Link></div>
        ) : <>
          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-display font-bold">Option groups</h3><p className="text-xs text-slate-500">Choose sizes, flavours, crusts and extras.</p></div><div className="flex flex-wrap gap-1">{Object.keys(optionTemplates).map((label) => <button key={label} type="button" className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold hover:bg-slate-50" onClick={() => addGroup(optionTemplates[label])}>+ {label}</button>)}</div></div>
            {f.optionGroups.map((group, gi) => <div key={group.id} className="space-y-3 rounded-xl bg-slate-50 p-3">
              <div className="flex flex-wrap items-start gap-2"><div className="grid gap-2 sm:flex-1 sm:grid-cols-2"><input className="input" maxLength={120} required placeholder="Group name" value={group.name || ''} onChange={(e) => setGroupValue('optionGroups', gi, 'name', e.target.value)} />{bilingual && <input dir="rtl" className="input font-urdu" maxLength={120} placeholder="گروپ کا نام" value={group.nameUr || ''} onChange={(e) => setGroupValue('optionGroups', gi, 'nameUr', e.target.value)} />}</div><button type="button" aria-label="Move group up" className="rounded-lg p-2 hover:bg-white" onClick={() => moveEntry('optionGroups', gi, -1)}>↑</button><button type="button" aria-label="Move group down" className="rounded-lg p-2 hover:bg-white" onClick={() => moveEntry('optionGroups', gi, 1)}>↓</button><button type="button" aria-label="Delete group" className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={() => setF((s) => ({ ...s, optionGroups: s.optionGroups.filter((_, i) => i !== gi) }))}><X size={17} /></button></div>
              <div className="grid gap-3 sm:grid-cols-2"><label className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs font-semibold">Required <Toggle checked={Boolean(group.required)} onChange={(v) => { setGroupValue('optionGroups', gi, 'required', v); setGroupValue('optionGroups', gi, 'min', v ? Math.max(1, Number(group.min) || 0) : 0); }} label="Required" /></label><label className="flex items-center gap-2 text-xs font-semibold">Selection<select className="input py-2" value={group.max === 1 ? 'one' : String(group.max || 0)} onChange={(e) => { const max = e.target.value === 'one' ? 1 : Number(e.target.value); setGroupValue('optionGroups', gi, 'max', max); setGroupValue('optionGroups', gi, 'min', group.required ? Math.min(max || Number(group.min) || 1, Math.max(1, Number(group.min) || 1)) : 0); if (max !== 1) setGroupValue('optionGroups', gi, 'halfAndHalf', false); }}><option value="one">Exactly 1</option><option value="2">Up to 2</option><option value="3">Up to 3</option><option value="0">Unlimited</option></select></label><label className="flex items-center gap-2 text-xs font-semibold">Price type<select className="input py-2" value={group.priceMode || 'delta'} onChange={(e) => setGroupValue('optionGroups', gi, 'priceMode', e.target.value)}><option value="absolute">Full price (replaces base)</option><option value="delta">Extra price (adds to base)</option></select></label>{group.max === 1 && <label className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs font-semibold">Half and half <Toggle checked={Boolean(group.halfAndHalf)} onChange={(v) => setGroupValue('optionGroups', gi, 'halfAndHalf', v)} label="Half and half" /></label>}</div>
              <div className="space-y-2">{group.options.map((option, oi) => <div key={option.id || oi} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_1fr_120px_auto_auto_auto]">
                <input className="input" required maxLength={120} placeholder="Option name" value={option.name || ''} onChange={(e) => setOptionValue('optionGroups', gi, oi, 'name', e.target.value)} />
                <input dir="rtl" className="input font-urdu" maxLength={120} placeholder="اردو نام" value={option.nameUr || ''} onChange={(e) => setOptionValue('optionGroups', gi, oi, 'nameUr', e.target.value)} />
                <input className="input" type="number" min="0" step="any" required aria-label="Option price" placeholder="Price" value={option.price ?? ''} onChange={(e) => setOptionValue('optionGroups', gi, oi, 'price', e.target.value)} />
                <label className="flex items-center gap-1 text-xs"><Toggle checked={option.available !== false} onChange={(v) => setOptionValue('optionGroups', gi, oi, 'available', v)} label="Option available" /> Available</label>
                <button type="button" aria-label="Move option up" className="rounded-lg p-2" onClick={() => setF((s) => { const groups = [...s.optionGroups]; const opts = [...groups[gi].options]; if (oi > 0) [opts[oi - 1], opts[oi]] = [opts[oi], opts[oi - 1]]; groups[gi] = { ...groups[gi], options: opts }; return { ...s, optionGroups: groups }; })}>↑</button>
                <button type="button" aria-label="Move option down" className="rounded-lg p-2" onClick={() => setF((s) => { const groups = [...s.optionGroups]; const opts = [...groups[gi].options]; if (oi < opts.length - 1) [opts[oi + 1], opts[oi]] = [opts[oi], opts[oi + 1]]; groups[gi] = { ...groups[gi], options: opts }; return { ...s, optionGroups: groups }; })}>↓</button>
                <button type="button" aria-label="Remove option" className="rounded-lg p-2 text-red-600" onClick={() => setGroupValue('optionGroups', gi, 'options', group.options.filter((_, j) => j !== oi))}><X size={16} /></button>
              </div>)}<button type="button" className="text-sm font-bold text-brand" disabled={group.options.length >= 30} onClick={() => setGroupValue('optionGroups', gi, 'options', [...group.options, newOption()])}>+ Add option</button></div>
            </div>)}
            <button type="button" className="btn-ghost btn-sm" disabled={f.optionGroups.length >= 8} onClick={() => addGroup(optionTemplates['Blank group'])}>+ Add option group</button>
          </section>
          {f.isDeal && <section className="space-y-3 rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between"><div><h3 className="font-display font-bold">Deal choices</h3><p className="text-xs text-slate-500">Add required selections to this deal.</p></div><button type="button" className="btn-ghost btn-sm" onClick={() => addGroup({ name: 'Choose an option', required: true, min: 1, max: 1, options: [{ name: '', price: '0' }] }, true)}>+ Add deal step</button></div>{f.dealSteps.map((step, si) => <div key={step.id} className="space-y-2 rounded-xl bg-slate-50 p-3"><div className="flex gap-2"><input className="input" required maxLength={120} value={step.title || ''} onChange={(e) => setGroupValue('dealSteps', si, 'title', e.target.value, true)} placeholder="Choose 1 side" /><button type="button" aria-label="Move deal step up" className="rounded-lg p-2" onClick={() => moveEntry('dealSteps', si, -1)}>↑</button><button type="button" aria-label="Remove deal step" className="rounded-lg p-2 text-red-600" onClick={() => setF((s) => ({ ...s, dealSteps: s.dealSteps.filter((_, i) => i !== si) }))}><X size={16} /></button></div><div className="grid gap-2 sm:grid-cols-2"><label className="flex items-center justify-between bg-white p-2 text-xs font-semibold">Required <Toggle checked={Boolean(step.required)} onChange={(v) => setGroupValue('dealSteps', si, 'required', v, true)} label="Required" /></label><label className="flex items-center gap-2 text-xs font-semibold">Maximum<select className="input" value={step.max || 0} onChange={(e) => setGroupValue('dealSteps', si, 'max', Number(e.target.value), true)}><option value="1">1 choice</option><option value="2">2 choices</option><option value="3">3 choices</option><option value="0">Unlimited</option></select></label></div>{step.options.map((option, oi) => <div key={option.id || oi} className="grid grid-cols-[1fr_100px_auto_auto] gap-2"><input className="input" required maxLength={120} value={option.name || ''} onChange={(e) => setOptionValue('dealSteps', si, oi, 'name', e.target.value)} placeholder="Choice" /><input className="input" type="number" min="0" value={option.price ?? 0} onChange={(e) => setOptionValue('dealSteps', si, oi, 'price', e.target.value)} /><Toggle checked={option.available !== false} onChange={(v) => setOptionValue('dealSteps', si, oi, 'available', v)} label="Available" /><button type="button" aria-label="Remove deal choice" onClick={() => setGroupValue('dealSteps', si, 'options', step.options.filter((_, j) => j !== oi), true)}><X size={16} /></button></div>)}<button type="button" className="text-sm font-bold text-brand" onClick={() => setGroupValue('dealSteps', si, 'options', [...step.options, newOption()], true)}>+ Add choice</button></div>)}</section>}
          <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Customer preview</p><div className="mx-auto mt-3 max-w-sm rounded-2xl bg-white p-4 shadow-sm"><p className="font-display font-bold">{f.name || 'Item name'}</p><p className="text-sm text-slate-500">From {formatPrice(rid ? 'Rs.' : 'Rs.', Number(f.price) || 0)}</p>{f.optionGroups.map((group) => <div key={group.id} className="mt-3 border-t pt-2"><p className="text-sm font-bold">{group.name || 'Option group'}</p>{group.options.slice(0, 3).map((option, i) => <p key={i} className="py-1 text-xs text-slate-600">◯ {option.name || 'Option'} <span className="float-right">{Number(option.price) ? `${group.priceMode === 'absolute' ? '' : '+ '}${formatPrice('Rs.', Number(option.price))}` : 'Included'}</span></p>)}</div>)}</div></aside>
        </>}
      </form>
    </Modal>
  );
}

/* ---------------- Bulk add ---------------- */
function BulkModal({ open, onClose, rid, cats, defaultCat, nextOrder, room }) {
  const toast = useToast();
  const [cat, setCat] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setCat(defaultCat || cats[0]?.id || ''); setText(''); } }, [open, defaultCat, cats]);

  const rows = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(.*?)[\s,:\-–]*(\d[\d,.]*)\s*$/);
    return m && m[1].trim() ? { name: m[1].trim(), price: Number(m[2].replace(/,/g, '')) } : null;
  });
  const good = rows.filter(Boolean);
  const bad = rows.length - good.length;
  const over = room !== Infinity && good.length > room;

  const save = async () => {
    setBusy(true);
    try {
      const b = writeBatch(db);
      good.forEach((r, i) => {
        b.set(doc(collection(db, 'restaurants', rid, 'items')), { name: r.name, nameUr: '', description: '', descriptionUr: '', price: r.price, categoryId: cat, image: '', available: true, popular: false, isDeal: false, variants: [], order: nextOrder + i, createdAt: serverTimestamp() });
      });
      await b.commit();
      toast(`${good.length} items added`);
      onClose();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add many items at once"
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !good.length || over} onClick={save}>{busy && <Spinner />} Add {good.length || ''} items</button></>}>
      <div className="space-y-4">
        <Field label="Category"><select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></Field>
        <Field label="One item per line: name, then price" hint="You can add photos and descriptions afterwards.">
          <textarea className="input font-mono" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Zinger Burger 690\nBeef Burger, 850\nCheese Fries - 350'} />
        </Field>
        {text && <p className="text-sm text-slate-600">{good.length} items ready{bad > 0 && <span className="text-red-600"> ({bad} lines have no price and will be skipped)</span>}</p>}
        {over && <p className="text-sm font-semibold text-red-600">Your plan has room for {room} more items. Remove some lines or upgrade.</p>}
      </div>
    </Modal>
  );
}

/* ---------------- Page ---------------- */
export default function MenuManager() {
  const { restaurant: r } = useAuth();
  const P = useRestaurantPlan(r);
  const toast = useToast();
  const confirm = useConfirm();
  const [cats, setCats] = useState(null);
  const [items, setItems] = useState(null);
  const [active, setActive] = useState('all');
  const [catModal, setCatModal] = useState({ open: false, cat: null });
  const [itemModal, setItemModal] = useState({ open: false, item: null });
  const [bulk, setBulk] = useState(false);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'restaurants', r.id, 'categories'), (s) => setCats(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder)));
    const u2 = onSnapshot(collection(db, 'restaurants', r.id, 'items'), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byOrder)));
    return () => { u1(); u2(); };
  }, [r.id]);

  const shown = useMemo(() => (items || []).filter((i) => active === 'all' || i.categoryId === active), [items, active]);
  const catName = (id) => cats?.find((c) => c.id === id);

  if (!cats || !items) return <div className="grid place-items-center py-24"><Spinner className="text-brand" /></div>;

  const maxCats = P.limit('maxCategories');
  const maxItems = P.limit('maxItems');
  const canAddCat = P.canAdd('maxCategories', cats.length);
  const canAddItem = P.canAdd('maxItems', items.length);
  const room = maxItems === -1 ? Infinity : Math.max(0, maxItems - items.length);
  const nextCat = (cats.at(-1)?.order ?? 0) + 1;
  const nextItem = (items.at(-1)?.order ?? 0) + 1;

  const blocked = (what) => toast.error(`Your ${P.plan.name} plan is full for ${what}. Upgrade your plan to add more.`);

  const move = async (list, idx, dir, col) => {
    const a = list[idx], b = list[idx + dir];
    if (!a || !b) return;
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', r.id, col, a.id), { order: b.order ?? 0 });
    batch.update(doc(db, 'restaurants', r.id, col, b.id), { order: a.order ?? 0 });
    await batch.commit().catch((e) => toast.error(friendlyError(e)));
  };

  const delCat = async (c) => {
    const inside = items.filter((i) => i.categoryId === c.id);
    const ok = await confirm({ title: `Delete "${c.name}"?`, text: inside.length ? `This also deletes the ${inside.length} items inside it.` : 'This category is empty.', confirmText: 'Delete category' });
    if (!ok) return;
    const b = writeBatch(db);
    inside.forEach((i) => b.delete(doc(db, 'restaurants', r.id, 'items', i.id)));
    b.delete(doc(db, 'restaurants', r.id, 'categories', c.id));
    await b.commit().then(() => { toast('Category deleted'); setActive('all'); }).catch((e) => toast.error(friendlyError(e)));
  };

  const delItem = async (i) => {
    if (!(await confirm({ title: `Delete "${i.name}"?`, text: 'This cannot be undone.', confirmText: 'Delete item' }))) return;
    deleteDoc(doc(db, 'restaurants', r.id, 'items', i.id)).then(() => toast('Item deleted')).catch((e) => toast.error(friendlyError(e)));
  };

  const toggleAvail = (i) => updateDoc(doc(db, 'restaurants', r.id, 'items', i.id), { available: !(i.available !== false) }).catch((e) => toast.error(friendlyError(e)));

  const tabs = [{ value: 'all', label: 'All items', count: items.length }, ...cats.map((c) => ({ value: c.id, label: `${c.emoji || ''} ${c.name}`.trim(), count: items.filter((i) => i.categoryId === c.id).length }))];
  const activeCat = catName(active);

  return (
    <>
      <PageHeader
        title="Menu"
        subtitle={`${cats.length}${maxCats === -1 ? '' : ` / ${maxCats}`} categories, ${items.length}${maxItems === -1 ? '' : ` / ${maxItems}`} items`}
        actions={
          <>
            <button className="btn-ghost" onClick={() => (canAddCat ? setCatModal({ open: true, cat: null }) : blocked('categories'))}><Plus size={16} /> Category</button>
            {cats.length > 0 && <button className="btn-ghost" onClick={() => (room > 0 ? setBulk(true) : blocked('items'))}><ListPlus size={16} /> Bulk add</button>}
            {cats.length > 0 && <button className="btn-primary" onClick={() => (canAddItem ? setItemModal({ open: true, item: null }) : blocked('items'))}><Plus size={16} /> Item</button>}
          </>
        }
      />

      {cats.length === 0 ? (
        <Empty icon={UtensilsCrossed} title="Start with a category" text="Categories group your dishes, like Burgers, Sides or Drinks. Add your first one, then add items to it."
          action={<button className="btn-primary" onClick={() => setCatModal({ open: true, cat: null })}><Plus size={16} /> Add category</button>} />
      ) : (
        <>
          <Tabs tabs={tabs} value={active} onChange={setActive} />

          {activeCat && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200">
              <p className="font-display font-bold">{activeCat.emoji} {activeCat.name} {activeCat.nameUr && <span className="font-urdu text-slate-500">· {activeCat.nameUr}</span>}</p>
              <div className="flex items-center gap-1">
                <button aria-label="Move left" className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-30" disabled={cats[0]?.id === activeCat.id} onClick={() => move(cats, cats.findIndex((c) => c.id === activeCat.id), -1, 'categories')}><ArrowUp size={16} /></button>
                <button aria-label="Move right" className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-30" disabled={cats.at(-1)?.id === activeCat.id} onClick={() => move(cats, cats.findIndex((c) => c.id === activeCat.id), 1, 'categories')}><ArrowDown size={16} /></button>
                <button className="btn-ghost btn-sm" onClick={() => setCatModal({ open: true, cat: activeCat })}><Pencil size={14} /> Rename</button>
                <button className="btn-danger btn-sm" onClick={() => delCat(activeCat)}><Trash2 size={14} /></button>
              </div>
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            {shown.length === 0 && (
              <Empty icon={UtensilsCrossed} title="No items here yet" text="Add dishes with a photo and price. You can also paste a whole list with Bulk add."
                action={<button className="btn-primary" onClick={() => (canAddItem ? setItemModal({ open: true, item: null }) : blocked('items'))}><Plus size={16} /> Add item</button>} />
            )}
            {shown.map((i) => {
              const out = i.available === false;
              const idx = shown.findIndex((x) => x.id === i.id);
              return (
                <div key={i.id} className={cn('card flex items-center gap-3 p-3', out && 'bg-slate-50')}>
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {i.image ? <img src={i.image} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-2xl">{catName(i.categoryId)?.emoji || '🍽️'}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <p className={cn('truncate font-bold', out && 'text-slate-400 line-through')}>{i.name}</p>
                      {i.popular && <Flame size={14} className="text-brand" />}
                      {i.isDeal && <Tag size={14} className="text-emerald-600" />}
                    </div>
                    <p className="text-sm text-slate-500">
                      {formatPrice(r.currency, i.price)}{i.variants?.length > 1 && ` · ${i.variants.length} sizes`}{active === 'all' && catName(i.categoryId) && ` · ${catName(i.categoryId).name}`}
                    </p>
                  </div>
                  <div className="hidden items-center gap-1 sm:flex">
                    {active !== 'all' && (
                      <>
                        <button aria-label="Move up" disabled={idx === 0} onClick={() => move(shown, idx, -1, 'items')} className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-30"><ArrowUp size={15} /></button>
                        <button aria-label="Move down" disabled={idx === shown.length - 1} onClick={() => move(shown, idx, 1, 'items')} className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-30"><ArrowDown size={15} /></button>
                      </>
                    )}
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <Toggle checked={!out} onChange={() => toggleAvail(i)} label={`${i.name} available`} />
                    <span className="text-[10px] font-semibold text-slate-400">{out ? 'Sold out' : 'In stock'}</span>
                  </div>
                  <div className="flex">
                    <button aria-label="Edit" onClick={() => setItemModal({ open: true, item: i })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>
                    <button aria-label="Delete" onClick={() => delItem(i)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <CategoryModal open={catModal.open} cat={catModal.cat} rid={r.id} bilingual={P.has('bilingual')} nextOrder={nextCat} onClose={() => setCatModal({ open: false, cat: null })} />
      <ItemModal open={itemModal.open} item={itemModal.item} rid={r.id} cats={cats} defaultCat={active !== 'all' ? active : ''} P={P} nextOrder={nextItem} onClose={() => setItemModal({ open: false, item: null })} />
      <BulkModal open={bulk} rid={r.id} cats={cats} defaultCat={active !== 'all' ? active : ''} nextOrder={nextItem} room={room} onClose={() => setBulk(false)} />
    </>
  );
}
