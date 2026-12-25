import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BadgeCheck, Building2, CalendarCheck2, Hotel, MapPin, Search, Scissors, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getCategories, getServices } from '../services/catalog';
import ServiceCard from '../components/ServiceCard';
import ServiceCardSkeleton from '../components/ServiceCardSkeleton';
import StatePanel from '../components/StatePanel';

const categoryPresentation = {
  barber_shop: {
    title: 'Barber shops',
    description: 'Find your fresh-cut feeling.',
    to: '/barber-shops',
    icon: Scissors,
    image: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=850&q=85',
  },
  hotel: {
    title: 'Hotels',
    description: 'A better stay starts here.',
    to: '/hotels',
    icon: Hotel,
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=850&q=85',
  },
  function_hall: {
    title: 'Function halls',
    description: 'Gather somewhere memorable.',
    to: '/function-halls',
    icon: Building2,
    image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=850&q=85',
  },
};
const destinationImages = Object.values(categoryPresentation).map(({ image }) => image);

const steps = [
  { number: '01', title: 'Find your fit', description: 'Explore trusted local services and compare what matters to you.' },
  { number: '02', title: 'Choose your details', description: 'Pick your date, time, room, service, or event preferences.' },
  { number: '03', title: 'Book with confidence', description: 'Send your request and keep every plan together in your account.' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [serviceCategories, setServiceCategories] = useState([]);
  const [areCategoriesLoading, setAreCategoriesLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [categoryReload, setCategoryReload] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setAreCategoriesLoading(true);
    setCategoryError('');
    getCategories(controller.signal)
      .then(setServiceCategories)
      .catch((requestError) => {
        if (!controller.signal.aborted) setCategoryError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAreCategoriesLoading(false);
      });
    return () => controller.abort();
  }, [categoryReload]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    getServices({ page_size: 48 }, controller.signal)
      .then((data) => setServices(data.results || data))
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const featuredServices = useMemo(() => services.slice(0, 3), [services]);
  const categoryCards = useMemo(() => serviceCategories.map((serviceCategory) => {
    const presentation = categoryPresentation[serviceCategory.code] || {};
    return {
      ...serviceCategory,
      title: serviceCategory.name || presentation.title,
      description: serviceCategory.description || presentation.description,
      to: presentation.to || `/services?category=${encodeURIComponent(serviceCategory.code)}`,
      icon: presentation.icon || Building2,
      image: presentation.image || categoryPresentation.hotel.image,
    };
  }), [serviceCategories]);
  const reviewedServices = useMemo(() => services
    .filter((service) => service.review_count > 0 && service.average_rating !== null)
    .sort((first, second) => Number(second.average_rating) - Number(first.average_rating) || second.review_count - first.review_count)
    .slice(0, 3), [services]);
  const reviewCount = services.reduce((total, service) => total + Number(service.review_count || 0), 0);
  const averageRating = reviewCount
    ? services.reduce((total, service) => total + Number(service.average_rating || 0) * Number(service.review_count || 0), 0) / reviewCount
    : 0;
  const destinations = useMemo(() => {
    const counts = new Map();
    services.forEach((service) => counts.set(service.city, (counts.get(service.city) || 0) + 1));
    return Array.from(counts, ([city, count]) => ({ city, count }))
      .sort((first, second) => second.count - first.count || first.city.localeCompare(second.city))
      .slice(0, 3);
  }, [services]);

  function searchServices(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('search', query.trim());
    if (category) params.set('category', category);
    navigate(`/services${params.size ? `?${params.toString()}` : ''}`);
  }

  return (
    <main>
      <section className="relative isolate overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0 -z-20 bg-[url('https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=2000&q=85')] bg-cover bg-center opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/90 to-slate-950/35" />
        <div className="mx-auto grid min-h-[560px] max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-indigo-100">
              <Sparkles aria-hidden="true" size={14} /> Better plans, beautifully simple
            </p>
            <h1 className="mt-7 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
              Make time for
              <span className="block text-indigo-300">what matters.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-200 sm:text-lg sm:leading-8">
              Find a fresh new look, a place to stay, or the perfect space to celebrate — all in one easy place.
            </p>

            <form className="mt-9 flex flex-col gap-3 rounded-2xl bg-white p-3 shadow-2xl shadow-black/20 sm:flex-row sm:items-center" onSubmit={searchServices}>
              <label className="flex min-w-0 flex-1 items-center gap-3 px-3">
                <Search aria-hidden="true" className="shrink-0 text-slate-400" size={20} />
                <span className="sr-only">Search by service or location</span>
                <input
                  className="min-w-0 flex-1 border-0 bg-transparent py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Where would you like to go?"
                  value={query}
                />
              </label>
              <label className="flex items-center gap-3 border-t border-slate-100 px-3 sm:border-l sm:border-t-0">
                <span className="sr-only">Service category</span>
                <select className="w-full bg-transparent py-2.5 text-sm font-medium text-slate-700 outline-none sm:w-40" onChange={(event) => setCategory(event.target.value)} value={category}>
                  <option value="">All services</option>
                  {serviceCategories.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                </select>
              </label>
              <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-600" type="submit">
                Search <ArrowRight aria-hidden="true" size={16} />
              </button>
            </form>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-300">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck aria-hidden="true" size={15} /> Trusted local businesses</span>
              <span className="inline-flex items-center gap-1.5"><BadgeCheck aria-hidden="true" size={15} /> Simple, secure booking</span>
            </div>
          </div>

          <div className="hidden justify-self-end lg:block">
            <div className="relative w-[340px] rounded-3xl border border-white/20 bg-white/10 p-3 shadow-2xl backdrop-blur-sm xl:w-[390px]">
              <img alt="A welcoming hotel suite prepared for a relaxing stay" className="h-[390px] w-full rounded-2xl object-cover" src="https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=85" />
              <div className="absolute -bottom-6 -left-14 rounded-2xl bg-white p-4 text-slate-900 shadow-xl">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><CalendarCheck2 aria-hidden="true" size={20} /></span>
                  <div><p className="text-sm font-semibold">Your next plan</p><p className="mt-0.5 text-xs text-slate-500">Starts right here</p></div>
                </div>
              </div>
              <div className="absolute -right-6 top-10 flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-lg">
                <Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={16} /> Made for you
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">A good place to start</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">What are you planning?</h2>
            <p className="mt-2 text-slate-600">A few great ways to make your next plan happen.</p>
          </div>
          <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 hover:text-indigo-800" to="/services">Explore everything <ArrowRight aria-hidden="true" size={16} /></Link>
        </div>
        <div className="mt-8">
          {areCategoriesLoading ? (
            <div aria-label="Loading service categories" className="grid gap-5 md:grid-cols-3" role="status">
              {[0, 1, 2].map((index) => <div className="h-[245px] animate-pulse rounded-2xl bg-slate-100" key={index} />)}
            </div>
          ) : categoryError ? (
            <StatePanel description="We couldn't load service categories. Check your connection and try again." onRetry={() => setCategoryReload((value) => value + 1)} title="Categories are taking a moment" />
          ) : categoryCards.length ? (
            <div className="grid gap-5 md:grid-cols-3">
              {categoryCards.map(({ title, description, to, icon: Icon, image, code }) => (
                <Link className="group relative isolate min-h-[245px] overflow-hidden rounded-2xl bg-slate-900 p-6 text-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl" key={code} to={to}>
                  <img alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" src={image} />
                  <div className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950/90 via-slate-900/30 to-slate-900/5" />
                  <span className="inline-flex size-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 backdrop-blur"><Icon aria-hidden="true" size={21} /></span>
                  <div className="absolute inset-x-6 bottom-6">
                    <h3 className="text-xl font-semibold">{title}</h3>
                    <p className="mt-1 text-sm text-slate-200">{description}</p>
                    <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold">Explore <ArrowRight aria-hidden="true" size={15} /></span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <StatePanel description="Service categories will appear here as they become available." empty title="No categories available" />
          )}
        </div>
      </section>

      <section className="bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">Worth a closer look</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Featured for you</h2>
              <p className="mt-2 text-slate-600">Discover highly rated places from the BookEase community.</p>
            </div>
            <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 hover:text-indigo-800" to="/services">View all services <ArrowRight aria-hidden="true" size={16} /></Link>
          </div>
          <div className="mt-8">
            {isLoading ? <ServiceCardSkeleton /> : error ? (
              <StatePanel description="We couldn't load the latest services. Check your connection and try again." onRetry={() => setReload((value) => value + 1)} title="Services are taking a moment" />
            ) : featuredServices.length ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {featuredServices.map((service) => <ServiceCard key={service.id} service={service} />)}
              </div>
            ) : (
              <StatePanel description="New places are being added. Explore a category and check back soon." empty title="Your next favorite is on its way" />
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">Find your next favorite</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Popular destinations</h2>
            <p className="mt-3 max-w-md leading-7 text-slate-600">Explore places people are booking right now, selected from our available services.</p>
          </div>
          {isLoading ? (
            <div aria-label="Loading destinations" className="grid gap-4 sm:grid-cols-3" role="status">
              {[0, 1, 2].map((index) => <div className="h-40 animate-pulse rounded-2xl bg-slate-100" key={index} />)}
            </div>
          ) : destinations.length ? (
            <div className="grid gap-4 sm:grid-cols-3">
              {destinations.map(({ city, count }, index) => (
                <Link className="group relative flex min-h-40 flex-col justify-end overflow-hidden rounded-2xl bg-slate-800 p-5 text-white" key={city} to={`/services?city=${encodeURIComponent(city)}`}>
                  <img alt="" aria-hidden="true" className="absolute inset-0 size-full object-cover opacity-60 transition duration-500 group-hover:scale-105" loading="lazy" src={destinationImages[index % destinationImages.length]} />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/10 to-transparent" />
                  <div className="relative"><p className="flex items-center gap-1.5 text-lg font-semibold"><MapPin aria-hidden="true" size={16} /> {city}</p><p className="mt-1 text-sm text-slate-200">{count} {count === 1 ? 'place' : 'places'} to explore</p></div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 p-7 text-sm text-slate-600">Popular destinations will appear as services become available.</div>
          )}
        </div>
      </section>

      <section className="bg-indigo-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">The easy part</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">A few steps to a better plan</h2>
          </div>
          <div className="mt-10 grid gap-7 md:grid-cols-3">
            {steps.map((step) => <article className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm" key={step.number}><p className="text-sm font-bold tracking-wide text-indigo-700">{step.number}</p><h3 className="mt-4 text-lg font-semibold">{step.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{step.description}</p></article>)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">Rated by real guests</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Places people love</h2>
          </div>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600">
            <Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={16} />
            {isLoading ? 'Loading ratings…' : reviewCount ? `${averageRating.toFixed(1)} average · ${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}` : 'Customer ratings'}
          </p>
        </div>
        <div className="mt-8">
          {isLoading ? (
            <div aria-label="Loading customer ratings" className="grid gap-5 md:grid-cols-3" role="status">
              {[0, 1, 2].map((index) => <div className="h-36 animate-pulse rounded-2xl bg-slate-100" key={index} />)}
            </div>
          ) : error ? (
            <StatePanel description="Customer ratings are temporarily unavailable." onRetry={() => setReload((value) => value + 1)} title="Ratings couldn't be loaded" />
          ) : reviewedServices.length ? (
            <div className="grid gap-5 md:grid-cols-3">
              {reviewedServices.map((service) => (
                <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" key={service.id}>
                  <div className="flex items-center justify-between gap-4">
                    <p className="inline-flex items-center gap-1.5 text-lg font-bold text-slate-950">
                      <Star aria-hidden="true" className="fill-amber-400 text-amber-400" size={17} />
                      {Number(service.average_rating).toFixed(1)}
                    </p>
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      {service.review_count} {service.review_count === 1 ? 'review' : 'reviews'}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-slate-950">{service.business_name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                    <MapPin aria-hidden="true" size={14} /> {service.city} <span aria-hidden="true">·</span> {service.category.name}
                  </p>
                  <Link className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 hover:text-indigo-800" to={`/services/${service.id}`}>
                    Explore this place <ArrowRight aria-hidden="true" size={15} />
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <StatePanel description="Ratings from completed customer reviews will appear here." empty title="Be the first to find a favorite" />
          )}
        </div>
      </section>
    </main>
  );
}
