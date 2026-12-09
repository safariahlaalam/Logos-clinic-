// Each doctor's personal calendar, kept apart from the clinic's shared data so
// it never reaches other staff: only its owner reads it, and the clinic sees
// nothing but anonymous "busy" blocks. Google tokens are stored encrypted and
// never leave the server.

import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import { busyBlocks, type BusyBlock, type ExternalPrivacy, type PersonalEvent } from './calendar';

export interface GoogleLink {
  connectedAt: string;
  email?: string;
  /** AES-GCM encrypted refresh token. */
  refreshTokenEnc: string;
  calendars: Array<{ id: string; summary: string; primary?: boolean }>;
  /** Calendars whose events are imported. */
  selectedCalendarIds: string[];
  /** Write this doctor's clinic appointments to the primary Google calendar. */
  exportAppointments: boolean;
  /** How exported appointments look in Google: "Busy" only by default. */
  privacy: ExternalPrivacy;
  lastSyncAt?: string;
  lastSyncNote?: string;
  /** appointmentId -> Google event id, so an appointment is written once and then updated. */
  exported: Record<string, string>;
}

export interface PersonalCalendar {
  ownerId: string;
  ownerName: string;
  events: PersonalEvent[];
  google?: GoogleLink;
  updatedAt: string;
}

export type PersonalCalendars = Record<string, PersonalCalendar>;

const globalForCalendars = globalThis as unknown as { __logosPersonalCalendars?: PersistentDocument<PersonalCalendars> };

export const personalCalendarsDoc: PersistentDocument<PersonalCalendars> =
  globalForCalendars.__logosPersonalCalendars ??
  (globalForCalendars.__logosPersonalCalendars = new PersistentDocument<PersonalCalendars>({
    ref: DOCUMENTS.personalCalendars,
    initial: () => ({}),
    normalize: (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as PersonalCalendars) : null),
  }));

export function emptyCalendar(ownerId: string, ownerName: string): PersonalCalendar {
  return { ownerId, ownerName, events: [], updatedAt: new Date().toISOString() };
}

/** What the owner's browser may see of the Google link: no tokens. */
export function googleView(link: GoogleLink | undefined) {
  if (!link) return { connected: false as const };
  return {
    connected: true as const,
    email: link.email,
    connectedAt: link.connectedAt,
    calendars: link.calendars,
    selectedCalendarIds: link.selectedCalendarIds,
    exportAppointments: link.exportAppointments,
    privacy: link.privacy,
    lastSyncAt: link.lastSyncAt,
    lastSyncNote: link.lastSyncNote,
    exportedCount: Object.keys(link.exported).length,
  };
}

/** Busy time of every doctor between two dates, for booking: no titles, notes or places. */
export function clinicBusyBlocks(all: PersonalCalendars, fromDate: string, toDate: string): BusyBlock[] {
  return Object.values(all).flatMap((c) => busyBlocks(c.events, c.ownerName, fromDate, toDate));
}
