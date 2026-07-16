import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProjects } from '../context/ProjectContext';
import { useSocket } from '../context/SocketContext';
import { storage } from '../utils/storage';
import Layout from '../components/common/Layout';
import TaskCard from '../components/tasks/TaskCard';
import TaskForm from '../components/tasks/TaskForm';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { Plus, ArrowLeft, ListTodo, MessageSquare, Send, X } from 'lucide-react';
import { Task } from '../types';
import { useAuth } from '../context/AuthContext';

// Comment type definition
interface Comment {
  _id: string;
  taskId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}
interface Activity {
  _id?: string;
  projectId: string;
  type: string;
  actor?: { _id?: string; name?: string; email?: string } | string;
  taskId?: string;
  commentId?: string;
  details?: any;
  createdAt?: string;
}
const SmallDonut: React.FC<{ value: number; total: number; color?: string; label?: string }> = ({ value, total, color = '#6366f1', label }) => {
  const pct = total ? Math.round((value / total) * 100) : 0;
  const r = 20;
  const stroke = 6;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <div className="flex items-center space-x-3">
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} stroke="#eef2ff" strokeWidth={stroke} fill="none" />
        <circle
          cx="28"
          cy="28"
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${dash} ${c - dash}`}
          transform="rotate(-90 28 28)"
        />
        <text x="50%" y="50%" textAnchor="middle" dy="6" fontSize="10" fill="#374151">
          {pct}%
        </text>
      </svg>
      <div className="text-xs">
        <div className="font-medium">{label}</div>
        <div className="text-gray-500">{value}/{total}</div>
      </div>
    </div>
  );
};

const StatusBar: React.FC<{ counts: Record<string, number> }> = ({ counts }) => {
  const total = Object.values(counts).reduce((s, v) => s + v, 0) || 1;
  const entries = Object.entries(counts);
  const colors: Record<string, string> = { todo: '#3b82f6', 'in-progress': '#f59e0b', completed: '#10b981' };
  return (
    <div className="mt-3">
      <div className="flex items-center space-x-2 text-xs text-gray-500 mb-2">
        {entries.map(([k, v]) => <div key={k} className="flex items-center space-x-1"><span style={{background: colors[k] || '#9ca3af'}} className="w-2 h-2 inline-block rounded-sm"/><span>{k}</span></div>)}
      </div>
      <div className="w-full h-3 bg-gray-100 rounded overflow-hidden flex">
        {entries.map(([k, v]) => (
          <div key={k} style={{ width: `${(v / total) * 100}%`, background: colors[k] || '#9ca3af' }} />
        ))}
      </div>
    </div>
  );
};
const ProjectTasks: React.FC = () => {
  const { user } = useAuth();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { joinProject, leaveProject,socket } = useSocket();
  const {
    currentProject,
    tasks,
    loading,
    error,
    overallStats,
    projectTaskStats,
    loadTasks,
    createTask,
    updateTask,
    deleteTask,
    uploadTaskFiles,
    inviteMember,
    loadProject,
    clearError,
    setProjectTaskStats,
  } = useProjects();
  // console.log("Current project inside projectTasks..",currentProject);
  const members = currentProject?.members || [];
  console.log("Members:",members)
  console.log("Project Task stats",projectTaskStats)
  const owner = currentProject?.owner;
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const loadActivities = async (pid?: string) => {
    if (!pid) return;
    setLoadingActivities(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/project/${pid}/activities`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setActivities(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load activities', err);
    } finally {
      setLoadingActivities(false);
    }
  };

  // listen for realtime activity events
  useEffect(() => {
    if (!socket || !projectId) return;
    const handler = (payload: any) => {
      if (!payload) return;
      // if payload.projectId present and matches current project, prepend; otherwise ignore
      if (String(payload.projectId) !== String(projectId)) return;
      // normalize actor if provided as object or id
      const activity: Activity = {
        projectId: payload.projectId,
        type: payload.type,
        actor: payload.actor || payload.actorName || payload.actorId,
        taskId: payload.taskId,
        commentId: payload.commentId,
        details: payload.details || payload.comment,
        createdAt: new Date().toISOString()
      };
      setActivities(prev => [activity, ...prev]);
    };
    socket.on('projectActivity', handler);
    return () => {
      socket.off('projectActivity', handler);
    };
  }, [socket, projectId]);
  // Comment section state
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const token = storage.getToken();

  const getDaysRemaining = (deadline?: string | Date | null): number | null => {
    if (!deadline) return null;
    const d = new Date(deadline);
    const now = new Date();
    // normalize to midnight to count full days
    const utc1 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const utc2 = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const msPerDay = 1000 * 60 * 60 * 24;
    return Math.ceil((utc2 - utc1) / msPerDay);
  };
  useEffect(() => {
    if (projectId) {
      // console.log("This is running indefinitely...")
    
      loadProject(projectId);   // fetch & set currentProject in context
      loadTasks(projectId);     // then load tasks
      joinProject(projectId);
    
      console.log("Tasks loaded:",tasks);
      // Cleanup: leave project room when component unmounts
      return () => {
        leaveProject(projectId);
      };
    }
  }, [projectId]);



const handleCreateTask = async (taskData: Partial<Task>, files?: FileList) => {
  if (!projectId) return;

  try {
    
    const task = await createTask({ ...taskData, projectId });
    console.log("Task after uploading files...",task);
    // If files are provided, upload them after creating the tas
    if (files && files.length > 0) {
      await uploadTaskFiles(task._id, files); // Upload files using the task ID
    }

    setShowForm(false); // Close the form after succes
  } catch (error) {
    console.error('Error creating task:', error);
    // Optionally show an error message to the user
  }
};
  const handleInviteUser = async () => {
    if (!inviteEmail || !projectId) return;
    try {
      // Adjust the endpoint as per your backend API
      await inviteMember(projectId,inviteEmail);
      setInviteStatus('Invite sent successfully!');
      setInviteEmail('');
    } catch (err) {
      setInviteStatus('Failed to send invite.');
    }
    setTimeout(() => setInviteStatus(null), 3000); // Hide after 3s
  };

  const handleUpdateTask = async (taskData: Partial<Task>) => {
    if (editingTask) {
      console.log("Sending request to update",editingTask._id);
      await updateTask(editingTask._id, taskData);
      try {
        console.log("Updating TaskStats via handleUpdate..");
        const updatedTasks = tasks.map(t => t._id === editingTask._id ? { ...t, ...taskData } as Task : t);
        const totalTasksLocal = updatedTasks.length;
        const userTasksLocal = updatedTasks.filter(t => String(t.assignedTo._id) === String(user?._id)).length;
        const userCompletedLocal = updatedTasks.filter(t => t.status === 'completed' && String(t.assignedTo._id) === String(user?._id)).length;
        const stats = {
          tasks: updatedTasks,
          totalTasks: totalTasksLocal,
          userTasks: userTasksLocal,
          userCompleted: userCompletedLocal,
        };
        console.log("Stats going to be updated...",stats);
        if (projectId) {
          setProjectTaskStats(projectId, stats);
        }
      } catch (err) {
        console.error('Failed to update local project stats', err);
      }
      setEditingTask(null);
    }
  };

  const handleDeleteTask = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this task?')) {
      await deleteTask(id);
    try {
     const updatedTasks = tasks.filter(t => t._id !== id);
      const totalTasksLocal = updatedTasks.length;
      const userTasksLocal = updatedTasks.filter(t => String(t.assignedTo._id) === String(user?._id)).length;
      const userCompletedLocal = updatedTasks.filter(t => t.status === 'completed' && String(t.assignedTo._id) === String(user?._id)).length;
      const stats = {
        tasks: updatedTasks,
        totalTasks: totalTasksLocal,
        userTasks: userTasksLocal,
        userCompleted: userCompletedLocal,
      };
      console.log("Stats after deletion..", stats);
      if (projectId) {
        setProjectTaskStats(projectId, stats);
      }
    } catch (err) {
      console.error('Failed to update local project stats after deletion', err);
    }
    }
  };

  const handleToggleComplete = async (id: string) => {
    console.log("Here Id is:",id);
    const task = tasks.find(t => t._id === id);
    if (task) {
      const newStatus = task.status === 'completed' ? 'todo' : 'completed';
      await updateTask(id, { status: newStatus });
    try {
      const updatedTasks = tasks.map(t => t._id === id ? { ...t, status: newStatus } as Task : t);
      const totalTasksLocal = updatedTasks.length;
      const userTasksLocal = updatedTasks.filter(t => String(t.assignedTo) === String(user?._id)).length;
      const userCompletedLocal = updatedTasks.filter(t => t.status === 'completed' && String(t.assignedTo) === String(user?._id)).length;
      const stats = {
        tasks: updatedTasks,
        totalTasks: totalTasksLocal,
        userTasks: userTasksLocal,
        userCompleted: userCompletedLocal,
      };
      console.log("Stats after toggle..", stats);
      if (projectId) {
        setProjectTaskStats(projectId, stats);
      }
    } catch (err) {
      console.error('Failed to update local project stats after toggle', err);
    }
    }
  };

  const handleEditTask = (task: Task) => {
    setEditingTask(task);
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingTask(null);
  };

  // Comment handler functions
  const handleGetComments = async (taskId: string) => {
    setLoadingComments(true);
    try {
      // Replace with your actual API endpoint
      const response = await fetch(`http://localhost:5000/api/tasks/${taskId}/comments`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      console.log("Comment Data",data);
      setComments(prev => ({ ...prev, [taskId]: data }));
    } catch (error) {
      console.error('Error fetching comments:', error);
    } finally {
      setLoadingComments(false);
    }
  };
  useEffect(() => {
    if (!socket || !projectId) return;

    const onTaskComment = (payload: any) => {
      try {
        if (!payload || !payload.taskId) return;

        // Only update comments for tasks we know about (optional)
        const known = tasks.find(t => String(t._id) === String(payload.taskId));
        if (!known) return;

        setComments(prev => {
          const current = prev[payload.taskId] || [];

          switch (payload.action) {
            case 'added': {
              // append new comment
              const added = payload.comment;
              // avoid duplicates if present
              if (current.some(c => c._id === added._id)) return prev;
              return { ...prev, [payload.taskId]: [...current, added] };
            }
            case 'updated': {
              const updated = payload.comment;
              return {
                ...prev,
                [payload.taskId]: current.map(c => (c._id === updated._id ? updated : c))
              };
            }
            case 'deleted': {
              const deletedId = payload.commentId;
              return {
                ...prev,
                [payload.taskId]: current.filter(c => c._id !== deletedId)
              };
            }
            default:
              return prev;
          }
        });
      } catch (err) {
        console.error('Error handling taskComment socket event', err);
      }
    };
    console.log("Comment was recieved by socket....");
    socket.on('taskComment', onTaskComment);
    return () => {
      socket.off('taskComment', onTaskComment);
    };
  }, [socket, projectId, tasks]);

  const handlePostComment = async (taskId: string) => {
    if (!newComment.trim()) return;
    
    try {
      // Replace with your actual API endpoint
      const response = await fetch(`http://localhost:5000/api/tasks/${taskId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ text: newComment })
      });
      const newCommentData = await response.json();
      
      setComments(prev => ({
        ...prev,
        [taskId]: [...(prev[taskId] || []), newCommentData]
      }));
      setNewComment('');
    } catch (error) {
      console.error('Error posting comment:', error);
    }
  };

  const handleUpdateComment = async (taskId: string, commentId: string, text: string) => {
    try {
      // Replace with your actual API endpoint
      const response = await fetch(`/api/tasks/${taskId}/comments/${commentId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ text })
      });
      const updatedComment = await response.json();
      
      setComments(prev => ({
        ...prev,
        [taskId]: prev[taskId].map(c => c._id === commentId ? updatedComment : c)
      }));
    } catch (error) {
      console.error('Error updating comment:', error);
    }
  };

  const handleDeleteComment = async (taskId: string, commentId: string) => {
    try {
      // Replace with your actual API endpoint
      await fetch(`/api/tasks/${taskId}/comments/${commentId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      setComments(prev => ({
        ...prev,
        [taskId]: prev[taskId].filter(c => c._id !== commentId)
      }));
    } catch (error) {
      console.error('Error deleting comment:', error);
    }
  };

  const handleOpenComments = (task: Task) => {
    setSelectedTask(task);
    handleGetComments(task._id);
  };

  const handleCloseComments = () => {
    setSelectedTask(null);
    setNewComment('');
  };

  if (!projectId) {
    return (
      <Layout>
        <div className="text-center py-12">
          <p className="text-red-600">Invalid project ID</p>
        </div>
      </Layout>
    );
  }
  console.log("Current project",currentProject)
  const todoTasks = tasks.filter(task => task.status === 'todo');
  const inProgressTasks = tasks.filter(task => task.status === 'in-progress');
  const completedTasks = tasks.filter(task => task.status === 'completed');
  const highPriorityPending = tasks.filter(t => (t.priority === 'high') && t.status !== 'completed').length;
  return (
    <Layout>
      <div className="space-y-6">
        {/* Enhanced Header with gradient */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl shadow-lg p-6 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/dashboard')}
                className="inline-flex items-center text-sm text-white hover:text-blue-100 transition-colors"
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Back to Dashboard
              </button>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center px-4 py-2 border-2 border-white text-sm font-medium rounded-lg shadow-sm text-white hover:bg-white hover:text-blue-600 transition-all duration-200"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Task
              </button>
              {/* Invite Button and Input */}
              {currentProject?.owner._id === user._id && (
                <>
                  <input
                    type="email"
                    placeholder="Invite by email"
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    className="px-3 py-2 border-2 border-white rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-white focus:border-transparent"
                  />
                  <button
                    onClick={handleInviteUser}
                    className="inline-flex items-center px-4 py-2 border-2 border-white text-sm font-medium rounded-lg shadow-sm text-white hover:bg-white hover:text-green-600 transition-all duration-200"
                  >
                    Invite
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="mt-4">
            <h1 className="text-3xl font-bold">
              {currentProject?.name || 'Project Tasks'}
            </h1>
            <p className="text-blue-100 mt-1">{currentProject?.description}</p>
           {highPriorityPending > 0 && (
             <div className="mt-3">
               <span className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-red-600 text-white">
                 {highPriorityPending} high-priority pending
               </span>
             </div>
          )}
            {currentProject?.deadline && (
              (() => {
                const days = getDaysRemaining(currentProject.deadline);
                const overdue = days !== null && days < 0;
                const daysText =
                  days === null ? '—' :
                  days === 0 ? 'Today' :
                  overdue ? `${Math.abs(days)} day${Math.abs(days) > 1 ? 's' : ''} overdue` :
                  `${days} day${days > 1 ? 's' : ''} left`;
                return (
                  <div className="mt-3 flex items-center space-x-4 text-sm">
                    <div className="text-white/90">
                      <span className="text-xs text-white/70">Deadline:</span>{' '}
                      <span className="font-medium">{new Date(currentProject.deadline).toLocaleDateString()}</span>
                    </div>
                    <div
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        overdue ? 'bg-red-600 text-white' : 'bg-white/20 text-white'
                      }`}
                      title={overdue ? 'Project deadline passed' : 'Days remaining'}
                   >
                      {daysText}
                    </div>
                  </div>
               );
              })()
            )}
          </div>
        </div>
      {/* Project Analytics (uses projectTaskStats and overallStats from context) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow p-4">
            <h4 className="text-sm font-semibold mb-2">Project Analytics</h4>
            {projectId ? (
              (() => {
                const pStats = projectTaskStats?.[projectId];
                console.log("This Project Stats..",pStats);
                const totalTasksLocal = pStats?.totalTasks ?? tasks.length;
                const userTasksLocal = pStats?.userTasks ?? tasks.filter(t => String(t.assignedTo) === String(user?._id)).length;
                const userCompletedLocal = pStats?.userCompleted ?? tasks.filter(t => t.status === 'completed' && String(t.assignedTo) === String(user?._id)).length;
                const statusCounts: Record<string, number> = { todo: 0, 'in-progress': 0, completed: 0 };
                (pStats?.tasks ?? tasks).forEach((t: Task) => {
                  statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
                });
                return (
                  <div className="flex items-start justify-between">
                    <div className="flex-1 pr-4">
                      <div className="grid grid-cols-2 gap-3">
                        <SmallDonut value={userCompletedLocal} total={userTasksLocal || 0} color="#10b981" label="Your completed" />
                        <SmallDonut value={totalTasksLocal - userTasksLocal} total={totalTasksLocal || 0} color="#6366f1" label="Other tasks" />
                      </div>
                      <StatusBar counts={statusCounts} />
                    </div>
                    <div className="w-40 text-right">
                      <div className="text-xs text-gray-500">Project</div>
                      <div className="text-2xl font-bold">{totalTasksLocal}</div>
                      <div className="text-xs text-gray-400 mt-1">{Object.values(statusCounts).reduce((s,n)=>s+n,0)} tasks</div>
                      <div className="mt-3 text-xs text-gray-500">Owner: {currentProject?.owner?.name || currentProject?.owner}</div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <p className="text-sm text-gray-500">No project selected.</p>
            )}
          </div>
        </div>

      </div>
        {/* Activity Log */}
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold">Activity</h4>
            <button
              onClick={() => loadActivities(projectId!)}
              className="text-xs text-blue-600 hover:underline"
            >
              Click here to refresh
            </button>
          </div>
          {loadingActivities ? (
            <div className="py-6 flex justify-center"><LoadingSpinner text="Loading activities..." /></div>
          ) : activities.length === 0 ? (
            <p className="text-sm text-gray-500">No recent activity.</p>
          ) : (
            <ul className="space-y-2 max-h-48 overflow-y-auto">
              {activities.map((a, idx) => (
                <li key={a._id || idx} className="text-sm text-gray-700">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="font-medium">{(a.actor && typeof a.actor === 'object' ? a.actor.name : a.actor) || 'Someone'}</span>
                      <span className="ml-2 text-gray-500">• {a.type.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="text-xs text-gray-400">{a.createdAt ? new Date(a.createdAt).toLocaleString() : ''}</div>
                  </div>
                  {a.details && <div className="text-xs text-gray-500 mt-1">{typeof a.details === 'string' ? a.details : JSON.stringify(a.details)}</div>}
                </li>
              ))}
            </ul>
          )}
       </div>
        {/* Invite Status Message */}
        {inviteStatus && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center text-sm text-green-700 animate-fade-in">
            {inviteStatus}
          </div>
        )}

        {/* Error Message */}
        {error && <ErrorMessage message={error} onDismiss={clearError} />}

        {/* Tasks Content */}
        {loading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner text="Loading tasks..." />
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl shadow-sm">
            <ListTodo className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No tasks</h3>
            <p className="mt-1 text-sm text-gray-500">Get started by creating a new task for this project.</p>
            <div className="mt-6">
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Task
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* To Do Column - Enhanced */}
            <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl shadow-md p-6 border-t-4 border-blue-500">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  To Do
                </h3>
                <span className="bg-blue-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                  {todoTasks.length}
                </span>
              </div>
              <div className="space-y-3">
                {/* {console.log(tasks[0]._id)} */}
                {todoTasks.map((task) => (
                  <div key={task.id} className="relative group">
                    <TaskCard
                      task={task}
                      onEdit={handleEditTask}
                      onDelete={handleDeleteTask}
                      onToggleComplete={handleToggleComplete}
                    />
                    <button
                      onClick={() => handleOpenComments(task)}
                      className="absolute bottom-2 right-2 p-2 bg-white rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-blue-50"
                      title="View comments"
                    >
                      <MessageSquare className="h-4 w-4 text-blue-600" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* In Progress Column - Enhanced */}
            <div className="bg-gradient-to-br from-yellow-50 to-orange-50 rounded-xl shadow-md p-6 border-t-4 border-yellow-500">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  In Progress
                </h3>
                <span className="bg-yellow-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                  {inProgressTasks.length}
                </span>
              </div>
              <div className="space-y-3">
                {inProgressTasks.map((task) => (
                  <div key={task._id} className="relative group">
                    <TaskCard
                      task={task}
                      onEdit={handleEditTask}
                      onDelete={handleDeleteTask}
                      onToggleComplete={handleToggleComplete}
                    />
                    <button
                      onClick={() => handleOpenComments(task)}
                      className="absolute bottom-2 right-2 p-2 bg-white rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-yellow-50"
                      title="View comments"
                    >
                      <MessageSquare className="h-4 w-4 text-yellow-600" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Completed Column - Enhanced */}
            <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl shadow-md p-6 border-t-4 border-green-500">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Completed
                </h3>
                <span className="bg-green-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                  {completedTasks.length}
                </span>
              </div>
              <div className="space-y-3">
                {completedTasks.map((task) => (
                  <div key={task.id} className="relative group">
                    <TaskCard
                      task={task}
                      onEdit={handleEditTask}
                      onDelete={handleDeleteTask}
                      onToggleComplete={handleToggleComplete}
                    />
                    <button
                      onClick={() => handleOpenComments(task)}
                      className="absolute bottom-2 right-2 p-2 bg-white rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-green-50"
                      title="View comments"
                    >
                      <MessageSquare className="h-4 w-4 text-green-600" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Task Form Modal */}
        {showForm && (
          <TaskForm
            task={editingTask || undefined}
            projectId={projectId}
            onSubmit={editingTask ? handleUpdateTask : handleCreateTask}
            onCancel={handleCloseForm}
            isLoading={loading}
            members={[owner,...members]}
          />
        )}

        {/* Comments Modal */}
        {selectedTask && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">Comments</h3>
                  <p className="text-sm text-gray-600 mt-1">{selectedTask.title}</p>
                </div>
                <button
                  onClick={handleCloseComments}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>

              {/* Comments List */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {loadingComments ? (
                  <div className="flex justify-center py-8">
                    <LoadingSpinner text="Loading comments..." />
                  </div>
                ) : comments[selectedTask._id]?.length > 0 ? (
                  comments[selectedTask._id].map((comment) => (
                    <div key={comment._id} className="bg-gray-50 rounded-lg p-4 hover:bg-gray-100 transition-colors">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-2">
                            <span className="font-semibold text-gray-900">{comment.commenter.name}</span>
                            <span className="text-xs text-gray-500">
                              {new Date(comment.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-gray-700">{comment.text}</p>
                        </div>
                        {comment.userId === user._id && (
                          <button
                            onClick={() => handleDeleteComment(selectedTask._id, comment._id)}
                            className="text-red-500 hover:text-red-700 text-sm ml-2"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <MessageSquare className="h-12 w-12 mx-auto text-gray-300 mb-2" />
                    <p>No comments yet. Be the first to comment!</p>
                  </div>
                )}
              </div>

              {/* Comment Input */}
              <div className="p-6 border-t border-gray-200 bg-gray-50">
                <div className="flex items-end space-x-3">
                  <div className="flex-1">
                    <textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Write a comment..."
                      rows={3}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                    />
                  </div>
                  <button
                    onClick={() => handlePostComment(selectedTask._id)}
                    disabled={!newComment.trim()}
                    className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center space-x-2"
                  >
                    <Send className="h-4 w-4" />
                    <span>Send</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default ProjectTasks;