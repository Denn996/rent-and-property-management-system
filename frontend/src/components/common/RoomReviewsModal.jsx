import { useCallback, useEffect, useState } from 'react';
import { Loader2, MapPin, MessageSquare, Star, X } from 'lucide-react';
import { rentApi } from '../../api/rentApi';

export default function RoomReviewsModal({ isOpen, onClose, room, property }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const roomId = room?.id;

  const loadReviews = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setError('');
    try {
      const res = await rentApi.getReviews({ unit: roomId });
      setReviews(res.data || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load reviews for this room.');
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (isOpen && roomId) {
      const timeoutId = setTimeout(() => {
        void loadReviews();
      }, 0);
      return () => clearTimeout(timeoutId);
    }
    return undefined;
  }, [isOpen, roomId, loadReviews]);

  if (!isOpen || !room) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await rentApi.createReview({
        unit: room.id,
        rating: Number(rating),
        title: title.trim(),
        comment: comment.trim(),
      });
      setTitle('');
      setComment('');
      setRating(5);
      setSuccess('Your review has been saved.');
      await loadReviews();
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge =
    room.status === 'VACANT'
      ? 'bg-[#0f332c] text-[#6ee7b7]'
      : room.status === 'MAINTENANCE'
        ? 'bg-[#1e2d47] text-[#9fb0c9]'
        : 'bg-[#162d4d] text-[#7dd3fc]';

  const statusLabel =
    room.status === 'VACANT'
      ? 'Available'
      : room.status === 'MAINTENANCE'
        ? 'Maintenance'
        : 'Already Booked';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-review-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#263c61] bg-[#122038] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#23385b] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-[#1b3358] px-2.5 py-1 font-mono text-xs font-semibold text-[#122038]">
                #{room.unique_room_code}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge}`}>
                {statusLabel}
              </span>
              <span className="text-xs font-medium text-[#9fb0c9]">{room.room_type}</span>
            </div>
            <h3 id="room-review-title" className="mt-2 text-lg font-semibold text-[#e6edf7]">
              {property?.name || room.property_name} — Room {room.unit_number}
              {room.room_name ? ` (${room.room_name})` : ''}
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[#9fb0c9]">
              <MapPin className="h-4 w-4 shrink-0 text-[#34d399]" />
              <span>
                {[property?.area || room.property_area, property?.location || room.property_location, property?.landmark || room.property_landmark]
                  .filter(Boolean)
                  .join(' • ')}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8ca0bd] hover:bg-[#1f3354] hover:text-[#e6edf7]"
            aria-label="Close room details"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 rounded-2xl bg-[#182946] p-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-[#9fb0c9]">Unique Room ID</p>
            <p className="font-mono font-semibold text-[#e6edf7]">{room.unique_room_code}</p>
          </div>
          <div>
            <p className="text-xs text-[#9fb0c9]">Monthly Rent</p>
            <p className="font-semibold text-[#e6edf7]">KES {Number(room.monthly_rent).toLocaleString()}</p>
          </div>
          <div>
            <p className="text-xs text-[#9fb0c9]">Floor</p>
            <p className="font-medium text-[#e6edf7]">{room.floor || 'Standard'}</p>
          </div>
        </div>

        {room.description && (
          <p className="mt-3 text-sm text-[#9fb0c9]">{room.description}</p>
        )}

        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-[#e6edf7]">
              <MessageSquare className="h-4 w-4 text-[#34d399]" />
              Tenant Reviews for #{room.unique_room_code} ({reviews.length})
            </h4>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-[#9fb0c9]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading reviews…
            </div>
          ) : reviews.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#2c446e] p-4 text-sm text-[#9fb0c9]">
              No reviews yet for room #{room.unique_room_code}. Be the first to review it!
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-[#263c61] bg-[#182946] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#e6edf7]">
                      {rev.title || `Review by ${rev.reviewer_name}`}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#332711] px-2 py-0.5 text-xs font-semibold text-[#fcd34d]">
                      <Star className="h-3.5 w-3.5 fill-[#c9a145] text-[#b48a2c]" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#cbd5e1]">{rev.comment}</p>
                  <p className="mt-1.5 text-xs text-[#8ca0bd]">
                    {rev.reviewer_name} • {new Date(rev.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-[#263c61] bg-[#182946] p-4">
            <h5 className="text-sm font-semibold text-[#e6edf7]">
              Leave a review for room #{room.unique_room_code}
            </h5>
            {error && <p className="text-xs font-medium text-[#fca5a5]">{error}</p>}
            {success && <p className="text-xs font-medium text-[#6ee7b7]">{success}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                aria-label="Room rating"
                className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
              >
                <option value="5">5 - Excellent</option>
                <option value="4">4 - Very Good</option>
                <option value="3">3 - Good</option>
                <option value="2">2 - Fair</option>
                <option value="1">1 - Needs Improvement</option>
              </select>
              <input
                type="text"
                placeholder="Review headline (optional)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
              />
            </div>
            <textarea
              rows="2"
              placeholder="Share feedback on water, security, cleanliness, or location..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required
              className="w-full rounded-xl border border-[#2c446e] bg-[#122038] px-3 py-2 text-sm text-[#e6edf7]"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-emerald rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? 'Submitting…' : 'Post review'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
