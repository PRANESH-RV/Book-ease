import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createBooking, getBookingAvailability } from '../services/bookings';
import { getApiErrorMessage } from '../utils/apiErrors';
import { formatPrice } from '../utils/serviceImages';

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100';
const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700';

function SelectField({ label, value, onChange, options, required = true, disabled = false }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <select className={inputClass} disabled={disabled} onChange={onChange} required={required} value={value}>
        <option value="">Choose {label.toLowerCase()}</option>
        {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
  );
}

function DateField({ label, value, onChange, min, required = true }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input className={inputClass} min={min} onChange={onChange} required={required} type="date" value={value} />
    </label>
  );
}

function TextField({ label, value, onChange, type = 'text', min, max, step }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input className={inputClass} max={max} min={min} onChange={onChange} required step={step} type={type} value={value} />
    </label>
  );
}

export default function BookingRequestForm({ service }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    offering: '',
    room: '',
    start_date: '',
    end_date: '',
    slot: '',
    start_time: '',
    duration_hours: '4',
    number_of_guests: '1',
    rooms_reserved: '1',
    event_type: '',
  });
  const [error, setError] = useState('');
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState('');
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const category = service.category.code;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const setField = (name) => (event) => setForm((current) => ({
    ...current,
    [name]: event.target.value,
    ...(name === 'offering' || (name === 'start_date' && category === 'barber_shop') ? { slot: '' } : {}),
  }));
  const offerings = service.barber?.offerings || [];
  const rooms = service.hotel?.room_types || [];
  const availableSlots = availability?.available_slots || [];
  const selectedSlot = availableSlots.find((slot) => form.slot === `${slot.barber_staff}:${slot.start_time}`);

  useEffect(() => {
    let params;
    if (category === 'barber_shop' && form.offering && form.start_date) {
      params = {
        service: service.id,
        booking_category: category,
        start_date: form.start_date,
        barber_offering: form.offering,
      };
    } else if (category === 'hotel' && form.room && form.start_date && form.end_date) {
      params = {
        service: service.id,
        booking_category: category,
        start_date: form.start_date,
        end_date: form.end_date,
        hotel_room_type: form.room,
        rooms_reserved: form.rooms_reserved,
        number_of_guests: form.number_of_guests,
      };
    } else if (
      category === 'function_hall'
      && form.event_type
      && form.start_date
      && form.start_time
      && Number(form.duration_hours) > 0
    ) {
      params = {
        service: service.id,
        booking_category: category,
        start_date: form.start_date,
        start_time: form.start_time,
        duration_minutes: Math.round(Number(form.duration_hours) * 60),
        number_of_guests: form.number_of_guests,
        event_type: form.event_type,
      };
    }

    if (!params) {
      setAvailability(null);
      setAvailabilityError('');
      setIsCheckingAvailability(false);
      return undefined;
    }

    const controller = new AbortController();
    setAvailability(null);
    setAvailabilityError('');
    setIsCheckingAvailability(true);
    getBookingAvailability(params, controller.signal)
      .then(setAvailability)
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setAvailabilityError(getApiErrorMessage(requestError, 'Availability could not be checked. Please try again.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsCheckingAvailability(false);
      });
    return () => controller.abort();
  }, [
    category,
    form.duration_hours,
    form.end_date,
    form.event_type,
    form.number_of_guests,
    form.offering,
    form.room,
    form.rooms_reserved,
    form.start_date,
    form.start_time,
    service.id,
  ]);

  if (!user) {
    return (
      <section className="rounded-2xl border border-indigo-100 bg-indigo-50 p-6">
        <h2 className="text-lg font-semibold text-slate-950">Ready when you are</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Sign in to choose your details and request a booking.</p>
        <Link className="mt-5 inline-flex rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800" state={{ from: location }} to="/login">Sign in to book</Link>
      </section>
    );
  }

  if (user.role !== 'CUSTOMER') {
    return <p className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">Booking requests are available to customer accounts.</p>;
  }

  const canSubmit = !isSubmitting
    && !isCheckingAvailability
    && (category === 'barber_shop'
      ? Boolean(selectedSlot)
      : Boolean(availability?.available));
  const quote = category === 'barber_shop' ? selectedSlot?.price : availability?.total_price;
  const submitLabel = category === 'barber_shop'
    ? 'Confirm appointment'
    : category === 'hotel'
      ? 'Confirm reservation'
      : 'Confirm event booking';

  async function submitBooking(event) {
    event.preventDefault();
    setError('');
    if (!canSubmit) return;
    setIsSubmitting(true);
    const payload = {
      service: service.id,
      booking_category: category,
      start_date: form.start_date,
      number_of_guests: Number(form.number_of_guests),
    };

    if (category === 'barber_shop') {
      payload.barber_offering = Number(form.offering);
      payload.barber_staff = selectedSlot.barber_staff;
      payload.start_time = selectedSlot.start_time;
    } else if (category === 'hotel') {
      payload.hotel_room_type = Number(form.room);
      payload.end_date = form.end_date;
      payload.rooms_reserved = Number(form.rooms_reserved);
    } else {
      payload.end_date = availability.end_date;
      payload.start_time = form.start_time;
      payload.end_time = availability.end_time;
      payload.event_type = form.event_type;
    }

    try {
      const booking = await createBooking(payload);
      navigate(`/bookings?created=1&reference=${encodeURIComponent(booking.reference)}`);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'We could not confirm your reservation. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700">Reserve your time</p>
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-950">Make it yours</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">We’ll check live availability and confirm your reservation.</p>
      </div>
      {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {availabilityError && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{availabilityError}</p>}
      <form className="mt-5 space-y-4" onSubmit={submitBooking}>
        {category === 'barber_shop' && (
          <SelectField label="Service" onChange={setField('offering')} options={offerings.map((item) => ({ id: item.id, label: `${item.name} · ${item.duration_minutes} min · ${formatPrice(item.price, service.currency)}` }))} value={form.offering} />
        )}
        {category === 'hotel' && (
          <>
            <SelectField label="Room type" onChange={setField('room')} options={rooms.map((room) => ({ id: room.id, label: `${room.room_type} · up to ${room.room_capacity} guests · ${formatPrice(room.price_per_night, service.currency)}/night` }))} value={form.room} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Guests" max={50} min={1} onChange={setField('number_of_guests')} type="number" value={form.number_of_guests} />
              <TextField label="Rooms" max={20} min={1} onChange={setField('rooms_reserved')} type="number" value={form.rooms_reserved} />
            </div>
          </>
        )}
        {category === 'function_hall' && (
          <>
            {service.function_hall?.event_types?.length ? (
              <SelectField label="Event type" onChange={setField('event_type')} options={service.function_hall.event_types.map((item) => ({ id: item, label: item }))} value={form.event_type} />
            ) : (
              <TextField label="Event type" onChange={setField('event_type')} value={form.event_type} />
            )}
            <TextField label="Guests" max={service.function_hall?.capacity || 10000} min={1} onChange={setField('number_of_guests')} type="number" value={form.number_of_guests} />
          </>
        )}
        {category === 'barber_shop' && (
          <>
            <DateField label="Appointment date" min={today} onChange={setField('start_date')} value={form.start_date} />
            <SelectField
              disabled={!availableSlots.length || isCheckingAvailability}
              label={isCheckingAvailability ? 'Loading time slots' : 'Available appointment'}
              onChange={setField('slot')}
              options={availableSlots.map((slot) => ({
                id: `${slot.barber_staff}:${slot.start_time}`,
                label: `${slot.start_time} – ${slot.end_time} · ${slot.barber_staff_name}`,
              }))}
              value={form.slot}
            />
            {!isCheckingAvailability && form.start_date && form.offering && !availabilityError && !availableSlots.length && (
              <p className="text-sm text-slate-500" role="status">No appointments are available on this date. Try another day.</p>
            )}
          </>
        )}
        {category === 'hotel' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField label="Check-in" min={today} onChange={setField('start_date')} value={form.start_date} />
            <DateField label="Check-out" min={form.start_date || today} onChange={setField('end_date')} value={form.end_date} />
          </div>
        )}
        {category === 'function_hall' && (
          <>
            <DateField label="Event date" min={today} onChange={setField('start_date')} value={form.start_date} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Start time" onChange={setField('start_time')} type="time" value={form.start_time} />
              <TextField label="Duration (hours)" max={24} min={0.5} onChange={setField('duration_hours')} step={0.5} type="number" value={form.duration_hours} />
            </div>
          </>
        )}
        {isCheckingAvailability && <p className="text-sm text-slate-500" role="status">Checking availability…</p>}
        {availability && category === 'hotel' && (
          <p className={`rounded-xl px-4 py-3 text-sm ${availability.available ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`} role="status">
            {availability.available
              ? `${availability.nights} ${availability.nights === 1 ? 'night' : 'nights'} · ${availability.available_rooms} rooms available`
              : `Only ${availability.available_rooms} ${availability.available_rooms === 1 ? 'room is' : 'rooms are'} available for these dates.`}
          </p>
        )}
        {availability && category === 'function_hall' && (
          <p className={`rounded-xl px-4 py-3 text-sm ${availability.available ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`} role="status">
            {availability.available ? `Available · Capacity ${availability.capacity} guests` : 'This hall is already booked for that time.'}
          </p>
        )}
        {quote && (
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
            <span className="text-sm font-medium text-slate-600">{category === 'function_hall' ? 'Event price' : 'Total price'}</span>
            <span className="text-lg font-bold text-slate-950">{formatPrice(quote, availability?.currency || service.currency)}</span>
          </div>
        )}
        <button className="w-full rounded-xl bg-indigo-700 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={!canSubmit} type="submit">
          {isSubmitting ? 'Confirming…' : submitLabel}
        </button>
        <p className="text-center text-xs leading-5 text-slate-500">Availability and total price are verified again by BookEase when you confirm.</p>
      </form>
    </section>
  );
}
