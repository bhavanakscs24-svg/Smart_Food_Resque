export const STATUS_COLORS = {
  // Donation & assignment statuses
  draft: 'badge-gray',
  available: 'badge-green',
  claim_requested: 'badge-yellow',
  claimed: 'badge-blue',
  volunteer_assigned: 'badge-blue',
  assigned: 'badge-blue',
  accepted: 'badge-blue',
  pickup_in_progress: 'badge-orange',
  picked_up: 'badge-orange',
  in_transit: 'badge-orange',
  delivered: 'badge-blue',
  completed: 'badge-green',
  cancelled: 'badge-red',
  expired: 'badge-red',
  flagged: 'badge-red',
  delayed: 'badge-orange',
  reassignment_required: 'badge-red',
  delivery_failed: 'badge-red',
  under_review: 'badge-yellow',
  // Claim statuses
  pending: 'badge-yellow',
  approved: 'badge-green',
  rejected: 'badge-red',
  // Payout statuses
  pending_verification: 'badge-gray',
  payout_requested: 'badge-yellow',
  processing: 'badge-blue',
  paid: 'badge-green',
  on_hold: 'badge-orange',
};

export const STATUS_LABELS = {
  // Donation & assignment statuses
  draft: 'Draft',
  available: 'Available',
  claim_requested: 'Claim Requested',
  claimed: 'Claimed',
  volunteer_assigned: 'Volunteer Assigned',
  assigned: 'Assigned',
  accepted: 'Accepted',
  pickup_in_progress: 'Pickup In Progress',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
  flagged: 'Flagged',
  delayed: 'Delayed',
  reassignment_required: 'Reassignment Required',
  delivery_failed: 'Delivery Failed',
  under_review: 'Under Review',
  // Claim statuses
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  // Payout statuses
  pending_verification: 'Pending Verification',
  payout_requested: 'Payout Requested',
  processing: 'Processing',
  paid: 'Paid',
  on_hold: 'On Hold',
};

export const CATEGORY_LABELS = {
  cooked_meals: 'Cooked Meals', bakery: 'Bakery', fruits: 'Fruits',
  vegetables: 'Vegetables', packaged: 'Packaged', beverages: 'Beverages', other: 'Other',
};

export const CATEGORY_ICONS = {
  cooked_meals: '🍱', bakery: '🥖', fruits: '🍎',
  vegetables: '🥦', packaged: '📦', beverages: '🥤', other: '🍽️',
};

export const URGENCY_COLORS = {
  low: 'badge-gray', medium: 'badge-yellow', high: 'badge-orange', critical: 'badge-red',
};

export const formatDate = (date) => {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatDateTime = (date) => {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const toLocalDateTimeInput = (date) => {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const timeAgo = (date) => {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

export const timeLeft = (date) => {
  const diff = new Date(date).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (hrs > 24) return `${Math.floor(hrs / 24)}d left`;
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  return `${mins}m left`;
};

export const getErrorMessage = (err) =>
  err?.response?.data?.message || err?.message || 'Something went wrong';

export const getUploadUrl = (filePath) => {
  if (!filePath) return '';
  if (/^https?:\/\//i.test(filePath) || filePath.startsWith('blob:')) return filePath;
  const apiUrl = import.meta.env.VITE_API_URL || '';
  if (/^https?:\/\//i.test(apiUrl)) {
    const origin = apiUrl.replace(/\/api\/?$/, '');
    return `${origin}${filePath.startsWith('/') ? filePath : `/${filePath}`}`;
  }
  return filePath;
};
