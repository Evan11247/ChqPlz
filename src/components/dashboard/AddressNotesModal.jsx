import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { StickyNote, User, Shield, Clock, Plus, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { format } from "date-fns";

export default function AddressNotesModal({ open, onOpenChange, addressRecord, isAdmin }) {
  const [notes, setNotes] = useState([]);
  const [newNote, setNewNote] = useState('');
  const [noteType, setNoteType] = useState('user');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open && addressRecord) {
      loadNotes();
    }
  }, [open, addressRecord]);

  const loadNotes = async () => {
    setIsLoading(true);
    try {
      const fetchedNotes = await base44.entities.AddressNote.filter({
        combined_hash: addressRecord.combinedHash
      });
      
      // Sort by created date, newest first
      const sorted = fetchedNotes.sort((a, b) => 
        new Date(b.created_date) - new Date(a.created_date)
      );
      
      setNotes(sorted);
    } catch (error) {
      console.error('Failed to load notes:', error);
      toast.error('Failed to load notes');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) {
      toast.error('Please enter a note');
      return;
    }

    setIsSaving(true);
    try {
      const user = await base44.auth.me();
      
      const recordCreator = addressRecord.createdBy || addressRecord.created_by || user.email;
      
      console.log('💾 AddressNotesModal - Saving note:', {
        recordId: addressRecord.id,
        recordCreator,
        combinedHash: addressRecord.combinedHash
      });
      
      const noteData = {
        address_lookup_id: addressRecord.id,
        combined_hash: addressRecord.combinedHash,
        note_text: newNote.trim(),
        note_type: isAdmin ? noteType : 'user',
        author_email: user.email,
        author_name: user.full_name || user.email,
        is_admin_note: isAdmin,
        record_owner_email: recordCreator
      };
      
      console.log('💾 Note data:', noteData);
      
      const savedNote = await base44.entities.AddressNote.create(noteData);
      console.log('✅ Note saved successfully:', savedNote.id);

      toast.success('Note added');
      setNewNote('');
      await loadNotes();
    } catch (error) {
      console.error('❌ Failed to add note:', error);
      console.error('Error details:', {
        message: error.message,
        stack: error.stack,
        response: error.response
      });
      toast.error('Failed to add note: ' + (error.message || 'Unknown error'));
    } finally {
      setIsSaving(false);
    }
  };

  const getNoteIcon = (note) => {
    if (note.is_admin_note) {
      return <Shield className="w-4 h-4 text-blue-600" />;
    }
    return <User className="w-4 h-4 text-gray-600" />;
  };

  const getNoteLabel = (note) => {
    if (note.note_type === 'admin_internal') {
      return <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-300">Admin Only</Badge>;
    }
    if (note.note_type === 'admin_public') {
      return <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-300">Admin Note</Badge>;
    }
    return null;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <StickyNote className="w-5 h-5" />
            Address Notes
          </DialogTitle>
          <DialogDescription>
            Notes for: {addressRecord?.address}
          </DialogDescription>
        </DialogHeader>

        {/* Notes List */}
        <div className="flex-1 overflow-y-auto space-y-3 py-4">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : notes.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <StickyNote className="w-12 h-12 mx-auto mb-2 text-gray-300" />
              <p>No notes yet</p>
            </div>
          ) : (
            notes.map((note) => (
              <div
                key={note.id}
                className="border rounded-lg p-4 bg-gray-50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1">
                    {getNoteIcon(note)}
                    <span className="text-sm font-medium text-gray-900">
                      {note.author_name || note.author_email}
                    </span>
                    {getNoteLabel(note)}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-gray-500">
                    <Clock className="w-3 h-3" />
                    {format(new Date(note.created_date), 'dd MMM yyyy, HH:mm')}
                  </div>
                </div>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">
                  {note.note_text}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Add Note Section */}
        <div className="border-t pt-4 space-y-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">
              Add a note
            </label>
            <Textarea
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Enter your note..."
              className="min-h-[80px] resize-none"
              disabled={isSaving}
            />
          </div>

          {isAdmin && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant={noteType === 'user' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setNoteType('user')}
                disabled={isSaving}
              >
                User Note
              </Button>
              <Button
                type="button"
                variant={noteType === 'admin_public' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setNoteType('admin_public')}
                disabled={isSaving}
              >
                Admin Note (Visible)
              </Button>
              <Button
                type="button"
                variant={noteType === 'admin_internal' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setNoteType('admin_internal')}
                disabled={isSaving}
              >
                Admin Only
              </Button>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Close
            </Button>
            <Button
              onClick={handleAddNote}
              disabled={isSaving || !newNote.trim()}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Note
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}