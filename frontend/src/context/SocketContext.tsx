import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { Socket } from 'socket.io-client';
import { SocketState, Task, Project } from '../types';
import { socketService } from '../services/socket';
import { useAuth } from './AuthContext';
import { useProjects } from './ProjectContext';
// import { Project } from '../types';

type SocketAction =
  | { type: 'CONNECT' }
  | { type: 'DISCONNECT' }
  | { type: 'SET_ERROR'; payload: string }
  | { type: 'CLEAR_ERROR' };

const initialState: SocketState = {
  connected: false,
  error: null,
};

const socketReducer = (state: SocketState, action: SocketAction): SocketState => {
  switch (action.type) {
    case 'CONNECT':
      return { ...state, connected: true, error: null };
    
    case 'DISCONNECT':
      return { ...state, connected: false };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    
    default:
      return state;
  }
};

interface SocketContextType extends SocketState {
  socket: Socket | null;
  joinProject: (projectId: string) => void;
  leaveProject: (projectId: string) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(socketReducer, initialState);
  const { isAuthenticated,user } = useAuth();
  const { updateTask: updateTaskInContext, handleSocketProjectUpdate: updateProjectInContext,handleSocketTaskUpdate,currentProject,setProjectTaskStats,handleSocketTaskCreate,handleSocketTaskDelete,handleAddMember } = useProjects();
  
  const socket = socketService.getSocket();

  useEffect(() => {
    if (isAuthenticated) {
      const socketInstance = socketService.connect();
      
      socketInstance.on('connect', () => {
        dispatch({ type: 'CONNECT' });
        if(user && user._id){
          socketInstance.emit('register',user._id);
        }
      });

      socketInstance.on('disconnect', () => {
        dispatch({ type: 'DISCONNECT' });
      });

      socketInstance.on('connect_error', (error: Error) => {
        dispatch({ type: 'SET_ERROR', payload: error.message });
      });

      // Real-time event listeners
  
      // socket listener
      socketInstance.on('taskUpdated', (task: Task) => {
            console.log("Received task update from socket:", task.task);
            handleSocketTaskUpdate(task.task);
      });

      socketInstance.on('inviteAccepted', ({ projectId }) => {
        socketInstance.emit('joinProject', projectId);
      });
      socketInstance.on('memberJoined',({userId,projectId}) => {
        
        console.log("Recieved User Id and projectId...",userId,projectId);
        handleAddMember(userId,projectId);
      })
      socketInstance.on('taskCreated',async (task) => {
        if(task.createdBy === user?._id) return;
        console.log("Somebody created Task...",task);
        handleSocketTaskCreate(task.task);
      });

      socketInstance.on('taskDeleted', ({ taskId }) => {
        console.log("Socket task delete ...",taskId);
        handleSocketTaskDelete(taskId);
      });

      socketInstance.on('projectUpdated', ({ projectId,project }) => {
        console.log("Project Update recieved..",project);
        updateProjectInContext(project);
      });
      socketInstance.on('dashboardUpdated',(data) => {
        console.log("Dashboard Update socket",data);
        if(currentProject && currentProject._id === data.projectId){
          setProjectTaskStats(data.projectId,data.stats);
        }
      })
      return () => {
        socketInstance.off('connect');
        socketInstance.off('disconnect');
        socketInstance.off('connect_error');
        socketInstance.off('taskUpdated');
        socketInstance.off('taskCreated');
        socketInstance.off('taskDeleted');
        socketInstance.off('dashboardUpdated');
        socketInstance.off('projectUpdated');
      };
    } else {
      socketService.disconnect();
      dispatch({ type: 'DISCONNECT' });
    }
  }, [isAuthenticated, updateTaskInContext, updateProjectInContext,handleSocketTaskUpdate,user]);

  useEffect(() => {
    if(!socket) return;
    if(user && user._id && socket.connected){
      socket.emit('register',user._id);
    }
  },[socket,user]);

  const joinProject = (projectId: string): void => {
    socketService.joinProject(projectId);
  };

  const leaveProject = (projectId: string): void => {
    socketService.leaveProject(projectId);
  };

  return (
    <SocketContext.Provider value={{
      ...state,
      socket,
      joinProject,
      leaveProject,
    }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};