const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    genre: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 50,
    },
    description: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    nodes: {
      type: Array,
      default: [],
    },
    // new projects are private; the owner can make one public
    visibility: {
      type: String,
      enum: ['private', 'public'],
      default: 'private',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
  },
  { timestamps: true } // adds createdAt + updatedAt
);

module.exports = mongoose.model('Project', projectSchema);
