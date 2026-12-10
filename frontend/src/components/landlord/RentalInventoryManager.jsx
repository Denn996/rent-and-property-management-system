import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  DoorOpen,
  Hash,
  Loader2,
  MapPin,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { rentApi } from '../../api/rentApi';
import RoomReviewsModal from '../common/RoomReviewsModal';

export default function RentalInventoryManager({ properties = [], onRefresh }) {
  const [tenants, setTenants] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [leases, setLeases] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(true);
  const [banner, setBanner] = useState(null);
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [showHouseForm, setShowHouseForm] = useState(false);
  const [houseForm, setHouseForm] = useState({
    name: '',
    area: '',
    location: '',
    landmark: '',
    property_type: 'Apartments',
    paybill_or_till: '',
    account_number: '',
    description: '',
  });
  const [savingHouse, setSavingHouse] = useState(false);

  const [roomTargetHouse, setRoomTargetHouse] = useState(null);
  const [roomForm, setRoomForm] = useState({
    unit_number: '',
    unique_room_code: '',
    room_name: '',
    room_type: 'Bedsitter',
    floor: '',
    monthly_rent: '',
    status: 'VACANT',
    description: '',
  });
  const [savingRoom, setSavingRoom] = useState(false);

  const [assignTargetRoom, setAssignTargetRoom] = useState(null);
  const [assignTenantId, setAssignTenantId] = useState('');
  const [assignStartDate, setAssignStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [assignDeposit, setAssignDeposit] = useState('0');
  const [savingLease, setSavingLease] = useState(false);

  const [showNewTenant, setShowNewTenant] = useState(false);
  const [newTenantForm, setNewTenantForm] = useState({
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    phone_number: '',
    password: '',
  });

  const [reviewContext, setReviewContext] = useState(null);

  const loadManagementData = useCallback(async () => {
    setLoadingExtras(true);
    try {
      const [tenantsRes, bookingsRes, leasesRes] = await Promise.all([
        rentApi.getTenants(),
        rentApi.getBookings(),
        rentApi.getLeases(),
      ]);
      setTenants(tenantsRes.data || []);
      setBookings(bookingsRes.data || []);
      setLeases(leasesRes.data || []);
    } catch (err) {
      console.error('Failed to load management extras:', err);
    } finally {
      setLoadingExtras(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadManagementData();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [loadManagementData]);

  const notify = (type, text) => {
    setBanner({ type, text });
  };

  const handleCreateHouse = async (e) => {
    e.preventDefault();
    setSavingHouse(true);
    try {
      await rentApi.createBuilding(houseForm);
      notify('success', `Rental house "${houseForm.name}" added to ${houseForm.area || houseForm.location}.`);
      setHouseForm({
        name: '',
        area: '',
        location: '',
        landmark: '',
        property_type: 'Apartments',
        paybill_or_till: '',
        account_number: '',
        description: '',
      });
      setShowHouseForm(false);
      if (onRefresh) await onRefresh();
    } catch (err) {
      const data = err.response?.data;
      const msg =
        data?.detail ||
        data?.error ||
        (data && typeof data === 'object' ? Object.values(data).flat()?.[0] : null) ||
        'Could not add rental house.';
      notify('error', msg);
    } finally {
      setSavingHouse(false);
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!roomTargetHouse) return;
    setSavingRoom(true);
    try {
      const res = await rentApi.createUnit({
        property: roomTargetHouse.id,
        unit_number: roomForm.unit_number.trim(),
        unique_room_code: roomForm.unique_room_code.trim(),
        room_name: roomForm.room_name.trim(),
        room_type: roomForm.room_type,
        floor: roomForm.floor.trim(),
        monthly_rent: roomForm.monthly_rent,
        status: roomForm.status,
        description: roomForm.description.trim(),
      });
      notify(
        'success',
        `Room ${res.data.unit_number} added with Unique Room Number #${res.data.unique_room_code}.`
      );
      setRoomTargetHouse(null);
      setRoomForm({
        unit_number: '',
        unique_room_code: '',
        room_name: '',
        room_type: 'Bedsitter',
        floor: '',
        monthly_rent: '',
        status: 'VACANT',
        description: '',
      });
      if (onRefresh) await onRefresh();
    } catch (err) {
      const data = err.response?.data;
      const firstErr =
        data?.unique_room_code?.[0] ||
        data?.non_field_errors?.[0] ||
        data?.detail ||
        'Could not add room.';
      notify('error', firstErr);
    } finally {
      setSavingRoom(false);
    }
  };

  const handleQuickCreateTenant = async (e) => {
    e.preventDefault();
    try {
      const res = await rentApi.createTenant(newTenantForm);
      const created = res.data;
      await loadManagementData();
      setAssignTenantId(String(created.id));
      setShowNewTenant(false);
      setNewTenantForm({
        first_name: '',
        last_name: '',
        username: '',
        email: '',
        phone_number: '',
        password: '',
      });
      notify('success', `Tenant account "${created.username}" created and selected.`);
    } catch (err) {
      const data = err.response?.data || {};
      const msg = Object.values(data).flat()?.[0] || 'Could not create tenant.';
      notify('error', msg);
    }
  };

  const handleAssignLease = async (e) => {
    e.preventDefault();
    if (!assignTargetRoom || !assignTenantId) return;
    setSavingLease(true);
    try {
      await rentApi.createLease({
        unit: assignTargetRoom.id,
        tenant: Number(assignTenantId),
        start_date: assignStartDate,
        deposit_paid: assignDeposit || 0,
        is_active: true,
      });
      notify(
        'success',
        `Room #${assignTargetRoom.unique_room_code} assigned and marked as Occupied.`
      );
      setAssignTargetRoom(null);
      setAssignTenantId('');
      await loadManagementData();
      if (onRefresh) await onRefresh();
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Could not assign tenant to room.');
    } finally {
      setSavingLease(false);
    }
  };

  const handleVacateRoom = async (unitId) => {
    const activeLease = leases.find((l) => l.unit === unitId && l.is_active);
    try {
      if (activeLease) {
        await rentApi.vacateLease(activeLease.id);
      } else {
        await rentApi.updateUnit(unitId, { status: 'VACANT' });
      }
      notify('success', 'Room is now marked as Available.');
      await loadManagementData();
      if (onRefresh) await onRefresh();
    } catch {
      notify('error', 'Could not vacate room.');
    }
  };

  const handleBookingAction = async (bookingId, action) => {
    try {
      if (action === 'confirm') {
        await rentApi.confirmBooking(bookingId);
        notify('success', 'Booking confirmed and active lease created.');
      } else {
        await rentApi.cancelBooking(bookingId);
        notify('success', 'Booking cancelled and room returned to Available.');
      }
      await loadManagementData();
      if (onRefresh) await onRefresh();
    } catch (err) {
      notify('error', err.response?.data?.[0] || 'Could not update booking.');
    }
  };

  const pendingBookings = bookings.filter((b) => b.status === 'PENDING');
  const query = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-semibold text-[#34d399]">ADMIN &amp; PORTFOLIO INVENTORY</p>
          <h2 className="mt-1 text-xl font-semibold text-[#e6edf7]">
            Area Rental Houses &amp; Unique Room Numbers
          </h2>
          <p className="text-sm text-[#9fb0c9]">
            Add rental houses in your area with exact locations, assign unique room numbers for easy tenant identification &amp; reviews, and track available vs booked rooms.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#788ba8]" />
            <input
              type="text"
              placeholder="Search house, location, #room..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-xl border border-[#2c446e] bg-[#122038] py-2 pr-3 pl-9 text-sm text-[#e6edf7] focus:border-[#34d399] focus:outline-none"
            />
          </div>
          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            aria-label="Filter rooms"
            className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
          >
            <option value="ALL">All Rooms</option>
            <option value="VACANT">Available Only</option>
            <option value="BOOKED">Booked / Occupied Only</option>
          </select>
          <button
            type="button"
            onClick={() => setShowHouseForm(!showHouseForm)}
            className="btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            {showHouseForm ? 'Close House Form' : 'Add Rental House'}
          </button>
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

      {showHouseForm && (
        <form onSubmit={handleCreateHouse} className="rounded-2xl border border-[#1f5954] bg-[#122038] p-5 shadow-sm sm:p-6">
          <h3 className="text-lg font-semibold text-[#e6edf7]">Add Rental House in Your Area</h3>
          <p className="mb-4 text-xs text-[#9fb0c9]">
            Specify the estate/area, street location, landmark, and Paybill/Till (plus Account Number if using a bank Paybill like KCB) so tenants know where to pay.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              placeholder="Rental House Name (e.g. Kilimani Heights)"
              value={houseForm.name}
              onChange={(e) => setHouseForm({ ...houseForm, name: e.target.value })}
              required
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            />
            <input
              type="text"
              placeholder="Area / Estate (e.g. Kilimani, Ruaka)"
              value={houseForm.area}
              onChange={(e) => setHouseForm({ ...houseForm, area: e.target.value })}
              required
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            />
            <input
              type="text"
              placeholder="Exact Street / Location Address"
              value={houseForm.location}
              onChange={(e) => setHouseForm({ ...houseForm, location: e.target.value })}
              required
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            />
            <input
              type="text"
              placeholder="Nearby Landmark (e.g. Near Yaya Centre)"
              value={houseForm.landmark}
              onChange={(e) => setHouseForm({ ...houseForm, landmark: e.target.value })}
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            />
            <select
              value={houseForm.property_type}
              onChange={(e) => setHouseForm({ ...houseForm, property_type: e.target.value })}
              aria-label="Property type"
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            >
              <option value="Apartments">Apartments</option>
              <option value="Bedsitters">Bedsitters</option>
              <option value="Single Rooms">Single Rooms</option>
              <option value="Flats">Flats</option>
              <option value="Maisonettes">Maisonettes</option>
            </select>
            <input
              type="text"
              placeholder="Paybill / Till No. (e.g. KCB 522522)"
              value={houseForm.paybill_or_till}
              onChange={(e) => setHouseForm({ ...houseForm, paybill_or_till: e.target.value })}
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            />
            <input
              type="text"
              placeholder="Account No. (if Paybill, e.g. 1234567890)"
              value={houseForm.account_number}
              onChange={(e) => setHouseForm({ ...houseForm, account_number: e.target.value })}
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7]"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowHouseForm(false)}
              className="btn-emerald-soft rounded-xl px-4 py-2 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingHouse}
              className="btn-emerald rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {savingHouse ? 'Saving…' : 'Save Rental House'}
            </button>
          </div>
        </form>
      )}

      {!loadingExtras && pendingBookings.length > 0 && (
        <div className="rounded-2xl border border-[#5c461f] bg-[#332711] p-4">
          <h3 className="text-sm font-semibold text-[#fde68a]">
            Pending Tenant Room Bookings ({pendingBookings.length})
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {pendingBookings.map((booking) => (
              <div
                key={booking.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#5c461f] bg-[#122038] p-3.5 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#e6edf7]">
                    #{booking.unique_room_code} • {booking.property_name} (Room {booking.unit_number})
                  </p>
                  <p className="text-xs text-[#9fb0c9]">
                    Requested by {booking.tenant_name} ({booking.tenant_phone}) • Move-in: {booking.move_in_date}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleBookingAction(booking.id, 'confirm')}
                    className="btn-emerald rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBookingAction(booking.id, 'cancel')}
                    className="btn-emerald-soft rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {properties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2c446e] bg-[#122038] p-8 text-center">
          <Building2 className="mx-auto h-10 w-10 text-[#34d399]" />
          <h3 className="mt-2 font-semibold text-[#e6edf7]">No rental houses added yet</h3>
          <p className="mt-1 text-sm text-[#9fb0c9]">
            Click “Add Rental House” above to add houses in your area and create uniquely numbered rooms.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {properties.map((house) => {
            const allUnits = house.units || [];
            const availableCount = allUnits.filter((u) => u.status === 'VACANT').length;
            const bookedCount = allUnits.filter((u) => u.status === 'BOOKED' || u.status === 'OCCUPIED').length;

            const visibleUnits = allUnits.filter((unit) => {
              const matchesStatus =
                roomFilter === 'ALL' ||
                (roomFilter === 'VACANT' && unit.status === 'VACANT') ||
                (roomFilter === 'BOOKED' && (unit.status === 'BOOKED' || unit.status === 'OCCUPIED'));
              if (!matchesStatus) return false;
              if (!query) return true;
              return (
                house.name?.toLowerCase().includes(query) ||
                house.area?.toLowerCase().includes(query) ||
                house.location?.toLowerCase().includes(query) ||
                unit.unique_room_code?.toLowerCase().includes(query) ||
                unit.unit_number?.toLowerCase().includes(query) ||
                unit.active_tenant_name?.toLowerCase().includes(query)
              );
            });

            if (query && visibleUnits.length === 0 && !house.name?.toLowerCase().includes(query) && !house.location?.toLowerCase().includes(query) && !house.area?.toLowerCase().includes(query)) {
              return null;
            }

            return (
              <section
                key={house.id}
                className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#23385b] pb-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-[#e6edf7]">{house.name}</h3>
                      {house.area && (
                        <span className="rounded-full bg-[#162d4d] px-2.5 py-0.5 text-xs font-semibold text-[#7dd3fc]">
                          {house.area}
                        </span>
                      )}
                      {house.paybill_or_till && (
                        <span className="rounded-full bg-[#0f332c] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#6ee7b7]">
                          Paybill/Till: {house.paybill_or_till}
                        </span>
                      )}
                      {house.account_number && (
                        <span className="rounded-full bg-[#0f332c] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#6ee7b7]">
                          Acc: {house.account_number}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-[#9fb0c9]">
                      <MapPin className="h-4 w-4 text-[#34d399]" />
                      {house.location}
                      {house.landmark ? ` • ${house.landmark}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0f332c] px-3 py-1 text-xs font-semibold text-[#6ee7b7]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {availableCount} Available
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#162d4d] px-3 py-1 text-xs font-semibold text-[#7dd3fc]">
                      <DoorOpen className="h-3.5 w-3.5" />
                      {bookedCount} Already Booked
                    </span>
                    <button
                      type="button"
                      onClick={() => setRoomTargetHouse(house)}
                      className="btn-emerald-dark inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Room
                    </button>
                  </div>
                </div>

                {visibleUnits.length === 0 ? (
                  <p className="mt-4 text-sm text-[#9fb0c9]">
                    No rooms match here yet. Click “Add Room” to create a uniquely numbered room.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleUnits.map((unit) => {
                      const isAvailable = unit.status === 'VACANT';
                      const isBookedOrOcc = unit.status === 'BOOKED' || unit.status === 'OCCUPIED';
                      return (
                        <div
                          key={unit.id}
                          className={`flex flex-col justify-between rounded-xl border p-4 ${
                            isAvailable
                              ? 'border-[#1f5954] bg-[#142a3d]'
                              : 'border-[#263c61] bg-[#182946]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#1b3358] px-2 py-0.5 font-mono text-xs font-semibold text-[#122038]">
                                <Hash className="h-3 w-3" />
                                {unit.unique_room_code}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  isAvailable
                                    ? 'bg-[#0f332c] text-[#6ee7b7]'
                                    : isBookedOrOcc
                                      ? 'bg-[#162d4d] text-[#7dd3fc]'
                                      : 'bg-[#1e2d47] text-[#9fb0c9]'
                                }`}
                              >
                                {unit.status === 'VACANT'
                                  ? 'Available'
                                  : unit.status === 'BOOKED'
                                    ? 'Booked'
                                    : unit.status === 'OCCUPIED'
                                      ? 'Occupied'
                                      : 'Maintenance'}
                              </span>
                            </div>

                            <p className="mt-2 font-semibold text-[#e6edf7]">
                              Room {unit.unit_number}
                              {unit.room_name ? ` — ${unit.room_name}` : ''}
                            </p>
                            <p className="text-xs text-[#9fb0c9]">
                              {unit.room_type} • KES {Number(unit.monthly_rent).toLocaleString()}/mo
                            </p>

                            {unit.active_tenant_name && (
                              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#cbd5e1]">
                                <UserCheck className="h-3.5 w-3.5 text-[#34d399]" />
                                Tenant: {unit.active_tenant_name} ({unit.active_tenant_phone})
                              </p>
                            )}
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#263c61] pt-3">
                            <button
                              type="button"
                              onClick={() => setReviewContext({ room: unit, property: house })}
                              className="btn-emerald-soft rounded-lg px-2.5 py-1 text-xs font-semibold"
                            >
                              Reviews ({unit.review_count || 0})
                            </button>
                            {isAvailable ? (
                              <button
                                type="button"
                                onClick={() => setAssignTargetRoom(unit)}
                                className="btn-emerald rounded-lg px-2.5 py-1 text-xs font-semibold"
                              >
                                Assign Tenant
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleVacateRoom(unit.id)}
                                className="btn-amber-soft rounded-lg px-2.5 py-1 text-xs font-semibold"
                              >
                                Mark Available
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Add Room Modal */}
      {roomTargetHouse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateRoom}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-[#263c61] bg-[#122038] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#23385b] pb-3">
              <div>
                <h3 className="text-lg font-semibold text-[#e6edf7]">
                  Add Room to {roomTargetHouse.name}
                </h3>
                <p className="text-xs text-[#9fb0c9]">
                  Every room gets a globally unique room number for tenant identification, reviews, and M-Pesa Paybill matching.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoomTargetHouse(null)}
                className="rounded-lg p-1 text-[#8ca0bd] hover:bg-[#1f3354]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Room Label / Number *</label>
                <input
                  type="text"
                  placeholder="e.g. A1, Room 102"
                  value={roomForm.unit_number}
                  onChange={(e) => setRoomForm({ ...roomForm, unit_number: e.target.value })}
                  required
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                  Unique Room ID (optional, auto-generated if blank)
                </label>
                <input
                  type="text"
                  placeholder="e.g. KH-A1"
                  value={roomForm.unique_room_code}
                  onChange={(e) => setRoomForm({ ...roomForm, unique_room_code: e.target.value })}
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 font-mono text-sm uppercase text-[#e6edf7]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Room Type</label>
                <select
                  value={roomForm.room_type}
                  onChange={(e) => setRoomForm({ ...roomForm, room_type: e.target.value })}
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                >
                  <option value="Single Room">Single Room</option>
                  <option value="Bedsitter">Bedsitter</option>
                  <option value="Studio">Studio</option>
                  <option value="1 Bedroom">1 Bedroom</option>
                  <option value="2 Bedroom">2 Bedroom</option>
                  <option value="3 Bedroom">3 Bedroom</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Monthly Rent (KES) *</label>
                <input
                  type="number"
                  min="500"
                  placeholder="15000"
                  value={roomForm.monthly_rent}
                  onChange={(e) => setRoomForm({ ...roomForm, monthly_rent: e.target.value })}
                  required
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Room Name (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Corner Balcony"
                  value={roomForm.room_name}
                  onChange={(e) => setRoomForm({ ...roomForm, room_name: e.target.value })}
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Initial Status</label>
                <select
                  value={roomForm.status}
                  onChange={(e) => setRoomForm({ ...roomForm, status: e.target.value })}
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                >
                  <option value="VACANT">Available</option>
                  <option value="BOOKED">Booked</option>
                  <option value="OCCUPIED">Occupied</option>
                  <option value="MAINTENANCE">Under Maintenance</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoomTargetHouse(null)}
                className="btn-emerald-soft rounded-xl px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRoom}
                className="btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {savingRoom && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Room
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Tenant / Create Lease Modal */}
      {assignTargetRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-[#263c61] bg-[#122038] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#23385b] pb-3">
              <div>
                <span className="rounded-md bg-[#1b3358] px-2 py-0.5 font-mono text-xs font-semibold text-[#122038]">
                  #{assignTargetRoom.unique_room_code}
                </span>
                <h3 className="mt-1.5 text-lg font-semibold text-[#e6edf7]">
                  Assign Tenant to Room {assignTargetRoom.unit_number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssignTargetRoom(null)}
                className="rounded-lg p-1 text-[#8ca0bd] hover:bg-[#1f3354]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!showNewTenant ? (
              <form onSubmit={handleAssignLease} className="space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-[#cbd5e1]">Select Tenant</label>
                    <button
                      type="button"
                      onClick={() => setShowNewTenant(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#34d399] hover:underline"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Register new tenant
                    </button>
                  </div>
                  <select
                    value={assignTenantId}
                    onChange={(e) => setAssignTenantId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                  >
                    <option value="">Choose a tenant…</option>
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.phone_number})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Lease Start Date</label>
                    <input
                      type="date"
                      value={assignStartDate}
                      onChange={(e) => setAssignStartDate(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Deposit Paid (KES)</label>
                    <input
                      type="number"
                      min="0"
                      value={assignDeposit}
                      onChange={(e) => setAssignDeposit(e.target.value)}
                      className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAssignTargetRoom(null)}
                    className="btn-emerald-soft rounded-xl px-4 py-2 text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingLease}
                    className="btn-emerald rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
                  >
                    {savingLease ? 'Assigning…' : 'Assign & Mark Booked'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleQuickCreateTenant} className="space-y-3 rounded-2xl bg-[#182946] p-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#e6edf7]">Quick Register Tenant</h4>
                  <button
                    type="button"
                    onClick={() => setShowNewTenant(false)}
                    className="text-xs text-[#9fb0c9] underline"
                  >
                    Back to select
                  </button>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    placeholder="First name"
                    value={newTenantForm.first_name}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, first_name: e.target.value })}
                    required
                    className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
                  />
                  <input
                    placeholder="Last name"
                    value={newTenantForm.last_name}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, last_name: e.target.value })}
                    required
                    className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
                  />
                  <input
                    placeholder="Username"
                    value={newTenantForm.username}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, username: e.target.value })}
                    required
                    className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
                  />
                  <input
                    type="email"
                    placeholder="Email"
                    value={newTenantForm.email}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, email: e.target.value })}
                    required
                    className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
                  />
                  <input
                    placeholder="Phone (0712 345 678)"
                    value={newTenantForm.phone_number}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, phone_number: e.target.value })}
                    required
                    className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
                  />
                  <input
                    type="password"
                    placeholder="Initial password (min 6 chars)"
                    value={newTenantForm.password}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, password: e.target.value })}
                    required
                    minLength={6}
                    className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="btn-emerald rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    Create Tenant
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <RoomReviewsModal
        isOpen={Boolean(reviewContext)}
        onClose={() => {
          setReviewContext(null);
          if (onRefresh) void onRefresh();
        }}
        room={reviewContext?.room}
        property={reviewContext?.property}
      />
    </div>
  );
}
