import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getApiErrorMessage } from '../../utils/apiErrors';
import { ConfirmDialog } from './AdminPrimitives';

const weekdays = [
  { value: 0, label: 'Mon' },
  { value: 1, label: 'Tue' },
  { value: 2, label: 'Wed' },
  { value: 3, label: 'Thu' },
  { value: 4, label: 'Fri' },
  { value: 5, label: 'Sat' },
  { value: 6, label: 'Sun' },
];

const emptyBarber = () => ({
  working_days: [0, 1, 2, 3, 4, 5],
  opening_time: '09:00',
  closing_time: '18:00',
  offerings: [{ name: '', description: '', duration_minutes: 30, price: '' }],
  staff: [{ full_name: '', is_available: true }],
});
const emptyHotel = () => ({
  room_types: [{ room_type: '', room_capacity: 2, price_per_night: '', total_rooms: 1 }],
});
const emptyHall = () => ({
  capacity: 100,
  event_types: ['Wedding'],
  price_per_event: '',
  facilities: [''],
});

function initialForm(service, categories) {
  const category = categories.find((item) => item.id === service?.category) || categories[0];
  return {
    category: category ? String(category.id) : '',
    business_name: service?.business_name || '',
    description: service?.description || '',
    address: service?.address || '',
    city: service?.city || '',
    time_zone: service?.time_zone || 'UTC',
    price: service?.price || '',
    currency: service?.currency || 'USD',
    contact_name: service?.contact_name || '',
    contact_email: service?.contact_email || '',
    contact_phone: service?.contact_phone || '',
    availability_status: service?.availability_status || 'AVAILABLE',
    barber: service?.barber || emptyBarber(),
    hotel: service?.hotel || emptyHotel(),
    function_hall: service?.function_hall || emptyHall(),
  };
}

function Field({ className = '', label, ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <input
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
        {...props}
      />
    </label>
  );
}

function SelectField({ label, children, ...props }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <select
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

function SectionTitle({ children }) {
  return <h3 className="border-b border-slate-100 pb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{children}</h3>;
}

function ServiceCategoryFields({ category, value, onChange }) {
  const update = (field, next) => onChange({ ...value, [field]: next });
  const updateItem = (listName, index, field, next) => {
    update(listName, value[listName].map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: next } : item
    )));
  };
  const removeItem = (listName, index) => update(
    listName,
    value[listName].filter((_, itemIndex) => itemIndex !== index),
  );
  const addItem = (listName, item) => update(listName, [...value[listName], item]);

  if (category === 'barber_shop') {
    return (
      <div className="space-y-5">
        <SectionTitle>Working hours and appointments</SectionTitle>
        <div>
          <span className="mb-2 block text-sm font-medium text-slate-700">Open days</span>
          <div className="flex flex-wrap gap-2">
            {weekdays.map((day) => {
              const selected = value.working_days.includes(day.value);
              return (
                <button
                  aria-pressed={selected}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${selected ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  key={day.value}
                  onClick={() => update(
                    'working_days',
                    selected
                      ? value.working_days.filter((weekday) => weekday !== day.value)
                      : [...value.working_days, day.value].sort(),
                  )}
                  type="button"
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Opening time" onChange={(event) => update('opening_time', event.target.value)} required type="time" value={String(value.opening_time).slice(0, 5)} />
          <Field label="Closing time" onChange={(event) => update('closing_time', event.target.value)} required type="time" value={String(value.closing_time).slice(0, 5)} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-800">Service offerings</p>
          <button className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => addItem('offerings', { name: '', description: '', duration_minutes: 30, price: '' })} type="button"><Plus size={15} /> Add offering</button>
        </div>
        {value.offerings.map((item, index) => (
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_0.6fr_0.7fr_auto]" key={item.id || `offering-${index}`}>
            <Field aria-label="Offering name" onChange={(event) => updateItem('offerings', index, 'name', event.target.value)} placeholder="Classic cut" required value={item.name} />
            <Field aria-label="Description" onChange={(event) => updateItem('offerings', index, 'description', event.target.value)} placeholder="Description" value={item.description || ''} />
            <Field aria-label="Duration in minutes" min={1} onChange={(event) => updateItem('offerings', index, 'duration_minutes', Number(event.target.value))} required type="number" value={item.duration_minutes} />
            <Field aria-label="Price" min="0" onChange={(event) => updateItem('offerings', index, 'price', event.target.value)} required step="0.01" type="number" value={item.price} />
            <button aria-label="Remove offering" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" onClick={() => removeItem('offerings', index)} type="button"><Trash2 size={17} /></button>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-800">Barber team</p>
          <button className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => addItem('staff', { full_name: '', is_available: true })} type="button"><Plus size={15} /> Add barber</button>
        </div>
        {value.staff.map((item, index) => (
          <div className="flex items-center gap-3" key={item.id || `staff-${index}`}>
            <Field className="flex-1" aria-label="Barber name" onChange={(event) => updateItem('staff', index, 'full_name', event.target.value)} placeholder="Barber name" required value={item.full_name} />
            <label className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-600"><input checked={item.is_available} onChange={(event) => updateItem('staff', index, 'is_available', event.target.checked)} type="checkbox" />Available</label>
            <button aria-label="Remove barber" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" onClick={() => removeItem('staff', index)} type="button"><Trash2 size={17} /></button>
          </div>
        ))}
      </div>
    );
  }

  if (category === 'hotel') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <SectionTitle>Room types and inventory</SectionTitle>
          <button className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => addItem('room_types', { room_type: '', room_capacity: 2, price_per_night: '', total_rooms: 1 })} type="button"><Plus size={15} /> Add room type</button>
        </div>
        {value.room_types.map((item, index) => (
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-[1.1fr_0.7fr_0.8fr_0.7fr_auto]" key={item.id || `room-${index}`}>
            <Field aria-label="Room name" onChange={(event) => updateItem('room_types', index, 'room_type', event.target.value)} placeholder="Deluxe suite" required value={item.room_type} />
            <Field aria-label="Guest capacity" min={1} onChange={(event) => updateItem('room_types', index, 'room_capacity', Number(event.target.value))} required type="number" value={item.room_capacity} />
            <Field aria-label="Price per night" min="0" onChange={(event) => updateItem('room_types', index, 'price_per_night', event.target.value)} required step="0.01" type="number" value={item.price_per_night} />
            <Field aria-label="Number of rooms" min={1} onChange={(event) => updateItem('room_types', index, 'total_rooms', Number(event.target.value))} required type="number" value={item.total_rooms} />
            <button aria-label="Remove room type" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" onClick={() => removeItem('room_types', index)} type="button"><Trash2 size={17} /></button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionTitle>Event capacity, pricing, and facilities</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Guest capacity" min={1} onChange={(event) => update('capacity', Number(event.target.value))} required type="number" value={value.capacity} />
        <Field label="Price per event" min="0" onChange={(event) => update('price_per_event', event.target.value)} required step="0.01" type="number" value={value.price_per_event} />
      </div>
      <Field
        label="Event types (comma-separated)"
        onChange={(event) => update('event_types', event.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
        placeholder="Wedding, Conference, Birthday"
        value={value.event_types.join(', ')}
      />
      <Field
        label="Facilities (comma-separated)"
        onChange={(event) => update('facilities', event.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
        placeholder="Parking, Catering, Sound system"
        value={value.facilities.join(', ')}
      />
    </div>
  );
}

export default function ServiceEditor({
  service,
  categories,
  busy,
  onClose,
  onSave,
  onDeleteImage,
}) {
  const [form, setForm] = useState(() => initialForm(service, categories));
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [imageToDelete, setImageToDelete] = useState(null);
  const [isDeletingImage, setIsDeletingImage] = useState(false);
  const selectedCategory = useMemo(
    () => categories.find((item) => item.id === Number(form.category)),
    [categories, form.category],
  );

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function changeCategory(event) {
    const category = categories.find((item) => item.id === Number(event.target.value));
    setForm((current) => ({
      ...current,
      category: event.target.value,
      barber: category?.code === 'barber_shop' ? emptyBarber() : current.barber,
      hotel: category?.code === 'hotel' ? emptyHotel() : current.hotel,
      function_hall: category?.code === 'function_hall' ? emptyHall() : current.function_hall,
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setIsSaving(true);
    const payload = {
      ...form,
      category: Number(form.category),
      price: String(form.price),
      ...(selectedCategory?.code === 'barber_shop' ? { barber: form.barber } : {}),
      ...(selectedCategory?.code === 'hotel' ? { hotel: form.hotel } : {}),
      ...(selectedCategory?.code === 'function_hall' ? { function_hall: form.function_hall } : {}),
    };
    delete payload.images;
    try {
      await onSave(payload, files);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The service could not be saved. Please check the details and try again.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteImage() {
    if (!imageToDelete) return;
    setIsDeletingImage(true);
    try {
      await onDeleteImage(imageToDelete.id);
      setImageToDelete(null);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The image could not be removed.'));
      setImageToDelete(null);
    } finally {
      setIsDeletingImage(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-5" role="presentation">
      <section
        aria-labelledby="service-editor-title"
        aria-modal="true"
        className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        role="dialog"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">Service management</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-950" id="service-editor-title">{service ? 'Edit listing' : 'Add a service'}</h2>
          </div>
          <button aria-label="Close editor" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" onClick={onClose} type="button"><X size={19} /></button>
        </header>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7">
            {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
            <section className="space-y-4">
              <SectionTitle>Listing information</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Category</span>
                  <select className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm" onChange={changeCategory} required value={form.category}>
                    <option value="">Select category</option>
                    {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Listing availability</span>
                  <select className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm" name="availability_status" onChange={updateField} value={form.availability_status}>
                    <option value="AVAILABLE">Available</option><option value="UNAVAILABLE">Unavailable</option><option value="INACTIVE">Inactive</option>
                  </select>
                </label>
                <Field className="sm:col-span-2" label="Business name" name="business_name" onChange={updateField} required value={form.business_name} />
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Description</span>
                  <textarea className="min-h-24 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" name="description" onChange={updateField} required value={form.description} />
                </label>
                <Field label="Street address" name="address" onChange={updateField} required value={form.address} />
                <Field label="City" name="city" onChange={updateField} required value={form.city} />
                <Field label="Time zone (IANA)" name="time_zone" onChange={updateField} placeholder="America/New_York" required value={form.time_zone} />
                <div className="grid grid-cols-[1fr_100px] gap-3">
                  <Field label="Starting price" min="0" name="price" onChange={updateField} required step="0.01" type="number" value={form.price} />
                  <Field label="Currency" maxLength={3} name="currency" onChange={updateField} required value={form.currency} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Contact name" name="contact_name" onChange={updateField} value={form.contact_name} />
                <Field label="Contact email" name="contact_email" onChange={updateField} type="email" value={form.contact_email} />
                <Field label="Contact phone" name="contact_phone" onChange={updateField} value={form.contact_phone} />
              </div>
            </section>

            {selectedCategory && (
              <section className="space-y-4">
                <ServiceCategoryFields
                  category={selectedCategory.code}
                  onChange={(value) => setForm((current) => ({ ...current, [selectedCategory.code === 'barber_shop' ? 'barber' : selectedCategory.code === 'hotel' ? 'hotel' : 'function_hall']: value }))}
                  value={form[selectedCategory.code === 'barber_shop' ? 'barber' : selectedCategory.code === 'hotel' ? 'hotel' : 'function_hall']}
                />
              </section>
            )}

            <section className="space-y-4">
              <div className="flex items-center gap-2"><ImagePlus className="text-indigo-600" size={18} /><SectionTitle>Service images</SectionTitle></div>
              {service?.images?.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {service.images.map((image) => (
                    <div className="relative overflow-hidden rounded-xl border border-slate-200" key={image.id || image.storage_key}>
                      <img alt={image.alt_text || ''} className="h-24 w-full object-cover" src={image.storage_key} />
                      <button
                        aria-label="Delete service image"
                        className="absolute right-2 top-2 rounded-lg bg-white/90 p-1.5 text-rose-700 shadow hover:bg-white"
                        onClick={() => setImageToDelete(image)}
                        type="button"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <label className="block rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600">
                <span className="mb-2 block font-medium text-slate-800">Upload JPG, PNG, WEBP, or GIF images (5 MB max each)</span>
                <input accept="image/jpeg,image/png,image/webp,image/gif" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700" multiple onChange={(event) => setFiles(Array.from(event.target.files || []))} type="file" />
                {files.length > 0 && <span className="mt-2 block text-xs text-slate-500">{files.length} image{files.length === 1 ? '' : 's'} selected</span>}
              </label>
            </section>
          </div>
          <footer className="flex justify-end gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:px-7">
            <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
            <button className="rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60" disabled={busy || isSaving || !categories.length} type="submit">
              {isSaving ? 'Saving…' : service ? 'Save changes' : 'Create service'}
            </button>
          </footer>
        </form>
      </section>
      {imageToDelete && (
        <ConfirmDialog
          busy={isDeletingImage}
          confirmLabel="Delete image"
          message="This image will be removed from the service listing."
          onCancel={() => setImageToDelete(null)}
          onConfirm={deleteImage}
          title="Delete this image?"
          tone="rose"
        />
      )}
    </div>
  );
}
