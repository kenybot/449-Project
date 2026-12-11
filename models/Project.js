const mongoose = require('mongoose');

// A project is one game design the user is working on.
// "nodes" holds the pieces of the system design (classes, components,
// state machines) and how they connect, as produced by the AI architect.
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
    // [{ id, type: 'Class'|'Component'|'StateMachine', label, connections: [id] }]
    nodes: {
      type: Array,
      default: [],
    },
    // The user who created this project. Only the owner (or an admin)
    // may update or delete it.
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
