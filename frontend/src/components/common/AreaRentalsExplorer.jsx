import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  Hash,
  Loader2,
  MapPin,
  Search,
  Star,
} from 'lucide-react';
import { rentApi } from '../../api/rentApi';
import RoomReviewsModal from './RoomReviewsModal';

export default function AreaRentalsExplorer({ onBookingSuccess }) {
  const [houses, setHouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL');
  const [reviewContext, setReviewContext] = useState(null);
  const [bookingRoom, setBookingRoom] = useState(null);
  const [moveInDate, setMoveInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await rentApi.getAreaDirectory();
      setHouses(res.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load rental houses in your area.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadDirectory();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [loadDirectory]);

  const handleBookRoom = async (e) => {
    e.preventDefault();
    if (!bookingRoom) return;
    setBookingLoading(true);
    try {
      await rentApi.createBooking({
        unit: bookingRoom.room.id,
        move_in_date: moveInDate,
        notes: bookingNotes.trim(),
      });
      setBanner({
        type: 'success',
        text: `Room #${bookingRoom.room.unique_room_code} (${bookingRoom.house.name}) has been booked! Management will confirm your lease shortly.`,
      });
      setBookingRoom(null);
      setBookingNotes('');
      await loadDirectory();
      if (onBookingSuccess) onBookingSuccess();
    } catch (err) {
      const msg =
        err.response?.data?.[0] ||
        err.response?.data?.detail ||
        'Could not complete room booking.';
      setBanner({ type: 'error', text: msg });
    } finally {
      setBookingLoading(false);
    }
  };

  const query = search.trim().toLowerCase();

  const filteredHouses = houses
    .map((house) => {
      const houseMatches =
        !query ||
        house.name?.toLowerCase().includes(query) ||
        house.area?.toLowerCase().includes(query) ||
        house.location?.toLowerCase().includes(query) ||
        house.landmark?.toLowerCase().includes(query);

      const rooms = (house.rooms || []).filter((room) => {
        const matchesAvail =
          availabilityFilter === 'ALL' ||
          (availabilityFilter === 'AVAILABLE' && room.status === 'VACANT') ||
          (availabilityFilter === 'BOOKED' && (room.status === 'BOOKED' || room.status === 'OCCUPIED'));

        if (!matchesAvail) return false;
        if (!query || houseMatches) return true;
        return (
          room.unique_room_code?.toLowerCase().includes(query) ||
          room.unit_number?.toLowerCase().includes(query) ||
          room.room_type?.toLowerCase().includes(query) ||
          room.room_name?.toLowerCase().includes(query)
        );
      });

      return { ...house, visibleRooms: rooms, houseMatches };
    })
    .filter((house) => {
      if (availabilityFilter !== 'ALL') {
        return house.visibleRooms.length > 0;
      }
      if (query) {
        return house.houseMatches || house.visibleRooms.length > 0;
      }
      return true;
    });

  return (
    <section className="space-y-4" aria-labelledby="area-rentals-heading">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-semibold text-[#34d399]">AREA RENTAL DIRECTORY</p>
          <h2 id="area-rentals-heading" className="mt-1 text-xl font-semibold text-[#e6edf7]">
            Rental Houses &amp; Rooms in Your Area
          </h2>
          <p className="mt-1 text-sm text-[#9fb0c9]">
            Find rental houses by location, compare available vs already booked rooms, and identify any room by its unique room number to book or review.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#788ba8]" />
            <input
              type="text"
              placeholder="Search location, house, or #room code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64 rounded-xl border border-[#2c446e] bg-[#122038] py-2 pr-3 pl-9 text-sm text-[#e6edf7] focus:border-[#34d399] focus:outline-none"
            />
          </div>
          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value)}
            aria-label="Filter rooms by availability"
            className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
          >
            <option value="ALL">All Rooms</option>
            <option value="AVAILABLE">Available Only</option>
            <option value="BOOKED">Already Booked / Occupied</option>
          </select>
        </div>
      </div>

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-xl border p-3.5 text-sm font-medium ${
            banner.type === 'success'
              ? 'border-[#1f5954] bg-[#0f332c] text-[#6ee7b7]'
              : 'border-[#6e2d35] bg-[#38181c] text-[#fca5a5]'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[#263c61] bg-[#122038] p-6 text-sm text-[#9fb0c9]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading area rental directory…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[#6e2d35] bg-[#38181c] p-4 text-sm text-[#fca5a5]">{error}</div>
      ) : filteredHouses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2c446e] bg-[#122038] p-8 text-center text-sm text-[#9fb0c9]">
          No rental houses or rooms match your current search/filter.
        </div>
      ) : (
        <div className="space-y-5">
          {filteredHouses.map((house) => {
            const mapsQuery =
              house.latitude && house.longitude
                ? `${house.latitude},${house.longitude}`
                : encodeURIComponent(`${house.name}, ${house.location}, ${house.area || ''}`);
            return (
              <article
                key={house.id}
                className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-[#0f2342]/[0.03]"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#23385b] pb-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f332c] text-[#34d399]">
                        <Building2 className="h-4 w-4" />
                      </span>
                      <h3 className="text-lg font-semibold text-[#e6edf7]">{house.name}</h3>
                      {house.area && (
                        <span className="rounded-full bg-[#162d4d] px-2.5 py-0.5 text-xs font-semibold text-[#7dd3fc]">
                          {house.area}
                        </span>
                      )}
                      {house.property_type && (
                        <span className="rounded-full bg-[#0b1526] px-2.5 py-0.5 text-xs font-medium text-[#9fb0c9]">
                          {house.property_type}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#9fb0c9]">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-[#34d399]" />
                        {house.location}
                        {house.landmark ? ` (${house.landmark})` : ''}
                      </span>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#34d399] hover:underline"
                      >
                        View location map
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f332c] px-3 py-1.5 font-semibold text-[#6ee7b7]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {house.available_units} Available
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#162d4d] px-3 py-1.5 font-semibold text-[#7dd3fc]">
                      <DoorOpen className="h-3.5 w-3.5" />
                      {house.booked_units} Already Booked
                    </span>
                  </div>
                </div>

                {house.visibleRooms.length === 0 ? (
                  <p className="mt-4 text-sm text-[#9fb0c9]">No rooms added to this rental house yet.</p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {house.visibleRooms.map((room) => {
                      const isAvailable = room.status === 'VACANT';
                      const isMaint = room.status === 'MAINTENANCE';
                      return (
                        <div
                          key={room.id}
                          className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                            isAvailable
                              ? 'border-[#1f5954] bg-[#142a3d]'
                              : 'border-[#263c61] bg-[#182946]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#1b3358] px-2 py-0.5 font-mono text-xs font-semibold text-[#122038]">
                                <Hash className="h-3 w-3" />
                                {room.unique_room_code}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  isAvailable
                                    ? 'bg-[#0f332c] text-[#6ee7b7]'
                                    : isMaint
                                      ? 'bg-[#1e2d47] text-[#9fb0c9]'
                                      : 'bg-[#162d4d] text-[#7dd3fc]'
                                }`}
                              >
                                {isAvailable ? 'Available' : isMaint ? 'Maintenance' : 'Already Booked'}
                              </span>
                            </div>

                            <p className="mt-2.5 font-semibold text-[#e6edf7]">
                              Room {room.unit_number}
                              {room.room_name ? ` • ${room.room_name}` : ''}
                            </p>
                            <p className="text-xs text-[#9fb0c9]">
                              {room.room_type}
                              {room.floor ? ` • ${room.floor}` : ''}
                            </p>

                            <div className="mt-3 flex items-center justify-between">
                              <span className="text-sm font-bold text-[#e6edf7]">
                                KES {Number(room.monthly_rent).toLocaleString()}
                                <span className="text-xs font-normal text-[#9fb0c9]">/mo</span>
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs text-[#9fb0c9]">
                                <Star className="h-3.5 w-3.5 fill-[#c9a145] text-[#b48a2c]" />
                                {room.average_rating ? `${room.average_rating} (${room.review_count})` : 'No reviews'}
                              </span>
                            </div>
                          </div>

                          <div className="mt-3.5 flex gap-2 border-t border-[#263c61] pt-3">
                            <button
                              type="button"
                              onClick={() => setReviewContext({ room, property: house })}
                              className="btn-emerald-soft flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              Inspect &amp; Reviews
                            </button>
                            {isAvailable && (
                              <button
                                type="button"
                                onClick={() => setBookingRoom({ room, house })}
                                className="btn-emerald flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                              >
                                Book Room
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Room Reviews & Inspection Modal */}
      <RoomReviewsModal
        isOpen={Boolean(reviewContext)}
        onClose={() => {
          setReviewContext(null);
          void loadDirectory();
        }}
        room={reviewContext?.room}
        property={reviewContext?.property}
      />

      {/* Room Booking Modal */}
      {bookingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleBookRoom}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#263c61] bg-[#122038] p-6 shadow-2xl"
          >
            <div>
              <span className="rounded-md bg-[#1b3358] px-2 py-0.5 font-mono text-xs font-semibold text-[#122038]">
                #{bookingRoom.room.unique_room_code}
              </span>
              <h3 className="mt-2 text-lg font-semibold text-[#e6edf7]">
                Book {bookingRoom.house.name} — Room {bookingRoom.room.unit_number}
              </h3>
              <p className="mt-1 text-xs text-[#9fb0c9]">
                Location: {bookingRoom.house.location} • KES {Number(bookingRoom.room.monthly_rent).toLocaleString()}/month
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Preferred move-in date</label>
              <input
                type="date"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
                required
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Notes (optional)</label>
              <textarea
                rows="2"
                placeholder="Any move-in details or questions for the landlord/admin..."
                value={bookingNotes}
                onChange={(e) => setBookingNotes(e.target.value)}
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2 text-sm text-[#e6edf7]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingRoom(null)}
                className="btn-emerald-soft rounded-xl px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bookingLoading}
                className="btn-emerald rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {bookingLoading ? 'Booking…' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
