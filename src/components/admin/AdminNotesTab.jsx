import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, CheckCircle2, Circle, Clock, AlertCircle, ArrowRightCircle } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const TaskColumn = ({ title, category, icon: Icon, colorClass, tasks, onAdd, onToggle, onDelete }) => {
  const [newItem, setNewItem] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!newItem.trim()) return;
    onAdd(category, newItem);
    setNewItem("");
  };

  // Sort: Incomplete first, then by created date (newest first)
  const sortedTasks = [...tasks].sort((a, b) => {
    if (a.isCompleted === b.isCompleted) {
      return new Date(b.created_date) - new Date(a.created_date);
    }
    return a.isCompleted ? 1 : -1;
  });

  return (
    <Card className="h-full flex flex-col bg-white/50 backdrop-blur-sm border-slate-200 shadow-sm">
      <CardHeader className={`pb-3 border-b border-slate-100 ${colorClass} bg-opacity-10`}>
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <Icon className="w-5 h-5" />
          {title}
          <Badge variant="secondary" className="ml-auto bg-white/50 text-slate-700">
            {tasks.filter(t => !t.isCompleted).length}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 p-4 flex flex-col gap-4 min-h-[400px] max-h-[600px] overflow-y-auto">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder={`Add ${title.toLowerCase()}...`}
            className="bg-white"
          />
          <Button type="submit" size="icon" variant="outline" className="shrink-0 hover:bg-blue-50 hover:text-blue-600">
            <Plus className="w-4 h-4" />
          </Button>
        </form>

        <div className="space-y-2">
          {sortedTasks.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm italic">
              No items yet
            </div>
          ) : (
            sortedTasks.map((task) => (
              <div
                key={task.id}
                className={`group flex items-start gap-3 p-3 rounded-lg border transition-all duration-200 ${
                  task.isCompleted 
                    ? "bg-slate-50 border-slate-100 opacity-70" 
                    : "bg-white border-slate-200 hover:border-blue-200 hover:shadow-sm"
                }`}
              >
                <Checkbox
                  checked={task.isCompleted}
                  onCheckedChange={() => onToggle(task)}
                  className="mt-1 data-[state=checked]:bg-green-500 data-[state=checked]:border-green-500"
                />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm break-words leading-relaxed ${
                    task.isCompleted ? "text-slate-500 line-through decoration-slate-400" : "text-slate-700 font-medium"
                  }`}>
                    {task.content}
                  </p>
                  {task.isCompleted && (
                    <p className="text-[10px] text-slate-400 mt-1.5 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Completed by {task.completedBy?.split('@')[0]} • {format(new Date(task.completedAt), 'MMM d')}
                    </p>
                  )}
                  {!task.isCompleted && (
                    <p className="text-[10px] text-slate-400 mt-1.5">
                      {format(new Date(task.created_date), 'MMM d')} • {task.created_by?.split('@')[0]}
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(task.id)}
                  className="h-6 w-6 text-slate-300 hover:text-red-500 -mr-1 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default function AdminNotesTab() {
  const queryClient = useQueryClient();

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['adminTasks'],
    queryFn: () => base44.entities.AdminTask.list('-created_date', 500),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.AdminTask.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['adminTasks']);
      toast.success("Item added");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.AdminTask.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['adminTasks']);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.AdminTask.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['adminTasks']);
      toast.success("Item deleted");
    },
  });

  const handleAdd = (category, content) => {
    createMutation.mutate({
      category,
      content,
      isCompleted: false,
    });
  };

  const handleToggle = async (task) => {
    const user = await base44.auth.me();
    const isCompleted = !task.isCompleted;
    
    updateMutation.mutate({
      id: task.id,
      data: {
        isCompleted,
        completedBy: isCompleted ? user.email : null,
        completedAt: isCompleted ? new Date().toISOString() : null,
      }
    });
  };

  const handleDelete = (id) => {
    if (window.confirm("Are you sure you want to delete this item?")) {
      deleteMutation.mutate(id);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500">Loading notes...</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <TaskColumn
          title="To Do"
          category="todo"
          icon={Circle}
          colorClass="bg-blue-50 text-blue-700"
          tasks={tasks.filter(t => t.category === 'todo')}
          onAdd={handleAdd}
          onToggle={handleToggle}
          onDelete={handleDelete}
        />
        <TaskColumn
          title="Issues"
          category="issue"
          icon={AlertCircle}
          colorClass="bg-amber-50 text-amber-700"
          tasks={tasks.filter(t => t.category === 'issue')}
          onAdd={handleAdd}
          onToggle={handleToggle}
          onDelete={handleDelete}
        />
        <TaskColumn
          title="Next Steps"
          category="next_step"
          icon={ArrowRightCircle}
          colorClass="bg-purple-50 text-purple-700"
          tasks={tasks.filter(t => t.category === 'next_step')}
          onAdd={handleAdd}
          onToggle={handleToggle}
          onDelete={handleDelete}
        />
      </div>
    </div>
  );
}