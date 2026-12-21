import {
  Bell,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  CreditCard,
  Ticket,
} from 'lucide-react-native';

import { typeIcon } from '@/features/customer/ui/NotificationRow';

it('the two event types (web #285) get their own icons; others as before', () => {
  expect(typeIcon('event_tickets_available')).toBe(Ticket);
  expect(typeIcon('new_event_from_organizer')).toBe(CalendarPlus);
  expect(typeIcon('booking_confirmed')).toBe(CalendarCheck);
  expect(typeIcon('booking_cancelled')).toBe(CalendarX);
  expect(typeIcon('payment_successful')).toBe(CreditCard);
  expect(typeIcon('something_new')).toBe(Bell);
});
