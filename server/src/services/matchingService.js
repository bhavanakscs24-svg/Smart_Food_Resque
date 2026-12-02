const FoodDonation = require('../models/FoodDonation');
const FoodRequirement = require('../models/FoodRequirement');

// Haversine distance in km
const haversineKm = ([lng1, lat1], [lng2, lat2]) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const scoreMatch = (donation, requirement, ngoCoords) => {
  let score = 0;
  const reasons = [];

  // Distance score (max 30 pts)
  if (ngoCoords && donation.location?.coordinates) {
    const distKm = haversineKm(donation.location.coordinates, ngoCoords);
    const distScore = Math.max(0, 30 - distKm * 1.5);
    score += distScore;
    if (distKm <= 5) reasons.push(`Very close (${distKm.toFixed(1)} km)`);
    else if (distKm <= 15) reasons.push(`Within preferred distance (${distKm.toFixed(1)} km)`);
    else reasons.push(`${distKm.toFixed(1)} km away`);
  }

  // Category match (25 pts)
  if (requirement.categories?.includes(donation.category)) {
    score += 25;
    reasons.push('Matches requested food category');
  }

  // Quantity match (20 pts)
  const remaining = donation.quantity - donation.claimedQuantity;
  if (remaining >= requirement.quantityNeeded) {
    score += 20;
    reasons.push('Meets quantity requirement');
  } else if (remaining >= requirement.quantityNeeded * 0.5) {
    score += 10;
    reasons.push('Partially meets quantity requirement');
  }

  // Urgency (15 pts)
  const urgencyMap = { critical: 15, high: 10, medium: 5, low: 2 };
  score += urgencyMap[requirement.urgency] || 0;
  if (requirement.urgency === 'critical' || requirement.urgency === 'high') {
    reasons.push(`${requirement.urgency.charAt(0).toUpperCase() + requirement.urgency.slice(1)} urgency need`);
  }

  // Time window (10 pts)
  const hoursLeft = (new Date(donation.availableUntil) - new Date()) / 3600000;
  if (hoursLeft > 0 && hoursLeft <= 4) {
    score += 10;
    reasons.push(`Urgent: only ${hoursLeft.toFixed(0)}h left to collect`);
  } else if (hoursLeft > 4 && hoursLeft <= 24) {
    score += 6;
    reasons.push(`Can be collected before deadline (${hoursLeft.toFixed(0)}h)`);
  } else if (hoursLeft > 24) {
    score += 3;
  }

  // Vegetarian compatibility
  if (requirement.isVegetarianOnly && !donation.isVegetarian) {
    score -= 50; // Hard penalty
    reasons.push('⚠ Vegetarian-only requirement not met');
  }

  const label = score >= 60 ? 'High match' : score >= 35 ? 'Good match' : 'Possible match';
  return { score: Math.max(0, Math.round(score)), label, reasons };
};

exports.getMatchesForNgo = async (req, res, next) => {
  try {
    const { requirementId, lat, lng, radius = 30 } = req.query;

    let requirement = null;
    if (requirementId) {
      requirement = await FoodRequirement.findById(requirementId);
    }

    const ngoCoords = lat && lng ? [parseFloat(lng), parseFloat(lat)] :
      req.user.location?.coordinates?.length ? req.user.location.coordinates : null;

    const geoFilter = ngoCoords ? {
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: ngoCoords },
          $maxDistance: parseFloat(radius) * 1000,
        },
      },
    } : {};

    const donations = await FoodDonation.find({
      ...geoFilter,
      status: { $in: ['available', 'claim_requested'] },
      availableUntil: { $gt: new Date() },
    }).populate('donorId', 'name location').limit(50);

    const scored = donations.map(d => {
      const matchResult = requirement ? scoreMatch(d, requirement, ngoCoords) : { score: 50, label: 'Available', reasons: ['No requirement specified'] };
      return { donation: d, ...matchResult };
    }).filter(m => m.score > 0).sort((a, b) => b.score - a.score);

    res.json({ success: true, matches: scored });
  } catch (err) { next(err); }
};

exports.getMatchesForDonation = async (req, res, next) => {
  try {
    const donation = await FoodDonation.findById(req.params.donationId);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    const donorCoords = donation.location?.coordinates;
    const requirements = await FoodRequirement.find({ isActive: true }).populate('ngoId', 'name orgProfile location');

    const scored = requirements.map(req => {
      const ngoCoords = req.ngoId?.location?.coordinates?.length ? req.ngoId.location.coordinates : null;
      const matchResult = scoreMatch(donation, req, ngoCoords);
      return { requirement: req, ...matchResult };
    }).filter(m => m.score > 0).sort((a, b) => b.score - a.score).slice(0, 10);

    res.json({ success: true, matches: scored });
  } catch (err) { next(err); }
};

module.exports = { ...exports, scoreMatch, haversineKm };
