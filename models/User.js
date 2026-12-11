const mongoose = require('mongoose');

// Roles:
//   user  - can create projects and edit/delete only their own
//   admin - can edit/delete any project, manage users and roles,
//           view system stats, and export to GitHub
const ROLES = ['user', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // bcrypt hash, never the plain password. Excluded from queries by default.
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      default: 'user',
    },
  },
  { timestamps: true }
);

// Never send the password hash back in JSON responses.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
