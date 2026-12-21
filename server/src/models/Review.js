import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    changeRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChangeRequest',
      required: true,
      index: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    decision: {
      type: String,
      enum: ['Under Review', 'Changes Requested', 'Approved', 'Rejected', 'Ready to Merge'],
      required: true,
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    revision: {
      type: Number,
      required: true,
      default: 1,
    },
    qualityGateSnapshot: {
      passed: { type: Boolean, default: false },
      checks: {
        type: [
          {
            key: String,
            label: String,
            passed: Boolean,
            detail: String,
          },
        ],
        default: [],
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

reviewSchema.index({ changeRequest: 1, createdAt: -1 });

const Review = mongoose.model('Review', reviewSchema);
export default Review;
