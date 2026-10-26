const mongoose = require('mongoose');

// A project is one game design the user is working on.
// "nodes" holds the pieces of the system design (classes, components, etc.).
const projectSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
  },
  genre: {
    type: String,
    default: 'General',
  },
  description: {
    type: String,
    default: '',
  },
  nodes: {
    type: Array,
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Project', projectSchema);
