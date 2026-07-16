import React from 'react';
import { Project } from '../../types';
import { Calendar, MoreVertical, Edit, Trash2,Check } from 'lucide-react';
import { useState } from 'react';

interface ProjectCardProps {
  project: Project;
  onEdit: (project: Project) => void;
  onDelete: (id: string) => void;
  onClick: (project: Project) => void;
  onMarkComplete?:(id:string) => void;
}

const ProjectCard: React.FC<ProjectCardProps> = ({ project, onEdit, onDelete, onClick,onMarkComplete }) => {
  const [showMenu, setShowMenu] = useState(false);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'completed':
        return 'bg-blue-100 text-blue-800';
      case 'paused':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow cursor-pointer relative">
      <div className="absolute top-4 right-4">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowMenu(!showMenu);
          }}
          className="text-gray-400 hover:text-gray-600"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
        
        {showMenu && (
          <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg z-10 border">
            <div className="py-1">
             <button
               onClick={(e) => {
                  e.stopPropagation();
                 setShowMenu(false);
                  if (onMarkComplete) onMarkComplete(project._id);
                }}
                className="flex items-center px-4 py-2 text-sm text-green-700 hover:bg-green-50 w-full text-left"
             >
                <Check className="h-4 w-4 mr-3" />
                Mark complete
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(project);
                  setShowMenu(false);
                }}
                className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full text-left"
              >
                <Edit className="h-4 w-4 mr-3" />
                Edit
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(project._id);
                  setShowMenu(false);
                }}
                className="flex items-center px-4 py-2 text-sm text-red-600 hover:bg-red-50 w-full text-left"
              >
                <Trash2 className="h-4 w-4 mr-3" />
                Delete
              </button>
            </div>
          </div>
        )}
      </div>

      <div onClick={() => onClick(project)} className="pr-8">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-medium text-gray-900 truncate">{project.name}</h3>
        </div>
        
        <p className="text-gray-600 text-sm mb-4 line-clamp-2">{project.description}</p>
        
        <div className="flex items-center justify-between">
          <span className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(project.status)}`}>
            {project.status}
          </span>
          
          <div className="flex items-center text-xs text-gray-500">
            <Calendar className="h-4 w-4 mr-1" />
            {new Date(project.createdAt).toLocaleDateString()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectCard;