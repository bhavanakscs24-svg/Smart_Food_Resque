const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const User = require('../models/User');
// CSV export uses manual string building (no extra dependency needed)

exports.getOverview = async (req, res, next) => {
  try {
    const [
      totalDonations, completedDonations, activeDonations, expiredDonations, cancelledDonations,
      totalUsers, ngoCount, volunteerCount, donorCount,
      totalAssignments, completedAssignments,
    ] = await Promise.all([
      FoodDonation.countDocuments(),
      FoodDonation.countDocuments({ status: 'completed' }),
      FoodDonation.countDocuments({ status: { $in: ['available', 'claim_requested', 'claimed', 'volunteer_assigned', 'pickup_in_progress', 'picked_up', 'delivered'] } }),
      FoodDonation.countDocuments({ status: 'expired' }),
      FoodDonation.countDocuments({ status: 'cancelled' }),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ role: 'ngo', isActive: true }),
      User.countDocuments({ role: 'volunteer', isActive: true }),
      User.countDocuments({ role: 'donor', isActive: true }),
      VolunteerAssignment.countDocuments(),
      VolunteerAssignment.countDocuments({ status: 'completed' }),
    ]);

    // Aggregate food redistributed (completed donations)
    const redistributedAgg = await FoodDonation.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, totalQuantity: { $sum: '$quantity' }, totalServings: { $sum: '$estimatedServings' } } },
    ]);
    const redistributed = redistributedAgg[0] || { totalQuantity: 0, totalServings: 0 };

    res.json({
      success: true,
      data: {
        donations: { total: totalDonations, completed: completedDonations, active: activeDonations, expired: expiredDonations, cancelled: cancelledDonations },
        users: { total: totalUsers, donors: donorCount, ngos: ngoCount, volunteers: volunteerCount },
        assignments: { total: totalAssignments, completed: completedAssignments },
        impact: {
          quantityRedistributedKg: redistributed.totalQuantity,
          estimatedServings: redistributed.totalServings,
          servingsNote: 'Estimated servings are donor-provided values. Actual servings may vary.',
          wasteAvoidedNote: 'Waste avoided is estimated as quantity redistributed. No environmental conversion factor is applied.',
        },
      },
    });
  } catch (err) { next(err); }
};

exports.getDonationTrends = async (req, res, next) => {
  try {
    const { days = 30 } = req.query;
    const since = new Date(Date.now() - parseInt(days) * 24 * 60 * 60 * 1000);

    const trends = await FoodDonation.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } },
      { $sort: { _id: 1 } },
    ]);

    const byCategory = await FoodDonation.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    const byStatus = await FoodDonation.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    res.json({ success: true, data: { trends, byCategory, byStatus } });
  } catch (err) { next(err); }
};

exports.exportCsv = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const filter = {};
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) filter.createdAt.$lte = new Date(to);
    }

    const donations = await FoodDonation.find(filter).populate('donorId', 'name email').lean();

    const rows = donations.map(d => ({
      id: d._id.toString(),
      title: d.title,
      category: d.category,
      quantity: d.quantity,
      unit: d.quantityUnit,
      servings: d.estimatedServings || '',
      status: d.status,
      donor: d.donorId?.name || '',
      donorEmail: d.donorId?.email || '',
      createdAt: d.createdAt?.toISOString() || '',
      availableUntil: d.availableUntil?.toISOString() || '',
    }));

    const headers = Object.keys(rows[0] || {}).map(k => `${k}`).join(',');
    const csvRows = rows.map(r => Object.values(r).map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = [headers, ...csvRows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="donations-${Date.now()}.csv"`);
    res.send(csv);
  } catch (err) { next(err); }
};

exports.getDonorInsights = async (req, res, next) => {
  try {
    const donorId = req.user._id;
    const donations = await FoodDonation.find({ donorId }).lean();

    const byCategory = {};
    const byMonth = {};
    let totalCompleted = 0;
    let totalQuantity = 0;

    donations.forEach(d => {
      byCategory[d.category] = (byCategory[d.category] || 0) + 1;
      const month = d.createdAt?.toISOString().slice(0, 7);
      if (month) byMonth[month] = (byMonth[month] || 0) + 1;
      if (d.status === 'completed') { totalCompleted++; totalQuantity += d.quantity || 0; }
    });

    const topCategory = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0]?.[0];
    const busyMonth = Object.entries(byMonth).sort((a, b) => b[1] - a[1])[0]?.[0];

    res.json({
      success: true,
      insights: {
        totalDonations: donations.length,
        completedDonations: totalCompleted,
        totalQuantityKg: totalQuantity,
        byCategory,
        byMonth,
        suggestions: [
          topCategory ? `Your most donated category is ${topCategory}. Consider scheduling regular donations.` : null,
          busyMonth ? `You donated most in ${busyMonth}. Plan ahead for similar periods.` : null,
          totalCompleted < donations.length * 0.5 ? 'Some donations expired or were cancelled. Try shorter availability windows.' : null,
        ].filter(Boolean),
        note: 'These insights are based on your own donation history and are suggestions only.',
      },
    });
  } catch (err) { next(err); }
};
