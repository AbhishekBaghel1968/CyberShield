'use strict';

const { mongoose } = require('../db/connection');

const fraudIncidentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Scan',
      default: null,
      index: true,
    },
    incidentCity: { type: String, default: null, maxlength: 100 },
    incidentState: { type: String, default: null, maxlength: 100 },
    incidentCountry: { type: String, default: 'India', maxlength: 100 },
    approxLatitude: { type: Number, default: null, min: -90, max: 90 },
    approxLongitude: { type: Number, default: null, min: -180, max: 180 },
    incidentDate: { type: Date, required: true, index: true },
    fraudCategory: { type: String, required: true, maxlength: 80, index: true },
    transactionRef: { type: String, default: null, maxlength: 120 },
    description: { type: String, required: true, maxlength: 1500 },
    verificationStatus: {
      type: String,
      enum: ['USER_REPORTED_UNVERIFIED', 'REVIEWED'],
      default: 'USER_REPORTED_UNVERIFIED',
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
    collection: 'fraud_incidents',
  }
);

fraudIncidentSchema.index({ userId: 1, createdAt: -1 });
fraudIncidentSchema.index({ incidentState: 1, incidentCity: 1 });

module.exports =
  mongoose.models.FraudIncident || mongoose.model('FraudIncident', fraudIncidentSchema);
