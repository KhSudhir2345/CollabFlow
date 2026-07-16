export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}

export interface Invite {
  email: string;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}
export interface Project {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'completed' | 'paused';
  createdAt: string;
  updatedAt: string;
  owner: string;
  members: string[];
  invites: Invite[];
}

export interface OverallStats {
  totalProjects: number;
  completedProjects: number;
  activeProjects: number;
  totalTasks: number;
  completedTasks: number;
}

export interface ProjectTaskStats {
  tasks: Task[];
  totalTasks: number;
  userTasks: number;
  userCompleted: number;
}
export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  projectId: string;
  assignedTo: string;
  files?: TaskFile[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskFile {
  id: string;
  filename: string;
  originalName: string;
  mimetype: string;
  size: number;
  url: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

export interface ProjectState {
  projects: Project[];
  currentProject: Project | null;
  tasks: Task[];
  loading: boolean;
  error: string | null;
  invites:Invite[];
  overallStats?: OverallStats | null; // new overall project/task stats
  projectTaskStats: Record<string, ProjectTaskStats>; // per-project task stats by projectId  
}

export interface SocketState {
  connected: boolean;
  error: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
}