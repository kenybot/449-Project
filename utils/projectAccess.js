function userId(user) {
  return String(user._id || user.id);
}

function ownerId(project) {
  if (!project.owner) return null;
  return String(project.owner._id || project.owner);
}

function isPublic(project) {
  return project.visibility === 'public';
}

// admins see everything, owners see their own, everyone else only public projects
function canView(user, project) {
  if (isPublic(project)) return true;
  if (!user) return false;
  if (user.role === 'admin') return true;
  return ownerId(project) === userId(user);
}

function canModify(user, project) {
  if (user.role === 'admin') return true;
  if (!project.owner) return false; // unowned/legacy projects: admin only
  return ownerId(project) === userId(user);
}

// mongo filter for the projects a user is allowed to list
function visibleFilter(user) {
  if (!user) return { visibility: 'public' };
  if (user.role === 'admin') return {};
  return { $or: [{ visibility: 'public' }, { owner: user._id }] };
}

// Socket.IO audiences. Private projects only go to the owner and the admins room.
function privateRooms(project) {
  const owner = ownerId(project);
  return owner ? ['admins', `user_${owner}`] : ['admins'];
}

function emitProject(io, event, project, { wasPublic } = {}) {
  if (!io) return;
  const now = isPublic(project);

  if (now) {
    if (event === 'project_updated' && wasPublic === false) {
      // just became public: everyone else gets it as a new project
      io.except(privateRooms(project)).emit('project_created', project);
      io.to(privateRooms(project)).emit('project_updated', project);
    } else {
      io.emit(event, project);
    }
    return;
  }

  if (event === 'project_updated' && wasPublic) {
    // just became private: pull it out of everyone else's list
    io.except(privateRooms(project)).emit('project_deleted', { id: String(project._id) });
  }
  io.to(privateRooms(project)).emit(event, project);
}

function emitDeleted(io, project) {
  if (!io) return;
  const payload = { id: String(project._id) };
  if (isPublic(project)) io.emit('project_deleted', payload);
  else io.to(privateRooms(project)).emit('project_deleted', payload);
}

module.exports = { canView, canModify, visibleFilter, emitProject, emitDeleted, isPublic };
