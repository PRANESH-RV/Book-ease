import { ArrowRight, Clock3, MapPin, Star, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice, getPriceUnit, getServiceImage, getStartingPrice } from '../utils/serviceImages';

function formatTime(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(`1970-01-01T${value}`));
}

function ServiceFacts({ service, categoryCode }) {
  if (categoryCode === 'barber_shop' && service.barber) {
    const offerings = [...(service.barber.offerings || [])]
      .sort((first, second) => Number(first.price) - Number(second.price))
      .slice(0, 2);
    return (
      <div className="mt-4 space-y-2.5 text-sm">
        <p className="flex items-center gap-2 text-slate-600">
          <Clock3 aria-hidden="true" className="shrink-0 text-slate-400" size={15} />
          {formatTime(service.barber.opening_time)} – {formatTime(service.barber.closing_time)}
        </p>
        {offerings.map((offering) => (
          <div className="flex items-center justify-between gap-3" key={offering.id}>
            <span className="truncate text-slate-600">{offering.name}</span>
            <span className="shrink-0 font-medium text-slate-800">{formatPrice(offering.price, service.currency)}</span>
          </div>
        ))}
      </div>
    );
  }

  if (categoryCode === 'hotel' && service.hotel) {
    const roomTypes = service.hotel.room_types || [];
    return (
      <div className="mt-4 space-y-2.5 text-sm">
        {roomTypes.slice(0, 2).map((room) => (
          <div className="flex items-center justify-between gap-3" key={room.id}>
            <span className="min-w-0 truncate text-slate-600">{room.room_type} · up to {room.room_capacity} guests</span>
            <span className="shrink-0 font-medium text-slate-800">{room.total_rooms} rooms</span>
          </div>
        ))}
        {!roomTypes.length && <p className="text-slate-600">Room details available on request</p>}
      </div>
    );
  }

  if (categoryCode === 'function_hall' && service.function_hall) {
    const eventTypes = service.function_hall.event_types || [];
    const facilities = service.function_hall.facilities || [];
    return (
      <div className="mt-4 space-y-3 text-sm">
        <p className="flex items-center gap-2 font-medium text-slate-700">
          <Users aria-hidden="true" className="shrink-0 text-slate-400" size={16} />
          Up to {service.function_hall.capacity} guests
        </p>
        {!!eventTypes.length && (
          <div className="flex flex-wrap gap-1.5">
            {eventTypes.slice(0, 3).map((type) => (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600" key={type}>{type}</span>
            ))}
            {eventTypes.length > 3 && <span className="self-center text-xs text-slate-500">+{eventTypes.length - 3} more</span>}
          </div>
        )}
        {!!facilities.length && <p className="truncate text-xs text-slate-500">{facilities.slice(0, 2).join(' · ')}</p>}
      </div>
    );
  }

  return null;
}

export default function ServiceCard({ service }) {
  const categoryCode = service.category?.code;
  const price = getStartingPrice(service);
  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-indigo-100 hover:shadow-xl hover:shadow-slate-900/10">
      <Link aria-label={`View ${service.business_name}`} className="relative block aspect-[1.65] overflow-hidden bg-slate-100" to={`/services/${service.id}`}>
        <img
          alt={service.images?.[0]?.alt_text || `${service.business_name} in ${service.city}`}
          className="size-full object-cover transition duration-500 group-hover:scale-105"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=85';
          }}
          src={getServiceImage(service)}
        />
        <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
          {service.category?.name || categoryCode?.replaceAll('_', ' ')}
        </span>
        <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow-sm">
          <Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={14} />
          {service.average_rating ? Number(service.average_rating).toFixed(1) : 'New'}
        </span>
      </Link>
      <div className="flex min-h-[230px] flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-slate-950">
              <Link className="transition hover:text-indigo-700" to={`/services/${service.id}`}>{service.business_name}</Link>
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
              <MapPin aria-hidden="true" size={14} /> {service.city}
              <span aria-hidden="true">·</span>
              {service.review_count || 0} {service.review_count === 1 ? 'review' : 'reviews'}
            </p>
          </div>
        </div>
        <ServiceFacts categoryCode={categoryCode} service={service} />
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p>
            <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">Starting at</span>
            <span className="mt-0.5 block text-lg font-bold text-slate-950">
              {formatPrice(price, service.currency)}
              <span className="ml-1 text-xs font-normal text-slate-500">{getPriceUnit(categoryCode)}</span>
            </span>
          </p>
          <Link className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100" to={`/services/${service.id}`}>
            View & book <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>
      </div>
    </article>
  );
}
