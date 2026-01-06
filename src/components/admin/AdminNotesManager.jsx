import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, StickyNote, Filter, Trash2, Pencil } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

export default function AdminNotesManager() {
  const [content, setContent] = useState("");
  const [label, setLabel] = useState("General");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filterLabel, setFilterLabel] = useState("all"); 
  
  // Edit state
  const [editingNote, setEditingNote] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [editLabel, setEditLabel] = useState("General");
  const [isUpdating, setIsUpdating] = useState(false);

  const queryClient = useQueryClient();

  // Fetch notes
  const { data: notes, isLoading } = useQuery({
    queryKey: ["adminNoteEntries"],
    queryFn: () => base44.entities.AdminNoteEntry.list("-created_date", 100),
    initialData: [],
  });

  // Create mutation
  const createNote = useMutation({
    mutationFn: (newNote) => base44.entities.AdminNoteEntry.create(newNote),
    onSuccess: () => {
      queryClient.invalidateQueries(["adminNoteEntries"]);
      setContent("");
      setLabel("General");
      toast.success("Note added successfully");
      setIsSubmitting(false);
    },
    onError: (error) => {
      toast.error(`Failed to add note: ${error.message}`);
      setIsSubmitting(false);
    },
  });

  // Update mutation
  const updateNote = useMutation({
    mutationFn: ({ id, data }) => base44.entities.AdminNoteEntry.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(["adminNoteEntries"]);
      toast.success("Note updated");
      setEditingNote(null);
      setIsUpdating(false);
    },
    onError: (error) => {
      toast.error(`Failed to update note: ${error.message}`);
      setIsUpdating(false);
    },
  });

  // Delete mutation
  const deleteNote = useMutation({
    mutationFn: (id) => base44.entities.AdminNoteEntry.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(["adminNoteEntries"]);
      toast.success("Note deleted");
    },
    onError: (error) => {
      toast.error(`Failed to delete note: ${error.message}`);
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!content.trim()) {
      toast.error("Please enter note content");
      return;
    }
    setIsSubmitting(true);
    createNote.mutate({
      content,
      label,
      isRead: false,
    });
  };

  const handleToggleRead = (note, checked) => {
    updateNote.mutate({
      id: note.id,
      data: { isRead: checked },
    });
  };

  const handleEditClick = (note) => {
    setEditingNote(note);
    setEditContent(note.content);
    setEditLabel(note.label);
  };

  const handleUpdateSubmit = () => {
    if (!editContent.trim()) {
      toast.error("Please enter note content");
      return;
    }
    setIsUpdating(true);
    updateNote.mutate({
      id: editingNote.id,
      data: {
        content: editContent,
        label: editLabel
      }
    });
  };

  const getLabelBadge = (label) => {
    switch (label) {
      case "Idea":
        return <Badge className="bg-purple-100 text-purple-800 border-purple-200">Idea</Badge>;
      case "To Fix":
        return <Badge className="bg-red-100 text-red-800 border-red-200">To Fix</Badge>;
      default:
        return <Badge className="bg-blue-100 text-blue-800 border-blue-200">General</Badge>;
    }
  };

  const filteredNotes = notes.filter((note) => {
    if (filterLabel === "all") return true;
    return note.label === filterLabel;
  });

  return (
    <div className="space-y-8">
      {/* Add Note Form */}
      <Card className="border-none shadow-md bg-white">
        <CardHeader className="bg-gray-50 border-b border-gray-100">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Plus className="w-5 h-5 text-blue-600" />
            Add New Note
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Note Content</label>
                <Textarea
                  placeholder="Enter your note here..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="min-h-[80px]"
                />
              </div>
              <div className="w-full md:w-[200px]">
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Label</label>
                <Select value={label} onValueChange={setLabel}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Idea">Idea</SelectItem>
                    <SelectItem value="To Fix">To Fix</SelectItem>
                    <SelectItem value="General">General</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={isSubmitting || createNote.isPending} className="bg-blue-600 hover:bg-blue-700">
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                Add Note
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Notes List */}
      <Card className="border-none shadow-md bg-white">
        <CardHeader className="bg-gray-50 border-b border-gray-100 flex flex-row items-center justify-between">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <StickyNote className="w-5 h-5 text-blue-600" />
            All Notes
          </CardTitle>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-500" />
            <Select value={filterLabel} onValueChange={setFilterLabel}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Filter Label" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Labels</SelectItem>
                <SelectItem value="Idea">Idea</SelectItem>
                <SelectItem value="To Fix">To Fix</SelectItem>
                <SelectItem value="General">General</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[120px]">Label</TableHead>
                <TableHead>Content</TableHead>
                <TableHead className="w-[150px]">Created By</TableHead>
                <TableHead className="w-[180px]">Created At</TableHead>
                <TableHead className="w-[100px] text-center">Read?</TableHead>
                <TableHead className="w-[100px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" />
                  </TableCell>
                </TableRow>
              ) : filteredNotes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    No notes found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredNotes.map((note) => (
                  <TableRow key={note.id} className={note.isRead ? "bg-gray-50 opacity-60" : ""}>
                    <TableCell>
                      {getLabelBadge(note.label)}
                    </TableCell>
                    <TableCell>
                      <p className="whitespace-pre-wrap text-sm">{note.content}</p>
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {note.created_by}
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {format(new Date(note.created_date), "MMM d, yyyy h:mm a")}
                    </TableCell>
                    <TableCell className="text-center">
                      <Checkbox
                        checked={note.isRead}
                        onCheckedChange={(checked) => handleToggleRead(note, checked)}
                        aria-label="Mark as Read"
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-400 hover:text-blue-600"
                          onClick={() => handleEditClick(note)}
                          title="Edit Note"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-400 hover:text-red-600"
                          onClick={() => {
                            if (confirm("Are you sure you want to delete this note?")) {
                              deleteNote.mutate(note.id);
                            }
                          }}
                          title="Delete Note"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editingNote} onOpenChange={(open) => !open && setEditingNote(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Note</DialogTitle>
            <DialogDescription>
              Make changes to the note content and label.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Label</label>
              <Select value={editLabel} onValueChange={setEditLabel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Idea">Idea</SelectItem>
                  <SelectItem value="To Fix">To Fix</SelectItem>
                  <SelectItem value="General">General</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Content</label>
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="min-h-[120px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingNote(null)} disabled={isUpdating}>
              Cancel
            </Button>
            <Button onClick={handleUpdateSubmit} disabled={isUpdating}>
              {isUpdating && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}