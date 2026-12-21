import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema(
  {
    changeRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChangeRequest',
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorRole: {
      type: String,
      enum: ['developer', 'reviewer'],
      required: true,
    },
    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment',
      default: null,
    },
    body: {
      type: String,
      required: [true, 'Comment body is required'],
      trim: true,
      minlength: 2,
      maxlength: 2500,
    },
    type: {
      type: String,
      enum: ['comment', 'finding'],
      default: 'comment',
    },
    severity: {
      type: String,
      enum: ['blocking', 'non-blocking', null],
      default: null,
    },
    affectedReference: {
      type: String,
      trim: true,
      maxlength: 240,
      default: '',
    },
    resolved: {
      type: Boolean,
      default: false,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    revision: {
      type: Number,
      default: 1,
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

commentSchema.index({ changeRequest: 1, createdAt: 1 });
commentSchema.index({ changeRequest: 1, type: 1, severity: 1, resolved: 1 });

const Comment = mongoose.model('Comment', commentSchema);
export default Comment;
