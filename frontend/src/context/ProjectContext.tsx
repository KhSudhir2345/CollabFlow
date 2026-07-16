import React, { createContext, useContext, useReducer, ReactNode } from 'react';
import { ProjectState, Project, Task,Invite } from '../types';
import { apiService } from '../services/api';

type ProjectAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string }
  | { type: 'CLEAR_ERROR' }
  | { type: 'SET_PROJECTS'; payload: Project[] }
  | { type: 'ADD_PROJECT'; payload: Project }
  | { type: 'UPDATE_PROJECT'; payload: Project }
  | { type: 'DELETE_PROJECT'; payload: string }
  | { type: 'SET_CURRENT_PROJECT'; payload: Project | null }
  | { type: 'SET_TASKS'; payload: Task[] }
  | { type: 'ADD_TASK'; payload: Task }
  | { type: 'UPDATE_TASK'; payload: Task }
  | { type: 'DELETE_TASK'; payload: string }
  | { type: 'SET_INVITES'; payload: Invite[] }
  | { type: 'ADD_INVITE'; payload: { projectId: string; invite: Invite } }
  | { type: 'UPDATE_INVITE'; payload: { projectId: string; invite: Invite } }
  | { type: 'SET_OVERALL_STATS'; payload: import('../types').OverallStats } // new
  | { type: 'SET_PROJECT_TASK_STATS'; payload: { projectId: string; stats: import('../types').ProjectTaskStats } }
  | { type: 'ADD_MEMBER'; payload: { projectId: string; member: string } };

const initialState: ProjectState = {
  projects: [],
  currentProject: null,
  tasks: [],
  loading: false,
  error: null,
  invites:[],
  projectTaskStats: {}
};

const projectReducer = (state: ProjectState, action: ProjectAction): ProjectState => {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false };
    
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    
    case 'SET_PROJECTS':
      return { ...state, projects: action.payload };
    case 'SET_INVITES':
      return { ...state, invites: action.payload };
    case 'ADD_PROJECT':
      return { ...state, projects: [...state.projects, action.payload] };
    
    case 'UPDATE_PROJECT':
      return {
        ...state,
        projects: state.projects.map(p => p._id === action.payload._id ? action.payload : p),
        currentProject: state.currentProject?.id === action.payload._id ? action.payload : state.currentProject,
      };
    
    case 'DELETE_PROJECT':
      return {
        ...state,
        projects: state.projects.filter(p => p._id !== action.payload),
        currentProject: state.currentProject?._id === action.payload ? null : state.currentProject,
      };
    
    case 'SET_CURRENT_PROJECT':
      return { ...state, currentProject: action.payload };
    
    case 'SET_TASKS':
      return { ...state, tasks: action.payload };
    
    case 'ADD_TASK':
      return { ...state, tasks: [...state.tasks, action.payload] };
    
    case 'UPDATE_TASK':
      return {
        ...state,
        tasks: state.tasks.map(t => t._id === action.payload._id ? action.payload : t),
      };
    
    case 'DELETE_TASK':
      return {
        ...state,
        tasks: state.tasks.filter(t => t._id !== action.payload),
      };
      case 'ADD_INVITE':
        return {
          ...state,
          projects: state.projects.map(p =>
            p.id === action.payload.projectId
              ? { ...p, invites: [...p.invites, action.payload.invite] }
              : p
          ),
          currentProject: state.currentProject?.id === action.payload.projectId
            ? { ...state.currentProject, invites: [...state.currentProject.invites, action.payload.invite] }
            : state.currentProject,
        };
        case 'UPDATE_INVITE':
          return {
            ...state,
            projects: state.projects.map(p =>
              p.id === action.payload.projectId
                ? {
                    ...p,
                    invites: p.invites.map(i =>
                      i.email === action.payload.invite.email ? action.payload.invite : i
                    )
                  }
                : p
            ),
            currentProject: state.currentProject?.id === action.payload.projectId
              ? {
                  ...state.currentProject,
                  invites: state.currentProject.invites.map(i =>
                    i.email === action.payload.invite.email ? action.payload.invite : i
                  )
                }
              : state.currentProject,
          };
      case 'SET_OVERALL_STATS':
      return {
        ...state,
        overallStats: action.payload,
      };
    case 'SET_PROJECT_TASK_STATS': {
      return {
        ...state,
        projectTaskStats: {
          ...state.projectTaskStats,
          [action.payload.projectId]: action.payload.stats,
        }
      };
    }
    case 'ADD_MEMBER': {
      const { projectId, member } = action.payload;
      return {
        ...state,
        projects: state.projects.map(p =>
          p._id === projectId
            ? { ...p, members: Array.isArray(p.members) ? [...p.members, member] : [member] }
            : p
        ),
        currentProject:
          state.currentProject?._id === projectId
            ? { ...state.currentProject, members: Array.isArray(state.currentProject.members) ? [...state.currentProject.members, member] : [member] }
            : state.currentProject,
      };
    }
    
    default:
      return state;
  }
};

interface ProjectContextType extends ProjectState {
  loadProjects: () => Promise<void>;
  createProject: (project: Partial<Project>) => Promise<void>;
  updateProject: (id: string, project: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  setCurrentProject: (project: Project | null) => void;
  loadTasks: (projectId?: string) => Promise<void>;
  createTask: (task: Partial<Task>) => Promise<Task>;
  updateTask: (id: string, task: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  uploadTaskFiles: (taskId: string, files: FileList) => Promise<void>;
  inviteMember : (id:string,email:string) => Promise<void>;
  acceptInvite : (projectId:string) => Promise<void>;
  declineInvite : (projectId:string) => Promise<void>;
  loadInvites:() => Promise<void>;
  loadProject: (projectId: string) => Promise<void>;
  clearError: () => void;
  handleSocketTaskUpdate:(task:Task) => void;
  handleSocketTaskCreate:(task:Task) => void;
  handleSocketTaskDelete:(task:string) => void;
  handleSocketProjectUpdate:(project:Project) => void;
  handleAddMember:(userId:string,projectId:string) => void;
  setProjectTaskStats: (projectId: string, stats: import('../types').ProjectTaskStats) => void;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

export const ProjectProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(projectReducer, initialState);

  const handleSocketTaskUpdate = (task: Task) => {
    dispatch({ type: 'UPDATE_TASK', payload: task });
  };
  const handleSocketTaskCreate = (task: Task) => {
    dispatch({ type: 'ADD_TASK', payload: task });
  };
  const handleSocketProjectUpdate = (project:Project)=>{
    dispatch({ type: 'UPDATE_PROJECT', payload: project });
  }
  const handleSocketTaskDelete = (taskId: string) => {
    dispatch({ type: 'DELETE_TASK', payload: taskId });
  };
  const handleAddMember = (userId:string,projectId:string) => {
      dispatch({type:'ADD_MEMBER',payload:{projectId,member:userId}})
  }
  const setProjectTaskStats = (projectId: string, stats: import('../types').ProjectTaskStats): void => {
    console.log("The task stats i got to update: ",stats);
    dispatch({ type: 'SET_PROJECT_TASK_STATS', payload: { projectId, stats } });
  };

  const loadProjects = async (): Promise<void> => {
    dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const response = await apiService.getProjects();
      const projects = response.projects || response;
      dispatch({ type: 'SET_PROJECTS', payload: projects });
      console.log("Response while loading projects..",response);
      // if API returned aggregated stats, store them
      if ((response as any).totalProjects !== undefined) {
        dispatch({
          type: 'SET_OVERALL_STATS',
          payload: {
            totalProjects: (response as any).totalProjects,
            completedProjects: (response as any).completedProjects,
            activeProjects: (response as any).activeProjects,
            totalTasks: (response as any).totalTasks,
            completedTasks: (response as any).completedTasks,
          }
        });
      }
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to load projects' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const createProject = async (project: Partial<Project>): Promise<void> => {
    try {
      console.log("While creating:",project);
      const response = await apiService.createProject(project);
      console.log(response);
      dispatch({ type: 'ADD_PROJECT', payload: response });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to create project' });
      throw error;
    }
  };
  const loadProject = async (projectId: string): Promise<void> => {
    dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const project = await apiService.getProject(projectId);
      dispatch({ type: 'SET_CURRENT_PROJECT', payload: project });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to load project' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };
  const updateProject = async (id: string, project: Partial<Project>): Promise<void> => {
    try {
      const response = await apiService.updateProject(id, project);
      dispatch({ type: 'UPDATE_PROJECT', payload: response });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to update project' });
      throw error;
    }
  };

  const deleteProject = async (id: string): Promise<void> => {
    try {

      await apiService.deleteProject(id);
      dispatch({ type: 'DELETE_PROJECT', payload: id });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to delete project' });
      throw error;
    }
  };

  const setCurrentProject = (project: Project | null): void => {
    console.log("Setting Current Project...",project)
    dispatch({ type: 'SET_CURRENT_PROJECT', payload: project });
  };
// inside ProjectProvider (similar to updateProject)
  const inviteMember = async (projectId: string, email: string): Promise<void> => {
    try {
      const response = await apiService.inviteMember(projectId, email);
      // response should contain the new invite object
      dispatch({
        type: 'ADD_INVITE',
        payload: { projectId, invite: response.invite },
      });
    } catch (error) {
      dispatch({
        type: 'SET_ERROR',
        payload: error instanceof Error ? error.message : 'Failed to invite member',
      });
      throw error;
    }
  };

  const acceptInvite = async (projectId: string): Promise<void> => {
    try {
      const response = await apiService.acceptInvite(projectId);
      // response.project contains updated members and invites
      dispatch({
        type: 'UPDATE_PROJECT',
        payload: response.project,
      });
    } catch (error) {
      dispatch({
        type: 'SET_ERROR',
        payload: error instanceof Error ? error.message : 'Failed to accept invite',
      });
      throw error;
    }
  };

  const declineInvite = async (projectId: string): Promise<void> => {
    try {
      const response = await apiService.declineInvite(projectId);
      // response contains updated invite object
      dispatch({
        type: 'UPDATE_INVITE',
        payload: { projectId, invite: response.invite },
      });
    } catch (error) {
      dispatch({
        type: 'SET_ERROR',
        payload: error instanceof Error ? error.message : 'Failed to decline invite',
      });
      throw error;
    }
  };


  const loadTasks = async (projectId?: string): Promise<void> => {
    dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const response = await apiService.getTasks(projectId);
      const tasks = response.tasks || response;
      dispatch({ type: 'SET_TASKS', payload: tasks });

      if (projectId && (response as any).totalTasks !== undefined) {
        dispatch({
          type: 'SET_PROJECT_TASK_STATS',
          payload: {
            projectId,
            stats: {
              tasks: (response as any).tasks || tasks,
              totalTasks: (response as any).totalTasks,
              userTasks: (response as any).userTasks || 0,
              userCompleted: (response as any).userCompleted || 0,
            }
          }
        });
      }
      console.log({initialState})
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to load tasks' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const createTask = async (task: Partial<Task>): Promise<Task> => {
    try {
      const response = await apiService.createTask(task);
      console.log(response);
      dispatch({ type: 'ADD_TASK', payload: response });
      return response;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to create task' });
      throw error;
    }
  };

  const updateTask = async (id: string, task: Partial<Task>): Promise<void> => {
    try {
      console.log("Task Id:", id);
      if(id!==undefined){
      const response = await apiService.updateTask(id, task);
      console.log("uPdat task function",response)
      dispatch({ type: 'UPDATE_TASK', payload: response });
      }
      else{
        dispatch({type:'SET_ERROR',payload:'Failed to update task'})
      }
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to update task' });
      throw error;
    }
  };

  const deleteTask = async (id: string): Promise<void> => {
    try {
      console.log("Deleting id:",id);
      await apiService.deleteTask(id);
      dispatch({ type: 'DELETE_TASK', payload: id });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to delete task' });
      throw error;
    }
  };

  const uploadTaskFiles = async (taskId: string, files: FileList): Promise<void> => {
    try {
      const response = await apiService.uploadTaskFiles(taskId, files);
      console.log("In upload task file function ...",response);
      dispatch({ type: 'UPDATE_TASK', payload: response });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to upload files' });
      throw error;
    }
  };
  const loadInvites = async (): Promise<void> => {
    dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const response = await apiService.getInvites();
      dispatch({ type: 'SET_INVITES', payload: response });
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error instanceof Error ? error.message : 'Failed to load invites' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const clearError = (): void => {
    dispatch({ type: 'CLEAR_ERROR' });
  };

  return (
    <ProjectContext.Provider value={{
      ...state,
      loadProjects,
      loadInvites,
      createProject,
      updateProject,
      deleteProject,
      loadProject,
      setCurrentProject,
      loadTasks,
      createTask,
      updateTask,
      deleteTask,
      uploadTaskFiles,
      inviteMember,
      acceptInvite,
      declineInvite,
      clearError,
      handleSocketTaskUpdate,
      handleSocketTaskCreate,
      handleSocketTaskDelete,
      handleSocketProjectUpdate,
      handleAddMember,
      setProjectTaskStats,
    }}>
      {children}
    </ProjectContext.Provider>
  );
};

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error('useProjects must be used within a ProjectProvider');
  }
  return context;
};