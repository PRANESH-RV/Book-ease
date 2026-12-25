const categoryImages = {
  barber_shop: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1200&q=85',
  hotel: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85',
  function_hall: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=85',
};

export function getServiceImage(service) {
  const imageKey = service.images?.[0]?.storage_key;
  if (!imageKey) {
    return categoryImages[service.category?.code] || categoryImages.hotel;
  }
  if (/^https?:\/\//i.test(imageKey) || imageKey.startsWith('/')) {
    return imageKey;
  }
  const baseUrl = import.meta.env.VITE_SERVICE_IMAGE_BASE_URL;
  return baseUrl
    ? `${baseUrl.replace(/\/$/, '')}/${imageKey.replace(/^\/+/, '')}`
    : categoryImages[service.category?.code] || categoryImages.hotel;
}

export function getStartingPrice(service) {
  const category = service.category?.code;
  if (category === 'barber_shop' && service.barber?.offerings?.length) {
    return Math.min(...service.barber.offerings.map((offering) => Number(offering.price)));
  }
  if (category === 'hotel' && service.hotel?.room_types?.length) {
    return Math.min(...service.hotel.room_types.map((room) => Number(room.price_per_night)));
  }
  if (category === 'function_hall' && service.function_hall) {
    return Number(service.function_hall.price_per_event);
  }
  return Number(service.price);
}

export function formatPrice(amount, currency = 'USD') {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

export function getPriceUnit(categoryCode) {
  if (categoryCode === 'hotel') return ' / night';
  if (categoryCode === 'function_hall') return ' / event';
  return ' / visit';
}
