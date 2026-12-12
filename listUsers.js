require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Project = require('./models/Project');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const users = await User.find({}, 'name email role createdAt');
  console.log(`\n=== USERS (${users.length}) ===`);
  users.forEach((u) => {
    console.log(`- ${u.name} | ${u.email} | role: ${u.role} | ${u.createdAt.toISOString()}`);
  });

  const projects = await Project.find({}, 'title genre owner nodes');
  console.log(`\n=== PROJECTS (${projects.length}) ===`);
  projects.forEach((p) => {
    console.log(`- "${p.title}" | ${p.genre} | owner: ${p.owner || 'none'} | nodes: ${p.nodes.length}`);
  });

  await mongoose.disconnect();
})();
