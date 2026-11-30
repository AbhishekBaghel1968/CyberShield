'use strict';

const { mongoose } = require('../db/connection');

const indicatorSchema = new mongoose.Schema(
  {
    id: { type: String, default: null },
    label: { type: String, default: null },
    weight: { type: Number, default: 0 },
  },
  { _id: false }
);

const scanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    scanType: {
      type: String,
      enum: ['url', 'sms', 'email', 'upi'],
      required: true,
      index: true,
    },
    inputSummary: {
      type: String,
      required: true,
      maxlength: 512,
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    riskCategory: {
      type: String,
      required: true,
      maxlength: 50,
    },
    indicators: {
      type: [indicatorSchema],
      default: [],
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: false },
    collection: 'scans',
  }
);

scanSchema.index({ userId: 1, createdAt: -1 });
scanSchema.index({ riskScore: 1, createdAt: -1 });
scanSchema.index({ createdAt: -1 });

module.exports = mongoose.models.Scan || mongoose.model('Scan', scanSchema);
