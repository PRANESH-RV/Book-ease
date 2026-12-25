import { Building2, Image, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  createAdminService,
  deleteAdminService,
  deleteAdminServiceImage,
  getAdminCategories,
  getAdminServices,
  updateAdminService,
  uploadAdminServiceImage,
} from '../../services/admin';
import { getApiErrorMessage } from '../../utils/apiErrors';
import ServiceEditor from './ServiceEditor';
import {
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PaginationBar,
  StatusBadge,
} from './AdminPrimitives';

const categoryName = (service, categories) => (
  categories.find((category) => category.id === service.category)?.name || 'Uncategorized'
);

function formatPrice(amount, currency) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
  } catch {
    return `${Number(amount).toLocaleString()} ${currency}`;
  }
}

export default function ServicesPanel({ onNotify, onChanged }) {
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [count, setCount] = useState(0);
  const [filters, setFilters] = useState({ search: '', category: '', availability_status: '' });
  const [appliedFilters, setAppliedFilters] = useState({});
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const limit = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [categoryPage, servicePage] = await Promise.all([
        getAdminCategories({ limit: 100 }),
        getAdminServices({ ...appliedFilters, limit, offset }),
      ]);
      setCategories(categoryPage.results || []);
      setServices(servicePage.results || []);
      setCount(servicePage.count || 0);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Services could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, offset]);

  useEffect(() => { load(); }, [load]);

  function applyFilters(event) {
    event.preventDefault();
    setOffset(0);
    setAppliedFilters({ ...filters });
  }

  async function saveService(payload, files) {
    setBusy(true);
    try {
      const saved = editor?.id
        ? await updateAdminService(editor.id, payload)
        : await createAdminService(payload);
      let uploadFailed = false;
      for (const file of files) {
        try {
          await uploadAdminServiceImage(saved.id, file);
        } catch {
          uploadFailed = true;
        }
      }
      await load();
      onChanged();
      setEditor(null);
      onNotify(
        uploadFailed
          ? { type: 'error', message: 'The service was saved, but one or more images could not be uploaded. Edit the listing to retry.' }
          : { type: 'success', message: editor?.id ? 'Service changes saved.' : 'Service created.' },
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeService() {
    if (!confirming) return;
    setBusy(true);
    try {
      await deleteAdminService(confirming.id);
      setConfirming(null);
      await load();
      onChanged();
      onNotify({ type: 'success', message: 'Service removed.' });
    } catch (requestError) {
      setConfirming(null);
      onNotify({ type: 'error', message: getApiErrorMessage(requestError, 'The service could not be deleted.') });
    } finally {
      setBusy(false);
    }
  }

  async function removeImage(imageId) {
    await deleteAdminServiceImage(editor.id, imageId);
    setEditor((current) => ({
      ...current,
      images: current.images.filter((image) => image.id !== imageId),
    }));
    await load();
    onChanged();
    onNotify({ type: 'success', message: 'Service image deleted.' });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-950">Services</h2>
          <p className="mt-1 text-sm text-slate-500">Manage listings, category details, prices, photos, and availability.</p>
        </div>
        <button className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800" onClick={() => setEditor({})} type="button">
          <Plus size={17} /> Add service
        </button>
      </div>

      <form className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_190px_190px_auto]" onSubmit={applyFilters}>
        <label className="relative block">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search business, city, address" value={filters.search} />
        </label>
        <select aria-label="Filter by category" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700" onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))} value={filters.category}>
          <option value="">All categories</option>
          {categories.map((item) => <option key={item.id} value={item.code}>{item.name}</option>)}
        </select>
        <select aria-label="Filter by availability" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700" onChange={(event) => setFilters((current) => ({ ...current, availability_status: event.target.value }))} value={filters.availability_status}>
          <option value="">All availability</option><option value="AVAILABLE">Available</option><option value="UNAVAILABLE">Unavailable</option><option value="INACTIVE">Inactive</option>
        </select>
        <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50" type="submit">Apply filters</button>
      </form>

      {error && <ErrorBlock message={error} onRetry={load} />}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <p className="text-sm font-semibold text-slate-900">{count.toLocaleString()} listings</p>
          <span className="text-xs text-slate-500">Prices shown in each service currency</span>
        </div>
        {loading ? <LoadingBlock label="Loading service listings…" /> : services.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3 font-semibold">Listing</th><th className="px-5 py-3 font-semibold">Category</th><th className="px-5 py-3 font-semibold">Price</th><th className="px-5 py-3 font-semibold">Availability</th><th className="px-5 py-3 font-semibold">Images</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {services.map((service) => (
                  <tr className="hover:bg-slate-50/70" key={service.id}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                          {service.images?.[0]?.storage_key ? <img alt="" className="size-full object-cover" src={service.images[0].storage_key} /> : <Building2 size={18} />}
                        </span>
                        <div><p className="font-semibold text-slate-900">{service.business_name}</p><p className="mt-0.5 text-xs text-slate-500">{service.city} · {service.address}</p></div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{categoryName(service, categories)}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">{formatPrice(service.price, service.currency)}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={service.availability_status} /></td>
                    <td className="px-5 py-3.5"><span className="inline-flex items-center gap-1.5 text-slate-600"><Image size={15} />{service.images?.length || 0}</span></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button aria-label={`Edit ${service.business_name}`} className="rounded-lg p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-700" onClick={() => setEditor(service)} type="button"><Pencil size={16} /></button>
                        <button aria-label={`Delete ${service.business_name}`} className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700" onClick={() => setConfirming(service)} type="button"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar count={count} limit={limit} offset={offset} onChange={setOffset} />
          </div>
        ) : (
          <div className="p-5"><EmptyBlock message="Create a listing to begin accepting reservations." title="No services found" /></div>
        )}
      </section>

      {editor && (
        <ServiceEditor
          busy={busy}
          categories={categories}
          onClose={() => setEditor(null)}
          onDeleteImage={removeImage}
          onSave={saveService}
          service={editor.id ? editor : null}
        />
      )}
      {confirming && (
        <ConfirmDialog
          busy={busy}
          confirmLabel="Delete service"
          message={`Delete “${confirming.business_name}”? Services with booking history cannot be deleted; mark them inactive instead.`}
          onCancel={() => setConfirming(null)}
          onConfirm={removeService}
          title="Delete this service?"
          tone="rose"
        />
      )}
    </div>
  );
}
