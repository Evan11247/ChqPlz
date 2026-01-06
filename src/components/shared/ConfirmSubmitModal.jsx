import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, Loader2 } from "lucide-react";
import { LEGAL_ACK } from "../utils/legalConstants";

export default function ConfirmSubmitModal({ 
  open, 
  onOpenChange, 
  onConfirm, 
  isSubmitting = false 
}) {
  const [confirmed, setConfirmed] = useState(false);

  const handleOpenChange = (newOpen) => {
    if (!newOpen && !isSubmitting) {
      setConfirmed(false);
    }
    onOpenChange(newOpen);
  };

  const handleConfirm = () => {
    if (confirmed && !isSubmitting) {
      onConfirm();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <AlertTriangle className="w-6 h-6 text-amber-600" />
            {LEGAL_ACK.MODAL_TITLE}
          </DialogTitle>
        </DialogHeader>
        
        <DialogDescription className="space-y-4">
          <p className="text-gray-700 font-medium">
            By submitting this information, you confirm that:
          </p>
          
          <ol className="list-decimal list-inside space-y-2 text-gray-700 ml-2">
            {LEGAL_ACK.MODAL_BODY_ITEMS.map((item, index) => (
              <li key={index} className="leading-relaxed">
                {item}
              </li>
            ))}
          </ol>

          <div className="mt-6 p-4 bg-amber-50 border-2 border-amber-200 rounded-lg">
            <div className="flex items-start gap-3">
              <Checkbox
                id="modal-confirm"
                checked={confirmed}
                onCheckedChange={setConfirmed}
                disabled={isSubmitting}
                className="mt-0.5"
              />
              <label
                htmlFor="modal-confirm"
                className="text-sm font-medium text-gray-900 cursor-pointer leading-relaxed"
              >
                {LEGAL_ACK.MODAL_CHECKBOX_LABEL}
              </label>
            </div>
          </div>
        </DialogDescription>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!confirmed || isSubmitting}
            className="bg-red-600 hover:bg-red-700"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Submitting...
              </>
            ) : (
              'Confirm and submit'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}