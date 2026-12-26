import type { z } from 'zod';

import { apartmentDetail, eventDetail, hotelDetail } from '@/features/customer/schemas/listings';

// What the Saved tab reads fresh about the listings someone saved: a slice of the detail reads
// (the same tables, columns the detail pages already use), so prices and dates agree with them.
export const SAVED_EVENT_COLUMNS =
  'id, title, location, media_urls, price, event_date, event_time, event_end_date, active, availability, total_tickets, remaining_tickets, ticket_packages, low_stock_threshold:category_data->>low_stock_threshold';
export const SAVED_HOTEL_COLUMNS = 'id, name, city, image_urls, min_room_price';
export const SAVED_APARTMENT_COLUMNS =
  'id, name, area, city, image_urls, price_per_night, price_per_week, price_per_month';

export const savedEventFacts = eventDetail.pick({
  id: true,
  title: true,
  location: true,
  media_urls: true,
  price: true,
  event_date: true,
  event_time: true,
  event_end_date: true,
  active: true,
  availability: true,
  total_tickets: true,
  remaining_tickets: true,
  ticket_packages: true,
  low_stock_threshold: true,
});
export type SavedEventFacts = z.infer<typeof savedEventFacts>;

export const savedHotelFacts = hotelDetail.pick({
  id: true,
  name: true,
  city: true,
  image_urls: true,
  min_room_price: true,
});
export type SavedHotelFacts = z.infer<typeof savedHotelFacts>;

export const savedApartmentFacts = apartmentDetail.pick({
  id: true,
  name: true,
  area: true,
  city: true,
  image_urls: true,
  price_per_night: true,
  price_per_week: true,
  price_per_month: true,
});
export type SavedApartmentFacts = z.infer<typeof savedApartmentFacts>;
