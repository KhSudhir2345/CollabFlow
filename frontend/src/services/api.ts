import { ApiResponse, User, Project, Task } from '../types';
import { storage } from '../utils/storage';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

class ApiService {
  private getAuthHeaders() {
    const token = storage.getToken();
    const user = storage.getUser();
    console.log(user);
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  private getMultipartHeaders() {
    const token = storage.getToken();
    return {
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: 'An error occurred' }));
      throw new Error(errorData.message || 'An error occurred');
    }
    return response.json();
  }

  // Auth endpoints
  async login(email: string, password: string): Promise<ApiResponse<{ user: User; token: string }>> {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return this.handleResponse(response);
  }

  async register(name: string, email: string, password: string): Promise<ApiResponse<{ user: User; token: string }>> {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    return this.handleResponse(response);
  }

  async getProfile(): Promise<ApiResponse<User>> {
    const response = await fetch(`${API_URL}/auth/profile`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  // Project endpoints
  async getProjects(): Promise<ApiResponse<Project[]>> {
    const response = await fetch(`${API_URL}/projects`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async createProject(project: Partial<Project>): Promise<ApiResponse<Project>> {
    console.log(project);
    const response = await fetch(`${API_URL}/projects`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(project),
    });
    return this.handleResponse(response);
  }

  async updateProject(id: string, project: Partial<Project>): Promise<ApiResponse<Project>> {
    const response = await fetch(`${API_URL}/projects/${id}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(project),
    });
    return this.handleResponse(response);
  }

  async deleteProject(id: string): Promise<ApiResponse<void>> {
    const response = await fetch(`${API_URL}/projects/${id}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  // Task endpoints
  async getTasks(projectId?: string): Promise<ApiResponse<Task[]>> {
    const url = projectId 
      ? `${API_URL}/tasks?projectId=${projectId}` 
      : `${API_URL}/tasks`;
    
    const response = await fetch(url, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async createTask(task: Partial<Task>): Promise<ApiResponse<Task>> {
    const response = await fetch(`${API_URL}/tasks`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(task),
    });
    return this.handleResponse(response);
  }

  async updateTask(id: string, task: Partial<Task>): Promise<ApiResponse<Task>> {
    console.log("task being updated...",task)
    const response = await fetch(`${API_URL}/tasks/${id}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(task),
    });
    return this.handleResponse(response);
  }
  async getProject(projectId: string): Promise<ApiResponse<Project>> {
    const response = await fetch(`${API_URL}/projects/${projectId}`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }
  // ...existing ApiService class...
  async getNotifications(): Promise<any[]> {
    const res = await fetch(`${API_URL}/notifications`, { headers: this.getAuthHeaders() });
    return this.handleResponse(res);
  }
  async markNotificationRead(id: string) {
    const res = await fetch(`${API_URL}/notifications/${id}/read`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(res);
  }
  async deleteNotification(id: string) {
    const res = await fetch(`${API_URL}/notifications/${id}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(res);
  }
  async deleteTask(id: string): Promise<ApiResponse<void>> {
    console.log("Id recieved for deleting..",id)
    const response = await fetch(`${API_URL}/tasks/${id}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async uploadTaskFiles(taskId: string, files: FileList): Promise<ApiResponse<Task>> {
    const formData = new FormData();
    Array.from(files).forEach(file => {
      formData.append('files', file);
    });

    const response = await fetch(`${API_URL}/tasks/${taskId}/attachments`, {
      method: 'POST',
      headers: this.getMultipartHeaders(),
      body: formData,
    });
    return this.handleResponse(response);
  }
  async inviteMember(projectId: string, email: string) {
    const response = await fetch(`${API_URL}/projects/${projectId}/invite`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ email }),
    });
    return this.handleResponse(response);
  }

  async acceptInvite(projectId: string) {
    const response = await fetch(`${API_URL}/projects/${projectId}/accept`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
    console.log(response);
    return this.handleResponse(response);
  }

  async declineInvite(projectId: string) {
    const response = await fetch(`${API_URL}/projects/${projectId}/decline`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }
  async getInvites(): Promise<ApiResponse<any[]>> {
    const response = await fetch(`${API_URL}/projects/invites`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

}



export const apiService = new ApiService();