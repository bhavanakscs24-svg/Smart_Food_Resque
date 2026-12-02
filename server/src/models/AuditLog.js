const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actorRole: String,
  action: { type: String, required: true },
  entityType: String,
  entityId: mongoose.Schema.Types.ObjectId,
  meta: mongoose.Schema.Types.Mixed,
  ipAddress: String,
}, { timestamps: true });

auditLogSchema.index({ actor: 1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });
auditLogSchema.index({ createdAt: -1 });

const feedbackReportSchema = new mongoose.Schema({
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  entityType: { type: String, enum: ['donation', 'user', 'claim', 'assignment'], required: true },
  entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
  reason: { type: String, required: true, maxlength: 1000 },
  category: { type: String, enum: ['unsafe_food', 'fraud', 'inappropriate', 'quality_issue', 'other'], default: 'other' },
  status: { type: String, enum: ['open', 'under_review', 'resolved', 'dismissed'], default: 'open' },
  adminNotes: String,
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolvedAt: Date,
}, { timestamps: true });

feedbackReportSchema.index({ status: 1 });
feedbackReportSchema.index({ reporterId: 1 });

module.exports = {
  AuditLog: mongoose.model('AuditLog', auditLogSchema),
  FeedbackReport: mongoose.model('FeedbackReport', feedbackReportSchema),
};
