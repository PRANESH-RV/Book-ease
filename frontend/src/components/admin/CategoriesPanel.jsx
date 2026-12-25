import { Layers3, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createAdminCategory,
  deleteAdminCategory,
  getAdminCategories,
  updateAdminCategory,
} from '../../services/admin';
import { getApiErrorMessage } from '../../utils/apiErrors';
import {
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
} from './AdminPrimitives';

const supportedCategories = [
  { code: 'barber_shop', label: 'Barber shop' },
  { code: 'hotel', label: 'Hotel' },
  { code: 'function_hall', label: 'Function hall' },
];

export default function CategoriesPanel({ onNotify, onChanged }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = await getAdminCategories({ limit: 100 });
      setCategories(page.results || []);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Categories could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const missing = useMemo(
    () => supportedCategories.filter((item) => !categories.some((category) => category.code === item.code)),
    [categories],
  );

  function openCreate() {
    const first = missing[0];
    setEditor(first ? { code: first.code, name: first.label, description: '' } : null);
  }

  async function saveCategory(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (editor.id) {
        await updateAdminCategory(editor.id, { name: editor.name, description: editor.description });
      } else {
        await createAdminCategory(editor);
      }
      setEditor(null);
      await load();
      onChanged();
      onNotify({ type: 'success', message: 'Category saved.' });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The category could not be saved.'));
    } finally {
      setBusy(false);
    }
  }

  async function removeCategory() {
    if (!confirming) return;
    setBusy(true);
    try {
      await deleteAdminCategory(confirming.id);
      setConfirming(null);
      await load();
      onChanged();
      onNotify({ type: 'success', message: 'Category deleted.' });
    } catch (requestError) {
      setConfirming(null);
      onNotify({ type: 'error', message: getApiErrorMessage(requestError, 'The category could not be deleted.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-950">Service categories</h2>
          <p className="mt-1 text-sm text-slate-500">Control category names and descriptions used throughout the catalog.</p>
        </div>
        <button className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-50" disabled={!missing.length} onClick={openCreate} type="button">
          <Plus size={17} /> Add supported category
        </button>
      </div>
      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-sm leading-6 text-indigo-900">
        BookEase supports barber shops, hotels, and function halls. These booking types are fixed; you can activate, rename, and describe each category here.
      </div>
      {error && <ErrorBlock message={error} onRetry={load} />}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? <LoadingBlock label="Loading categories…" /> : categories.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3 font-semibold">Category</th><th className="px-5 py-3 font-semibold">Code</th><th className="px-5 py-3 font-semibold">Listings</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((category) => (
                  <tr className="hover:bg-slate-50/70" key={category.id}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><Layers3 size={18} /></span>
                        <div><p className="font-semibold text-slate-900">{category.name}</p><p className="mt-0.5 text-xs text-slate-500">{category.description || 'No description provided'}</p></div>
                      </div>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-500">{category.code}</td>
                    <td className="px-5 py-4 font-semibold text-slate-800">{category.service_count || 0}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button aria-label={`Edit ${category.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700" onClick={() => setEditor({ ...category })} type="button"><Pencil size={16} /></button>
                        <button aria-label={`Delete ${category.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700" onClick={() => setConfirming(category)} type="button"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-5"><EmptyBlock message="Add one or more supported categories to start organizing service listings." title="No categories configured" /></div>
        )}
      </section>

      {editor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
          <form aria-labelledby="category-editor-title" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl" onSubmit={saveCategory} role="dialog">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">Catalog setup</p><h3 className="mt-1 text-xl font-semibold text-slate-950" id="category-editor-title">{editor.id ? 'Edit category' : 'Add category'}</h3></div>
              <button aria-label="Close category editor" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => setEditor(null)} type="button"><X size={18} /></button>
            </div>
            {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
            {!editor.id && (
              <label className="mt-5 block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Booking type</span>
                <select className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm" onChange={(event) => {
                  const selected = supportedCategories.find((item) => item.code === event.target.value);
                  setEditor((current) => ({ ...current, code: selected.code, name: selected.label }));
                }} required value={editor.code}>
                  {missing.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
                </select>
              </label>
            )}
            <label className="mt-4 block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Display name</span>
              <input className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" maxLength={80} onChange={(event) => setEditor((current) => ({ ...current, name: event.target.value }))} required value={editor.name} />
            </label>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Description</span>
              <textarea className="min-h-24 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" maxLength={255} onChange={(event) => setEditor((current) => ({ ...current, description: event.target.value }))} value={editor.description} />
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setEditor(null)} type="button">Cancel</button>
              <button className="rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? 'Saving…' : 'Save category'}</button>
            </div>
          </form>
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          busy={busy}
          confirmLabel="Delete category"
          message={`Delete “${confirming.name}”? Categories that still have service listings cannot be deleted.`}
          onCancel={() => setConfirming(null)}
          onConfirm={removeCategory}
          title="Delete this category?"
          tone="rose"
        />
      )}
    </div>
  );
}
