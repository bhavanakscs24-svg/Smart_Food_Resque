require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const connectDB = require('../config/db');
const { Achievement, PaymentConfig } = require('../models/VolunteerRewards');

const DEFAULT_ACHIEVEMENTS = [
  { key: 'first_delivery',   title: 'First Delivery',    icon: '🌱', description: 'Completed your first verified delivery.',       condition: { type: 'delivery_count', threshold: 1  }, pointsReward: 10, isCertificate: false },
  { key: 'food_saver',       title: 'Food Saver',        icon: '🥗', description: 'Completed 10 verified deliveries.',             condition: { type: 'delivery_count', threshold: 10 }, pointsReward: 25, isCertificate: false },
  { key: 'community_hero',   title: 'Community Hero',    icon: '🦸', description: 'Completed 25 verified deliveries.',             condition: { type: 'delivery_count', threshold: 25 }, pointsReward: 50, isCertificate: true  },
  { key: 'super_volunteer',  title: 'Super Volunteer',   icon: '⭐', description: 'Completed 50 verified deliveries.',             condition: { type: 'delivery_count', threshold: 50 }, pointsReward: 100, isCertificate: true },
  { key: 'food_champion',    title: 'Food Champion',     icon: '🏆', description: 'Completed 100 verified deliveries.',            condition: { type: 'delivery_count', threshold: 100 }, pointsReward: 200, isCertificate: true },
  { key: 'on_time_hero',     title: 'On-Time Hero',      icon: '⚡', description: 'Achieved 10 on-time pickups.',                  condition: { type: 'on_time_count',  threshold: 10 }, pointsReward: 30, isCertificate: false },
  { key: 'emergency_helper', title: 'Emergency Helper',  icon: '🚨', description: 'Completed 5 urgent deliveries.',               condition: { type: 'urgent_count',   threshold: 5  }, pointsReward: 40, isCertificate: false },
  { key: 'impact_500',       title: 'Impact Maker',      icon: '💫', description: 'Earned 500 total impact points.',              condition: { type: 'points_total',   threshold: 500 }, pointsReward: 50, isCertificate: false },
];

const seedRewards = async () => {
  for (const ach of DEFAULT_ACHIEVEMENTS) {
    await Achievement.findOneAndUpdate({ key: ach.key }, ach, { upsert: true, new: true });
    console.log(`Achievement seeded: ${ach.title}`);
  }

  await PaymentConfig.findOneAndUpdate(
    { key: 'default' },
    { key: 'default', baseAmount: 20, ratePerKm: 5, ratePerHour: 20, maxHandling: 30, maxUrgencyBonus: 30,
      pointsDelivery: 50, pointsOnTime: 20, pointsAccurateQty: 15, pointsSafeHandling: 15, pointsUrgent: 20 },
    { upsert: true, new: true }
  );
  console.log('Payment config seeded.');
};

if (require.main === module) {
  connectDB()
    .then(() => seedRewards())
    .then(() => process.exit(0))
    .catch((err) => { console.error(err); process.exit(1); });
}

module.exports = { seedRewards, DEFAULT_ACHIEVEMENTS };
