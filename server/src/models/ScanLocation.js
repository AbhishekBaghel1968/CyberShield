'use strict';

const { mongoose } = require('../db/connection');

const scanLocationSchema = new mongoose.Schema(
  {
    scanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Scan',
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    latitude: {
      type: Number,
      default: null,
      min: -90,
      max: 90,
    },
    longitude: {
      type: Number,
      default: null,
      min: -180,
      max: 180,
    },
    accuracyMeters: {
      type: Number,
      default: null,
      min: 0,
    },
    locationSource: {
      type: String,
      enum: ['GPS', 'GEO_IP'],
      required: true,
      index: true,
    },
    city: { type: String, default: null, maxlength: 100 },
    state: { type: String, default: null, maxlength: 100 },
    region: { type: String, default: null, maxlength: 100 },
    country: { type: String, default: null, maxlength: 100 },
    countryCode: { type: String, default: null, maxlength: 10 },
    capturedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: false },
    collection: 'scan_locations',
  }
);

scanLocationSchema.index({ locationSource: 1, capturedAt: -1 });

module.exports =
  mongoose.models.ScanLocation || mongoose.model('ScanLocation', scanLocationSchema);
