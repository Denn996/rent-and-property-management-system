import { useCallback, useEffect, useState } from 'react';
import { Building2, DoorOpen, MapPin, Plus, RefreshCw } from 'lucide-react';

export default function ManagedRentals({ apiBaseUrl, authToken, onAddProperty }) {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchProperties = useCallback(async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/properties/managed/`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!response.ok) {
        throw new Error('We could not load managed rental properties. Please try again.');
      }

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error('The rental property response was not in the expected format.');
      }
      setProperties(data);
      setError('');
    } catch (requestError) {
      console.error('Failed to load managed rentals:', requestError);
      setError(requestError.message || 'We could not load managed rental properties.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, authToken]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void fetchProperties();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [fetchProperties]);

  return (
    <section className="space-y-4" aria-labelledby="managed-rentals-heading">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-[#34d399]">RENTAL DIRECTORY</p>
          <h2 id="managed-rentals-heading" className="mt-1 text-xl font-semibold text-[#e6edf7]">
            Rentals managed by Haven
          </h2>
          <p className="mt-1 text-sm text-[#9fb0c9]">
            Browse the properties on our platform and see their current availability.
          </p>
        </div>
        {!loading && !error && (
          <span className="w-fit rounded-full bg-[#162d4d] px-3 py-1.5 text-xs font-semibold text-[#7dd3fc]">
            {properties.length} {properties.length === 1 ? 'property' : 'properties'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading rental properties">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-44 animate-pulse rounded-2xl border border-[#263c61] bg-[#122038]" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-[#6e2d35] bg-[#38181c] p-4 text-sm text-[#fca5a5] sm:flex-row sm:items-center sm:justify-between">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchProperties();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-[#6e2d35] px-3 py-2 font-semibold transition hover:bg-[#4a2025]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : properties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#264c7d] bg-[#122038] p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#162d4d] text-[#34d399]">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="mt-3 font-semibold text-[#e6edf7]">No rentals listed yet</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#9fb0c9]">
            Managed rental properties will appear here as soon as they are added.
          </p>
          {onAddProperty && (
            <button
              type="button"
              onClick={onAddProperty}
              className="btn-emerald mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add your first property
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {properties.map((property) => (
            <article
              key={property.id}
              className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-gray-900/[0.03] transition hover:-translate-y-0.5 hover:border-[#264c7d] hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#162d4d] text-[#34d399]">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="rounded-full bg-[#182946] px-2.5 py-1 text-xs font-medium text-[#cbd5e1]">
                  {property.total_units} {property.total_units === 1 ? 'unit' : 'units'}
                </span>
              </div>
              <h3 className="mt-4 truncate text-base font-semibold text-[#e6edf7]" title={property.name}>
                {property.name}
              </h3>
              <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-[#9fb0c9]" title={property.location}>
                <MapPin className="h-4 w-4 shrink-0 text-[#788ba8]" aria-hidden="true" />
                {property.location}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#23385b] pt-4 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#6ee7b7]">
                  <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                  {property.available_units} available
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#9fb0c9]">
                  <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {property.occupied_units} occupied
                </span>
                {property.total_units - property.available_units - property.occupied_units > 0 && (
                  <span className="text-[#fcd34d]">
                    {property.total_units - property.available_units - property.occupied_units} in maintenance
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
