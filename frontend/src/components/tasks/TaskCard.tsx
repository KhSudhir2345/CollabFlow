// ...existing code...
import { Calendar, AlertCircle } from 'lucide-react';
import { Task } from '../../types';
import { useState } from 'react';

interface TaskCardProps {
  task: Task;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onClick: (task: Task) => void;
}

// helper: compute days remaining to due date
const getDaysRemaining = (dueDate?: string | Date | null): number | null => {
  if (!dueDate) return null;
  const d = new Date(dueDate);
  const now = new Date();
  const utc1 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const utc2 = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.ceil((utc2 - utc1) / msPerDay);
};

const TaskCard: React.FC<TaskCardProps> = ({ task, onEdit, onDelete, onClick }) => {
  const [showMenu, setShowMenu] = useState(false);
  const isHighPriority = task.priority === 'high' && task.status !== 'completed';
  // check if due date is within 2 days and task not completed
  const daysRemaining = getDaysRemaining(task.dueDate);
  const showDueSoon = daysRemaining !== null && daysRemaining <= 2 && daysRemaining > 0 && task.status !== 'completed';
  const isOverdue = daysRemaining !== null && daysRemaining < 0 && task.status !== 'completed';
  console.log("Task :",task);
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-50 border-green-200';
      case 'in-progress':
        return 'bg-blue-50 border-blue-200';
      case 'todo':
        return 'bg-gray-50 border-gray-200';
      default:
        return 'bg-white border-gray-200';
    }
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'in-progress':
        return 'bg-blue-100 text-blue-800';
      case 'todo':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <>
      <style>{`
        @keyframes pulseScale {
          0% { transform: scale(1); box-shadow: 0 4px 8px rgba(0,0,0,0.04); }
          50% { transform: scale(1.04); box-shadow: 0 8px 20px rgba(239,68,68,0.12); }
          100% { transform: scale(1); box-shadow: 0 4px 8px rgba(0,0,0,0.04); }
        }
        .high-priority-card {
          animation: pulseScale 1.6s ease-in-out infinite;
          border-color: rgba(239,68,68,0.25) !important;
        }
      `}</style>

      <div
        onClick={() => onClick(task)}
        className={`
          relative border rounded-lg p-4 cursor-pointer hover:shadow-md transition-shadow
          ${getStatusColor(task.status)}
          ${isHighPriority ? 'high-priority-card' : ''}
        `}
      >

        {/* High Priority Badge */}
        {isHighPriority && (
          <div className="absolute -top-3 right-3">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-semibold shadow-lg">
              <span>High Priority</span>
            </div>
          </div>
        )}

        {/* CONTENT */}
        <div className="flex items-start justify-between">
          <div className="flex-1">

            {/* Title */}
            <h3 className="font-semibold text-gray-900">{task.title}</h3>

            {/* Description */}
            {task.description && (
              <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                {task.description}
              </p>
            )}

            {/* Status + Priority */}
            <div className="flex items-center space-x-2 mt-3">
              <span className={`text-xs px-2 py-1 rounded-full ${getStatusBadgeColor(task.status)}`}>
                {task.status}
              </span>

              {task.priority && (
                <span
                  className={`text-xs px-2 py-1 rounded-full ${
                    task.priority === 'high'
                      ? 'bg-red-100 text-red-800'
                      : task.priority === 'medium'
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-green-100 text-green-800'
                  }`}
                >
                  {task.priority}
                </span>
              )}
            </div>

            {/* Due Date */}
            {task.dueDate && (
              <div className="mt-3 flex items-center space-x-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                <span className="text-xs text-gray-600">
                  {new Date(task.dueDate).toLocaleDateString()}
                </span>

                {(showDueSoon || isOverdue) && (
                  <div
                    className={`flex items-center space-x-1 px-2 py-0.5 rounded text-xs font-medium ${
                      isOverdue ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    <AlertCircle className="h-3 w-3" />
                    <span>
                      {isOverdue
                        ? `${Math.abs(daysRemaining!)} day${Math.abs(daysRemaining!) > 1 ? 's' : ''} overdue`
                        : `${daysRemaining} day${daysRemaining > 1 ? 's' : ''} left`}
                    </span>
                  </div>
                )}
              </div>
            )}
            {/* // ...existing code... */}
            {task.files && task.files.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="text-xs text-gray-500">Attachments</div>
                <ul className="space-y-1">
                  {task.files.map((f: any) => (
                    <li key={f.filename} className="flex items-center justify-between text-sm">
                      <a
                        href={`http://localhost:5000${f.url}`} // e.g., http://localhost:5000/uploads/...
                        target="_blank"
                        rel="noopener noreferrer"
                        download={f.originalName}
                        className="text-blue-600 hover:underline"
                      >
                        {f.originalName || f.filename}
                      </a>
                      <span className="text-xs text-gray-400">{(f.size/1024).toFixed(1)} KB</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* Assigned User */}
            {task.assignedTo && (
              <div className="text-xs text-gray-500 mt-2">
                Assigned to:{' '}
                {typeof task.assignedTo === 'string'
                  ? task.assignedTo
                  : task.assignedTo.name}
              </div>
            )}
          </div>

          {/* Options Menu */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMenu(!showMenu);
            }}
            className="text-gray-400 hover:text-gray-600"
          >
            ⋮
          </button>
        </div>

        {/* Dropdown Menu */}
        {showMenu && (
          <div className="mt-2 pt-2 border-t space-y-1">
            <button
              onClick={() => onEdit(task)}
              className="block w-full text-left text-sm text-blue-600 hover:bg-blue-50 px-2 py-1 rounded"
            >
              Edit
            </button>
            <button
              onClick={() => onDelete(task._id)}
              className="block w-full text-left text-sm text-red-600 hover:bg-red-50 px-2 py-1 rounded"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </>
  );
};


export default TaskCard;
