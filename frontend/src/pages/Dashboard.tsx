import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/common/Layout';
import ProjectCard from '../components/projects/ProjectCard';
import ProjectForm from '../components/projects/ProjectForm';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { Plus, FolderOpen } from 'lucide-react';
import { Project } from '../types';
import { useSocket } from '../context/SocketContext';

const DashboardSidebar: React.FC<{ 
  projects: Project[]; 
  overallStats?: { totalProjects?: number; totalTasks?: number; completedTasks?: number; activeProjects?: number } | null;
  projectTaskStats?: Record<string, any>;
}> = ({ projects, overallStats, projectTaskStats }) => {
  const totalProjects = projects?.length ?? (overallStats?.totalProjects ?? 0);
  const completedProjects = projects?.filter(p => p.status === 'completed').length ?? 0;
  const activeProjects = projects?.filter(p => p.status === 'active').length ?? (overallStats?.activeProjects ?? 0);
  // prefer overallStats, else sum per-project stats; fall back to 0
  const totalTasks = overallStats?.totalTasks
    ?? Object.values(projectTaskStats || {}).reduce((acc: number, s: any) => acc + (s.totalTasks ?? (Array.isArray(s.tasks) ? s.tasks.length : 0)), 0);
  const completedTasks = overallStats?.completedTasks
    ?? Object.values(projectTaskStats || {}).reduce((acc: number, s: any) => acc + (Array.isArray(s.tasks) ? s.tasks.filter((t: any) => t.status === 'completed').length : 0), 0);
  const recentProjects = projects?.slice(0, 5) ?? [];

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-lg shadow">
        <h4 className="text-sm font-semibold text-gray-600">Workspace Summary</h4>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="text-center">
            <div className="text-xl font-bold">{totalProjects}</div>
            <div className="text-xs text-gray-500">Projects</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-bold">{totalTasks ?? '-'}</div>
            <div className="text-xs text-gray-500">Your Tasks</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-bold">{completedTasks ?? '-'}</div>
            <div className="text-xs text-gray-500">Completed</div>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Projects</span>
            <span className="text-xs text-gray-400">{completedProjects} done</span>
          </div>
          <div className="mt-2 h-2 w-full bg-gray-100 rounded">
            <div
              className="h-2 bg-blue-500 rounded"
              style={{ width: `${totalProjects ? (completedProjects / totalProjects) * 100 : 0}%` }}
            />
          </div>
        </div>
      </div>

      <div className="bg-white p-3 rounded-lg shadow">
        <h5 className="text-sm font-medium text-gray-700 mb-2">Recent Projects</h5>
        <ul className="space-y-2 text-sm text-gray-600">
          {recentProjects.length === 0 ? (
            <li className="text-gray-400">No recent projects</li>
          ) : (
            recentProjects.map((p: any) => (
              <li key={p._id} className="flex justify-between items-center">
                <span className="truncate">{p.name}</span>
                <span className="text-xs text-gray-400">{p.status}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
};

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { 
    projects, 
    loading, 
    error, 
    invites,
    projectTaskStats,
    overallStats,
    loadInvites,
    loadProjects, 
    createProject, 
    updateProject, 
    deleteProject,
    setCurrentProject,
    acceptInvite,
    declineInvite,
    clearError 
  } = useProjects();
  console.log("Projects loaded:",projects)
  console.log("Overall stats",overallStats);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    console.log("Loading Projects....")
    loadProjects();
    loadInvites();
  }, []);
  useEffect(() => {
    if (!socket || !user) return;

    // register this client to server (so server can emit to `user_<id>` room)
    // socket.emit('register', user._id || user.email);

    const onNewInvite = (data: any) => {
      // optionally show toast/notification using data
      loadInvites(); // refresh invites automatically
    };
    console.log("I recieved a invite")
    socket.on('newInvite', onNewInvite);
    return () => {
      socket.off('newInvite', onNewInvite);
    };
  }, [socket]);

  const handleAcceptInvite = async (projectId: string) => {
    await acceptInvite(projectId);
    await loadInvites();
    await loadProjects();
  };
  const handleDeclineInvite = async (projectId: string) => {
    await declineInvite(projectId);
    await loadInvites();
  };
  const handleCreateProject = async (projectData: Partial<Project>) => {
    await createProject(projectData);
    setShowForm(false);
  };
const handleMarkComplete = async (projectId: string) => {
  try {
    // ensure project exists and only owner can mark complete
    const proj = projects.find(p => String(p._id ?? p.id) === String(projectId));
    if (!proj) {
      window.alert('Project not found.');
      return;
    }
    const ownerId = proj.owner?._id ?? proj.owner ?? proj.ownerId ?? proj.createdBy;
    const userId = user?._id ?? user?.id;
    if (String(ownerId) !== String(userId)) {
      window.alert('Only the project owner can mark the project complete.');
      return;
    }

    if (proj.status === 'completed') {
      // already completed
      return;
    }

    await updateProject(projectId, { status: 'completed' });
    await loadProjects();
  } catch (err) {
    console.error('Failed to mark project complete', err);
  }
};
  const handleUpdateProject = async (projectData: Partial<Project>) => {
    if (editingProject) {
      await updateProject(editingProject._id, projectData);
      setEditingProject(null);
    }
  };

  const handleDeleteProject = async (id: string) => {
    console.log(id);
    if (window.confirm('Are you sure you want to delete this project?')) {
      await deleteProject(id);
    }
  };

  const handleProjectClick = (project: Project) => {
    console.log("Handling project click...",project)
    setCurrentProject(project);
    navigate(`/projects/${project._id}`);
  };

  const handleEditProject = (project: Project) => {
    setEditingProject(project);
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingProject(null);
  };

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Welcome back, {user?.name}!
            </h1>
            <p className="text-gray-600">Manage your projects and tasks efficiently</p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </button>
        </div>
        <div className="bg-white rounded-lg shadow p-6 mb-4">
          <h2 className="text-lg font-semibold mb-2">Your Project Invites</h2>
          {loading ? (
            <LoadingSpinner text="Loading invites..." />
          ) : error ? (
            <ErrorMessage message={error} onDismiss={clearError} />
          ) : invites.length === 0 ? (
            <p className="text-gray-500 text-sm">No invites received.</p>
          ) : (
            <ul className="space-y-2">
              {invites.map(invite => (
                <li key={invite._id} className="border rounded px-3 py-2 flex justify-between items-center">
                  <span>
                    <strong>{invite.projectName}</strong> invited by {invite.inviterName}
                  </span>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => handleAcceptInvite(invite.projectId)}
                      className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleDeclineInvite(invite.projectId)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                    >
                      Reject
                    </button>
                  </div>
                  {/* You can add Accept/Reject buttons here if needed */}
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* Error Message */}
        {error && <ErrorMessage message={error} onDismiss={clearError} />}

        {/* Projects Grid */}
        {console.log("Projects here",projects)}
        {loading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner text="Loading projects..." />
          </div>
        ) : projects.length === 0 ? (
          <div className="text-center py-12">
            <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No projects</h3>
            <p className="mt-1 text-sm text-gray-500">Get started by creating a new project.</p>
            <div className="mt-6">
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Project
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard
                key={project._id}
                project={project}
                onEdit={handleEditProject}
                onDelete={handleDeleteProject}
                onClick={handleProjectClick}
                onMarkComplete={handleMarkComplete}
              />
            ))}
          </div>
        )}

        {/* Project Form Modal */}
        {showForm && (
          <ProjectForm
            project={editingProject || undefined}
            onSubmit={editingProject ? handleUpdateProject : handleCreateProject}
            onCancel={handleCloseForm}
            isLoading={loading}
          />
        )}
      </div>
        <aside className="hidden lg:block">
          <DashboardSidebar 
            projects={projects} 
            overallStats={overallStats} 
            projectTaskStats={projectTaskStats} 
          />
        </aside>
    </Layout>
  );
};

export default Dashboard;