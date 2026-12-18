import { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { ArrowDown, ArrowUp, ImagePlus, ListPlus, Pencil, Plus, Trash2, UtensilsCrossed, X, Flame, Tag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useRestaurantPlan } from '../../context/useRestaurantPlan';
import { Empty, Field, LockedNote, Modal, PageHeader, Spinner, Tabs, Toggle, useConfirm, useToast } from '../../components/ui';
import { cn, fileToDataUrl, formatPrice, friendlyError } from '../../lib/utils';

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
  const blank = { name: '', nameUr: '', description: '', descriptionUr: '', price: '', categoryId: '', image: '', available: true, popular: false, isDeal: false, variants: [] };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    if (open) setF(item ? { ...blank, ...item, price: item.price ?? '', variants: item.variants || [] } : { ...blank, categoryId: defaultCat || cats[0]?.id || '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  const setVariant = (i, k, v) => setF((s) => ({ ...s, variants: s.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));

  const save = async (e) => {
    e.preventDefault();
    if (!f.categoryId) return toast.error('Choose a category first.');
    setBusy(true);
    try {
      const variants = P.has('variants') ? f.variants.filter((v) => v.name.trim() && v.price !== '').map((v) => ({ name: v.name.trim(), price: Number(v.price) })) : [];
      const data = {
        name: f.name.trim(), nameUr: f.nameUr.trim(), description: f.description.trim(), descriptionUr: f.descriptionUr.trim(),
        price: variants.length ? variants[0].price : Number(f.price),
        categoryId: f.categoryId, image: f.image, available: f.available, popular: f.popular,
        isDeal: P.has('deals') ? f.isDeal : false, variants,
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

  return (
    <Modal open={open} onClose={onClose} wide title={item ? 'Edit item' : 'New item'}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button form="item-form" className="btn-primary" disabled={busy}>{busy && <Spinner />} Save item</button></>}>
      <form id="item-form" onSubmit={save} className="space-y-4">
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

        {/* variants */}
        <div>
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
        </div>

        <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">Available <Toggle checked={f.available} onChange={(v) => setF({ ...f, available: v })} label="Available" /></label>
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">Popular <Toggle checked={f.popular} onChange={(v) => setF({ ...f, popular: v })} label="Popular" /></label>
          <label className={cn('flex items-center justify-between gap-3 text-sm font-semibold', !P.has('deals') && 'opacity-50')}>Deal <Toggle disabled={!P.has('deals')} checked={f.isDeal} onChange={(v) => setF({ ...f, isDeal: v })} label="Deal" /></label>
        </div>
        {!P.has('deals') && <LockedNote>Mark items as deals to show them at the top of your menu. Available on higher plans.</LockedNote>}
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
