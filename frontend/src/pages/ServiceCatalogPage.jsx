import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PageIntro from '../components/PageIntro';
import ServiceCard from '../components/ServiceCard';
import ServiceCardSkeleton from '../components/ServiceCardSkeleton';
import StatePanel from '../components/StatePanel';
import { getCategories, getServices } from '../services/catalog';

const categoryContent = {
  barber_shop: {
    title: 'Barber shops',
    description: 'Find your next fresh cut, close to home.',
    eyebrow: 'For a little self-care',
  },
  hotel: {
    title: 'Hotels',
    description: 'Find a welcoming place to stay, wherever the trip takes you.',
    eyebrow: 'Stay somewhere lovely',
  },
  function_hall: {
    title: 'Function halls',
    description: 'Discover a space that makes your next gathering feel special.',
    eyebrow: 'Make it a moment',
  },
};

export default function ServiceCatalogPage({ category }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const city = searchParams.get('city') || '';
  const minPrice = searchParams.get('min_price') || '';
  const maxPrice = searchParams.get('max_price') || '';
  const minRating = searchParams.get('min_rating') || '';
  const sort = searchParams.get('sort') || 'recommended';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const categoryFilter = category || searchParams.get('category') || '';
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [totalServices, setTotalServices] = useState(0);
  const [formSearch, setFormSearch] = useState(search);
  const [formCity, setFormCity] = useState(city);
  const [formMinPrice, setFormMinPrice] = useState(minPrice);
  const [formMaxPrice, setFormMaxPrice] = useState(maxPrice);
  const [formMinRating, setFormMinRating] = useState(minRating);
  const [formSort, setFormSort] = useState(sort);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState(false);
  const [categoryReload, setCategoryReload] = useState(0);
  const [reload, setReload] = useState(0);
  const categoryDetails = categories.find((item) => item.code === category);
  const defaultIntro = categoryContent[category] || {
    title: 'Explore all services',
    description: 'Find trusted local businesses for everyday moments and celebrations.',
    eyebrow: 'Make a plan',
  };
  const intro = {
    ...defaultIntro,
    ...(categoryDetails ? {
      title: categoryDetails.name,
      description: categoryDetails.description || defaultIntro.description,
    } : {}),
  };

  useEffect(() => {
    setFormSearch(search);
    setFormCity(city);
    setFormMinPrice(minPrice);
    setFormMaxPrice(maxPrice);
    setFormMinRating(minRating);
    setFormSort(sort);
  }, [search, city, minPrice, maxPrice, minRating, sort]);

  useEffect(() => {
    const controller = new AbortController();
    setCategoryError(false);
    getCategories(controller.signal)
      .then(setCategories)
      .catch(() => {
        if (!controller.signal.aborted) setCategoryError(true);
      });
    return () => controller.abort();
  }, [categoryReload]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    getServices({
      ...(categoryFilter ? { category: categoryFilter } : {}),
      ...(search ? { search } : {}),
      ...(city ? { city } : {}),
      ...(minPrice ? { min_price: minPrice } : {}),
      ...(maxPrice ? { max_price: maxPrice } : {}),
      ...(minRating ? { min_rating: minRating } : {}),
      ...(sort !== 'recommended' ? { sort } : {}),
      page,
    }, controller.signal)
      .then((data) => {
        setServices(data.results || data);
        setTotalServices(data.count ?? data.length);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [categoryFilter, search, city, minPrice, maxPrice, minRating, sort, page, reload]);

  function applyFilters(event) {
    event.preventDefault();
    const next = {};
    if (formSearch.trim()) next.search = formSearch.trim();
    if (formCity.trim()) next.city = formCity.trim();
    if (formMinPrice) next.min_price = formMinPrice;
    if (formMaxPrice) next.max_price = formMaxPrice;
    if (formMinRating) next.min_rating = formMinRating;
    if (formSort !== 'recommended') next.sort = formSort;
    if (!category && searchParams.get('category')) next.category = searchParams.get('category');
    setSearchParams(next);
  }

  function setPage(nextPage) {
    const next = Object.fromEntries(searchParams.entries());
    if (category) next.category = category;
    if (nextPage > 1) next.page = String(nextPage);
    else delete next.page;
    setSearchParams(next);
  }

  const pageSize = 48;
  const pageCount = Math.ceil(totalServices / pageSize);

  return (
    <main className="mx-auto min-h-[60vh] max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
      <PageIntro description={intro.description} eyebrow={intro.eyebrow} title={intro.title}>
        <Link className="hidden shrink-0 text-sm font-semibold text-indigo-700 hover:text-indigo-800 sm:inline-flex" to="/services">Browse all services</Link>
      </PageIntro>

      <form className="mb-8 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-4" onSubmit={applyFilters}>
        <label className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 lg:col-span-2">
          <Search aria-hidden="true" className="shrink-0 text-slate-400" size={18} />
          <span className="sr-only">Search services</span>
          <input className="min-w-0 flex-1 border-0 bg-transparent py-3 text-sm outline-none placeholder:text-slate-400 focus:ring-0" onChange={(event) => setFormSearch(event.target.value)} placeholder="Business, neighborhood, or city" value={formSearch} />
        </label>
        <label className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5">
          <SlidersHorizontal aria-hidden="true" className="shrink-0 text-slate-400" size={18} />
          <span className="sr-only">Filter by city</span>
          <input className="min-w-0 flex-1 border-0 bg-transparent py-3 text-sm outline-none placeholder:text-slate-400 focus:ring-0" onChange={(event) => setFormCity(event.target.value)} placeholder="City" value={formCity} />
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5">
          <span className="shrink-0 text-xs font-medium text-slate-500">Min price</span>
          <input aria-label="Minimum price" className="min-w-0 w-full py-3 text-sm outline-none" min="0" onChange={(event) => setFormMinPrice(event.target.value)} placeholder="Any" type="number" value={formMinPrice} />
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5">
          <span className="shrink-0 text-xs font-medium text-slate-500">Max price</span>
          <input aria-label="Maximum price" className="min-w-0 w-full py-3 text-sm outline-none" min="0" onChange={(event) => setFormMaxPrice(event.target.value)} placeholder="Any" type="number" value={formMaxPrice} />
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5">
          <span className="shrink-0 text-xs font-medium text-slate-500">Rating</span>
          <select aria-label="Minimum rating" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-slate-700 outline-none" onChange={(event) => setFormMinRating(event.target.value)} value={formMinRating}>
            <option value="">Any rating</option>
            <option value="3">3+ stars</option>
            <option value="4">4+ stars</option>
            <option value="4.5">4.5+ stars</option>
          </select>
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5">
          <span className="shrink-0 text-xs font-medium text-slate-500">Sort</span>
          <select aria-label="Sort services" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-slate-700 outline-none" onChange={(event) => setFormSort(event.target.value)} value={formSort}>
            <option value="recommended">Recommended</option>
            <option value="rating">Top rated</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </label>
        <button className="rounded-xl bg-indigo-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800 sm:col-span-2 lg:col-span-4" type="submit">Find places</button>
      </form>

      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm text-slate-600">{isLoading ? 'Finding places…' : `${totalServices} ${totalServices === 1 ? 'place' : 'places'} to explore`}</p>
        {!category && (
          <select aria-label="Filter by service type" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500" onChange={(event) => {
            const next = Object.fromEntries(searchParams.entries());
            delete next.page;
            if (event.target.value) next.category = event.target.value;
            else delete next.category;
            setSearchParams(next);
          }} value={searchParams.get('category') || ''}>
            <option value="">All service types</option>
            {categories.map((serviceCategory) => <option key={serviceCategory.code} value={serviceCategory.code}>{serviceCategory.name}</option>)}
          </select>
        )}
      </div>
      {categoryError && !category && (
        <p className="mb-5 flex flex-wrap items-center gap-2 text-sm text-rose-700" role="alert">
          Service types couldn't be loaded.
          <button className="font-semibold underline" onClick={() => setCategoryReload((value) => value + 1)} type="button">Try again</button>
        </p>
      )}

      {isLoading ? <ServiceCardSkeleton /> : error ? (
        <StatePanel description="We couldn't connect to the service catalog. Check your connection and retry." onRetry={() => setReload((value) => value + 1)} title="Services couldn't be loaded" />
      ) : services.length ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => <ServiceCard key={service.id} service={service} />)}
          </div>
          {pageCount > 1 && (
            <nav aria-label="Service catalog pages" className="mt-8 flex items-center justify-center gap-4">
              <button className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">Previous</button>
              <span className="text-sm text-slate-600">Page {page} of {pageCount}</span>
              <button className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= pageCount} onClick={() => setPage(page + 1)} type="button">Next</button>
            </nav>
          )}
        </>
      ) : (
        <StatePanel description="Try another search or city, or browse all BookEase service categories." empty title="No places found" />
      )}
    </main>
  );
}
