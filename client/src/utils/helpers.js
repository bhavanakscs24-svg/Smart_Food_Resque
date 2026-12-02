export const STATUS_COLORS = {
  draft: 'badge-gray',
  available: 'badge-green',
  claim_requested: 'badge-yellow',
  claimed: 'badge-blue',
  volunteer_assigned: 'badge-blue',
  pickup_in_progress: 'badge-orange',
  picked_up: 'badge-orange',
  delivered: 'badge-blue',
  completed: 'badge-green',
  cancelled: 'badge-red',
  expired: 'badge-red',
  flagged: 'badge-red',
};

export const STATUS_LABELS = {
  draft: 'Draft', available: 'Available', claim_requested: 'Claim Requested',
  claimed: 'Claimed', volunteer_assigned: 'Volunteer Assigned',
  pickup_in_progress: 'Pickup In Progress', picked_up: 'Picked Up',
  delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled',
  expired: 'Expired', flagged: 'Flagged',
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
