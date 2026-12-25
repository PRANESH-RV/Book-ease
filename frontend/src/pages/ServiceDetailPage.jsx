import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Clock3, MapPin, Phone, Star, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import PageIntro from '../components/PageIntro';
import ServiceCardSkeleton from '../components/ServiceCardSkeleton';
import StatePanel from '../components/StatePanel';
import BookingRequestForm from './BookingRequestForm';
import { useAuth } from '../context/AuthContext';
import { createServiceReview, getService, getServiceReviews } from '../services/catalog';
import { getMyBookings } from '../services/bookings';
import { getApiErrorMessage } from '../utils/apiErrors';
import { formatPrice, getPriceUnit, getServiceImage } from '../utils/serviceImages';

function formatTime(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(`1970-01-01T${value}`));
}

function ServiceHighlights({ service }) {
  const code = service.category.code;
  if (code === 'barber_shop' && service.barber) {
    return (
      <div className="mt-7 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Working hours</p><p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-slate-900"><Clock3 aria-hidden="true" size={16} /> {formatTime(service.barber.opening_time)} – {formatTime(service.barber.closing_time)}</p></div>
        <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Services</p><p className="mt-2 text-sm font-semibold text-slate-900">{service.barber.offerings.length} {service.barber.offerings.length === 1 ? 'offering' : 'offerings'} available</p></div>
      </div>
    );
  }
  if (code === 'hotel' && service.hotel) {
    return (
      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        {service.hotel.room_types.map((room) => <div className="rounded-xl bg-slate-50 p-4" key={room.id}><p className="font-semibold text-slate-950">{room.room_type}</p><p className="mt-1 text-sm text-slate-600">Up to {room.room_capacity} guests · {room.total_rooms} rooms</p><p className="mt-3 font-semibold text-indigo-700">{formatPrice(room.price_per_night, service.currency)} <span className="text-xs font-normal text-slate-500">/ night</span></p></div>)}
      </div>
    );
  }
  if (code === 'function_hall' && service.function_hall) {
    return (
      <div className="mt-7 space-y-5">
        <div className="flex flex-wrap gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700"><Users aria-hidden="true" size={16} /> Up to {service.function_hall.capacity} guests</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700">{formatPrice(service.function_hall.price_per_event, service.currency)} / event</span>
        </div>
        {!!service.function_hall.event_types?.length && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Events hosted</p><div className="mt-2 flex flex-wrap gap-2">{service.function_hall.event_types.map((type) => <span className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700" key={type}>{type}</span>)}</div></div>}
        {!!service.function_hall.facilities?.length && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Facilities</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{service.function_hall.facilities.map((facility) => <span className="inline-flex items-center gap-2 text-sm text-slate-700" key={facility}><Check aria-hidden="true" className="text-emerald-600" size={15} /> {facility}</span>)}</div></div>}
      </div>
    );
  }
  return <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">More service details are being added. Contact the business for current options.</p>;
}

export default function ServiceDetailPage() {
  const { serviceId } = useParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [service, setService] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [reviews, setReviews] = useState({ count: 0, results: [], has_reviewed: false });
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewReload, setReviewReload] = useState(0);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewText, setReviewText] = useState('');
  const [hasCompletedBooking, setHasCompletedBooking] = useState(false);
  const [isCheckingBooking, setIsCheckingBooking] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    getService(serviceId, controller.signal)
      .then(setService)
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.response?.status === 404 ? 'This service is no longer available.' : 'We could not load this service. Please try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [serviceId, reload]);

  useEffect(() => {
    const controller = new AbortController();
    setReviewError('');
    getServiceReviews(serviceId, reviewPage, controller.signal)
      .then(setReviews)
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setReviewError(getApiErrorMessage(requestError, 'Customer reviews could not be loaded.'));
        }
      });
    return () => controller.abort();
  }, [serviceId, reviewPage, reviewReload]);

  useEffect(() => {
    if (isAuthLoading || user?.role !== 'CUSTOMER') {
      setHasCompletedBooking(false);
      return undefined;
    }
    const controller = new AbortController();
    setIsCheckingBooking(true);
    getMyBookings(controller.signal)
      .then((bookings) => {
        setHasCompletedBooking(bookings.some((booking) => (
          String(booking.service.id) === String(serviceId)
          && booking.status === 'COMPLETED'
        )));
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasCompletedBooking(false);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsCheckingBooking(false);
      });
    return () => controller.abort();
  }, [user, isAuthLoading, serviceId]);

  async function submitReview(event) {
    event.preventDefault();
    setReviewError('');
    setReviewSuccess('');
    setIsSubmittingReview(true);
    try {
      await createServiceReview(serviceId, {
        rating: Number(reviewRating),
        review: reviewText.trim(),
      });
      setReviewText('');
      setReviewPage(1);
      setReviewSuccess('Thanks for sharing your experience.');
      setReviewReload((value) => value + 1);
      setReload((value) => value + 1);
    } catch (requestError) {
      setReviewError(getApiErrorMessage(requestError, 'Your review could not be saved.'));
    } finally {
      setIsSubmittingReview(false);
    }
  }

  if (isLoading) {
    return <main className="mx-auto min-h-[65vh] max-w-7xl px-5 py-12 sm:px-8"><ServiceCardSkeleton count={1} /></main>;
  }
  if (error || !service) {
    return <main className="mx-auto min-h-[65vh] max-w-3xl px-5 py-14 sm:px-8"><StatePanel description={error || 'This service is not available.'} onRetry={() => setReload((value) => value + 1)} title="Service details unavailable" /><Link className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700" to="/services"><ArrowLeft aria-hidden="true" size={16} /> Back to services</Link></main>;
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12">
      <Link className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-indigo-700" to="/services"><ArrowLeft aria-hidden="true" size={16} /> All services</Link>
      <div className="grid gap-9 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <div className="relative overflow-hidden rounded-3xl bg-slate-100">
            <img
              alt={service.images?.[0]?.alt_text || service.business_name}
              className="aspect-[1.75] w-full object-cover sm:aspect-[1.9]"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=85';
              }}
              src={getServiceImage(service)}
            />
            <span className="absolute left-5 top-5 rounded-full bg-white/95 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm">{service.category.name}</span>
          </div>
          <div className="mt-7">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700">{service.category.name}</p>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700"><Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={15} /> {service.average_rating ? Number(service.average_rating).toFixed(1) : 'New'} <span className="font-normal text-slate-500">({service.review_count} reviews)</span></p>
            </div>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{service.business_name}</h1>
            <p className="mt-3 inline-flex items-center gap-2 text-sm text-slate-600"><MapPin aria-hidden="true" size={16} /> {service.address}, {service.city}</p>
            <p className="mt-5 max-w-3xl whitespace-pre-line text-base leading-7 text-slate-600">{service.description}</p>
            <ServiceHighlights service={service} />
            {(service.contact_phone || service.contact_email) && (
              <div className="mt-7 rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Questions before booking?</p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {service.contact_phone && <a className="inline-flex items-center gap-2 text-slate-700 hover:text-indigo-700" href={`tel:${service.contact_phone}`}><Phone aria-hidden="true" size={15} /> {service.contact_phone}</a>}
                  {service.contact_email && <a className="text-indigo-700 hover:underline" href={`mailto:${service.contact_email}`}>{service.contact_email}</a>}
                </div>
              </div>
            )}
          </div>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="mb-4 flex items-end justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Starting from</p><p className="mt-1 text-2xl font-bold text-slate-950">{formatPrice(service.price, service.currency)}<span className="ml-1 text-xs font-medium text-slate-500">{getPriceUnit(service.category.code)}</span></p></div>
            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">{service.availability_status === 'AVAILABLE' ? 'Available' : 'Unavailable'}</span>
          </div>
          <BookingRequestForm service={service} />
        </aside>
      </div>
      <section className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]" aria-labelledby="reviews-title">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-950" id="reviews-title">Customer reviews</h2>
              <p className="mt-1 text-sm text-slate-500">{reviews.count} {reviews.count === 1 ? 'review' : 'reviews'} from BookEase customers</p>
            </div>
            <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700"><Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={15} /> {service.average_rating ? Number(service.average_rating).toFixed(1) : 'New'} average</p>
          </div>
          {reviewError && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{reviewError}</p>}
          {reviewSuccess && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{reviewSuccess}</p>}
          {reviews.results.length ? (
            <div className="mt-5 space-y-3">
              {reviews.results.map((review) => (
                <article className="rounded-2xl border border-slate-200 bg-white p-5" key={review.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{review.reviewer_name}</p>
                    <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700"><Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={14} /> {review.rating}/5</p>
                  </div>
                  <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{review.review}</p>
                  <p className="mt-3 text-xs text-slate-400">{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(review.created_at))}</p>
                </article>
              ))}
              {reviews.count > 8 && (
                <div className="flex items-center justify-center gap-4 pt-2">
                  <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40" disabled={reviewPage <= 1} onClick={() => setReviewPage((page) => page - 1)} type="button">Previous</button>
                  <span className="text-sm text-slate-500">Page {reviewPage} of {Math.ceil(reviews.count / 8)}</span>
                  <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40" disabled={reviewPage >= Math.ceil(reviews.count / 8)} onClick={() => setReviewPage((page) => page + 1)} type="button">Next</button>
                </div>
              )}
            </div>
          ) : !reviewError && (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">No reviews yet. Be the first to share your experience after your booking is completed.</p>
          )}
        </div>
        {user?.role === 'CUSTOMER' && !isAuthLoading && (
          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-semibold text-slate-950">Share your experience</h3>
            {reviews.has_reviewed ? (
              <p className="mt-2 text-sm text-slate-600">You have already reviewed this service.</p>
            ) : hasCompletedBooking ? (
              <form className="mt-4 space-y-4" onSubmit={submitReview}>
                <label className="block text-sm font-medium text-slate-700">
                  Rating
                  <select className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" onChange={(event) => setReviewRating(event.target.value)} value={reviewRating}>
                    {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} {rating === 1 ? 'star' : 'stars'}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Your review
                  <textarea className="mt-1.5 min-h-28 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" maxLength={2000} onChange={(event) => setReviewText(event.target.value)} required value={reviewText} />
                </label>
                <button className="w-full rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-50" disabled={isSubmittingReview || !reviewText.trim()} type="submit">{isSubmittingReview ? 'Submitting…' : 'Submit review'}</button>
              </form>
            ) : (
              <p className="mt-2 text-sm text-slate-600">{isCheckingBooking ? 'Checking your booking history…' : 'Reviews are available after you complete a booking for this service.'}</p>
            )}
          </aside>
        )}
      </section>
    </main>
  );
}
