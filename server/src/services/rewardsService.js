const PointsTransaction = require('../models/PointsTransaction');
const { Achievement, VolunteerAchievement, PaymentConfig } = require('../models/VolunteerRewards');
const User = require('../models/User');
const notificationService = require('./notificationService');
const { AuditLog } = require('../models/AuditLog');

// ── Points ────────────────────────────────────────────────────────────────────

/**
 * Award points to a volunteer. Uses dedupKey to prevent duplicate awards.
 * dedupKey format: `${assignmentId}:${reason}`
 */
const awardPoints = async (volunteerId, points, reason, description, assignmentId = null, actorId = null) => {
  // Use undefined (not null) when no assignmentId so MongoDB's sparse unique index omits it
  const payload = {
    volunteerId,
    points,
    reason,
    description,
    awardedBy: actorId || undefined,
  };
  if (assignmentId) {
    payload.assignmentId = assignmentId;
    payload.dedupKey = `${assignmentId}:${reason}`;
  }

  try {
    const tx = await PointsTransaction.create(payload);

    // Update user's total impact score atomically
    await User.findByIdAndUpdate(volunteerId, { $inc: { impactScore: points } });

    return tx;
  } catch (err) {
    if (err.code === 11000) return null; // duplicate — silently skip
    throw err;
  }
};

// ── Achievements ──────────────────────────────────────────────────────────────

const checkAndGrantAchievements = async (volunteerId) => {
  const achievements = await Achievement.find({ isActive: true });
  const user = await User.findById(volunteerId).select('impactScore volunteerProfile');
  const completedCount = user?.volunteerProfile?.completedDeliveries || 0;

  for (const ach of achievements) {
    // Check if already earned
    const already = await VolunteerAchievement.findOne({ volunteerId, achievementId: ach._id });
    if (already) continue;

    let earned = false;
    switch (ach.condition.type) {
      case 'delivery_count':
        earned = completedCount >= ach.condition.threshold;
        break;
      case 'points_total':
        earned = (user?.impactScore || 0) >= ach.condition.threshold;
        break;
      case 'on_time_count': {
        const onTimeTxs = await PointsTransaction.countDocuments({ volunteerId, reason: 'on_time_bonus' });
        earned = onTimeTxs >= ach.condition.threshold;
        break;
      }
      case 'urgent_count': {
        const urgentTxs = await PointsTransaction.countDocuments({ volunteerId, reason: 'urgent_delivery_bonus' });
        earned = urgentTxs >= ach.condition.threshold;
        break;
      }
    }

    if (earned) {
      try {
        await VolunteerAchievement.create({ volunteerId, achievementId: ach._id });

        // Award bonus points for achievement
        if (ach.pointsReward > 0) {
          await awardPoints(volunteerId, ach.pointsReward, 'achievement_bonus',
            `Achievement unlocked: ${ach.title}`, null, null);
        }

        await notificationService.create(
          volunteerId, 'achievement_unlocked', `Achievement Unlocked: ${ach.title}`,
          `🏅 You earned the "${ach.title}" badge! ${ach.description || ''}`,
          'user', volunteerId
        );

        if (ach.isCertificate) {
          await notificationService.create(
            volunteerId, 'certificate_ready', 'Certificate Ready',
            `Your certificate for "${ach.title}" is ready to download.`,
            'user', volunteerId
          );
        }
      } catch (e) {
        if (e.code !== 11000) console.error('[achievements] Grant failed:', e.message);
      }
    }
  }
};

// ── Payment calculation ───────────────────────────────────────────────────────

const getConfig = async () => {
  let cfg = await PaymentConfig.findOne({ key: 'default' });
  if (!cfg) cfg = await PaymentConfig.create({ key: 'default' });
  return cfg;
};

/**
 * Calculate delivery payment from assignment data.
 * All calculation happens server-side.
 */
const calculatePayment = async (assignment, donation) => {
  const cfg = await getConfig();

  const distanceKm = Math.max(0, assignment.distanceKm || 0);
  const durationHours = Math.max(0, (assignment.durationMinutes || 0) / 60);

  // Handling allowance based on quantity
  const qty = donation?.quantity || 0;
  let handlingAllowance = 0;
  if (qty > 50) handlingAllowance = cfg.maxHandling;
  else if (qty > 20) handlingAllowance = Math.round(cfg.maxHandling * 0.6);
  else if (qty > 5) handlingAllowance = Math.round(cfg.maxHandling * 0.3);

  // Urgency bonus — only if admin approved
  const urgencyBonus = (assignment.isUrgent && assignment.urgencyBonusApproved)
    ? cfg.maxUrgencyBonus : 0;

  const baseAmount      = cfg.baseAmount;
  const distanceAmount  = Math.round(distanceKm * cfg.ratePerKm * 100) / 100;
  const timeAmount      = Math.round(durationHours * cfg.ratePerHour * 100) / 100;
  const totalAmount     = Math.round((baseAmount + distanceAmount + timeAmount + handlingAllowance + urgencyBonus) * 100) / 100;

  return {
    baseAmount, distanceKm, distanceAmount,
    durationMinutes: assignment.durationMinutes || 0, timeAmount,
    handlingAllowance, urgencyBonus, totalAmount,
    ratesSnapshot: {
      baseAmount: cfg.baseAmount, ratePerKm: cfg.ratePerKm,
      ratePerHour: cfg.ratePerHour, maxHandling: cfg.maxHandling,
      maxUrgencyBonus: cfg.maxUrgencyBonus,
    },
  };
};

/**
 * Award all points for a completed verified delivery.
 * Called once after NGO confirms delivery.
 */
const awardDeliveryPoints = async (assignment, volunteerId) => {
  const cfg = await getConfig();
  const results = [];

  // Base delivery points
  results.push(await awardPoints(volunteerId, cfg.pointsDelivery, 'delivery_completed',
    'Completed a verified delivery', assignment._id));

  // On-time bonus: pickup within 1h of assignment
  if (assignment.pickupVerifiedAt && assignment.createdAt) {
    const pickupHours = (new Date(assignment.pickupVerifiedAt) - new Date(assignment.createdAt)) / 3600000;
    if (pickupHours <= 1) {
      results.push(await awardPoints(volunteerId, cfg.pointsOnTime, 'on_time_bonus',
        'Picked up food within 1 hour of assignment', assignment._id));
    }
  }

  // Accurate quantity bonus
  if (assignment.quantityDispatched && assignment.quantityReceived) {
    const ratio = assignment.quantityReceived / assignment.quantityDispatched;
    if (ratio >= 0.95) {
      results.push(await awardPoints(volunteerId, cfg.pointsAccurateQty, 'accurate_quantity_bonus',
        'Delivered accurate quantity (≥95%)', assignment._id));
    }
  }

  // Safe handling bonus
  if (assignment.foodConditionOk) {
    results.push(await awardPoints(volunteerId, cfg.pointsSafeHandling, 'safe_handling_bonus',
      'Food delivered in good condition', assignment._id));
  }

  // Urgent delivery bonus
  if (assignment.isUrgent) {
    results.push(await awardPoints(volunteerId, cfg.pointsUrgent, 'urgent_delivery_bonus',
      'Completed an urgent delivery', assignment._id));
  }

  const totalAwarded = results.filter(Boolean).reduce((s, t) => s + (t?.points || 0), 0);

  if (totalAwarded > 0) {
    await notificationService.create(
      volunteerId, 'points_awarded', `+${totalAwarded} Impact Points Earned!`,
      `You earned ${totalAwarded} points for completing the delivery.`,
      'assignment', assignment._id
    );
  }

  // Check achievements after awarding points
  await checkAndGrantAchievements(volunteerId);

  return totalAwarded;
};

module.exports = { awardPoints, awardDeliveryPoints, checkAndGrantAchievements, calculatePayment, getConfig };
