// Startup seeding:
//  1. An admin account from ADMIN_EMAIL / ADMIN_PASSWORD (if set), so the
//     admin role can actually be used. New registrations are always "user".
//  2. One sample project, owned by that admin, if there are no projects.

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Project = require('../models/Project');

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.log('ADMIN_EMAIL / ADMIN_PASSWORD not set, skipping admin seed.');
    return null;
  }

  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await User.create({
      name: process.env.ADMIN_NAME || 'Admin',
      email,
      password: await bcrypt.hash(password, 10),
      role: 'admin',
    });
    console.log(`Seeded admin account: ${email}`);
  } else if (admin.role !== 'admin') {
    admin.role = 'admin';
    await admin.save();
    console.log(`Promoted existing account to admin: ${email}`);
  }
  return admin;
}

async function seedProjects(admin) {
  const count = await Project.countDocuments();
  if (count > 0) {
    console.log(`Found ${count} existing project(s), skipping seed.`);
    // Give any legacy unowned projects (e.g. an old seed) to the admin.
    if (admin) {
      const { modifiedCount } = await Project.updateMany({ owner: null }, { owner: admin._id });
      if (modifiedCount) console.log(`Assigned ${modifiedCount} unowned project(s) to admin.`);
    }
    return;
  }

  await Project.create({
    title: 'Project Apothecary',
    genre: 'Survival',
    description: 'A survival game about brewing potions and managing supplies.',
    owner: admin ? admin._id : null,
    nodes: [
      { id: 'game_manager', type: 'Class', label: 'GameManager', connections: ['inventory', 'brewing'] },
      { id: 'inventory', type: 'Class', label: 'InventoryManager', connections: ['container'] },
      { id: 'container', type: 'Component', label: 'ItemContainer', connections: [] },
      { id: 'brewing', type: 'StateMachine', label: 'BrewingStateMachine', connections: ['container'] },
    ],
  });
  console.log('Seeded sample project: Project Apothecary');
}

async function seed() {
  const admin = await seedAdmin();
  await seedProjects(admin);
}

module.exports = { seed };
