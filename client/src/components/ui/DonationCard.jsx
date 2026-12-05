import { useState } from 'react';
import { MapPin, Clock, Package, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { STATUS_COLORS, STATUS_LABELS, CATEGORY_ICONS, CATEGORY_LABELS, timeLeft, getUploadUrl } from '../../utils/helpers';

const DonationCard = ({ donation, actions }) => {
  const [renderedAt] = useState(() => Date.now());
  const isUrgent = new Date(donation.availableUntil) - renderedAt < 4 * 3600000;

  return (
    <div className={`card-hover relative ${isUrgent && donation.status === 'available' ? 'border-orange-200' : ''}`}>
      {isUrgent && donation.status === 'available' && (
        <div className="absolute top-3 right-3 badge badge-orange animate-pulse">Urgent</div>
      )}
      {donation.safetyFlagged && (
        <div className="absolute top-3 left-3 badge badge-red">⚠ Safety Flag</div>
      )}

      {donation.images?.[0] ? (
        <img src={getUploadUrl(donation.images[0])} alt={donation.title} className="w-full h-40 object-cover rounded-xl mb-4 -mt-2 -mx-2" style={{ width: 'calc(100% + 1rem)' }} />
      ) : (
        <div className="w-full h-32 bg-forest-50 rounded-xl mb-4 flex items-center justify-center text-4xl">
          {CATEGORY_ICONS[donation.category] || '🍽️'}
        </div>
      )}

      <div className="flex items-start justify-between gap-2 mb-2">
        <h3 className="font-semibold text-gray-900 text-sm leading-tight line-clamp-2">{donation.title}</h3>
        <span className={`${STATUS_COLORS[donation.status] || 'badge-gray'} flex-shrink-0`}>{STATUS_LABELS[donation.status]}</span>
      </div>

      <div className="flex items-center gap-1 mb-3">
        <span className="text-xs bg-forest-50 text-forest-700 px-2 py-0.5 rounded-full">
          {CATEGORY_ICONS[donation.category]} {CATEGORY_LABELS[donation.category]}
        </span>
        {donation.isVegetarian && <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full">🌿 Veg</span>}
      </div>

      <div className="space-y-1.5 text-xs text-gray-500">
        <div className="flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5" />
          <span>{donation.quantity} {donation.quantityUnit}</span>
          {donation.estimatedServings && <span className="text-gray-400">· ~{donation.estimatedServings} servings</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" />
          <span className="truncate">{donation.pickupAddress}</span>
        </div>
        <div className={`flex items-center gap-1.5 ${isUrgent ? 'text-orange-600 font-medium' : ''}`}>
          <Clock className="w-3.5 h-3.5" />
          <span>{timeLeft(donation.availableUntil)}</span>
        </div>
        {donation.donorId?.name && (
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>{donation.donorId.name}</span>
          </div>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <Link to={`/donations/${donation._id}`} className="btn btn-secondary btn-sm flex-1">View Details</Link>
        {actions}
      </div>
    </div>
  );
};

export default DonationCard;
