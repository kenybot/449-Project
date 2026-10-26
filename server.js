require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const Project = require('./models/Project');
const projectRoutes = require('./routes/projectRoutes');
const gameRoutes = require('./routes/gameRoutes');
const authRoutes = require('./routes/authRoutes');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/game_architect';

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/', (req, res) => {
  res.json({ message: 'Game Architect API is running' });
});

app.use('/api/projects', projectRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/auth', authRoutes);

// Insert a sample project if the collection is empty, so there's data to
// show in Postman right away.
async function seedProjects() {
  const count = await Project.countDocuments();
  if (count === 0) {
    await Project.create({
      title: 'Project Apothecary',
      genre: 'Survival RPG',
      description: 'A survival game about brewing potions and managing supplies.',
      nodes: [
        { id: 'node1', type: 'Class', label: 'InventoryManager' },
        { id: 'node2', type: 'Class', label: 'ItemContainer' },
      ],
    });
    console.log('Seeded sample project: Project Apothecary');
  } else {
    console.log(`Found ${count} existing project(s), skipping seed.`);
  }
}

// Connect to MongoDB, seed, then start the server.
async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    await seedProjects();

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

start();
