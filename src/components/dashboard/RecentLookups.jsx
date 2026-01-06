import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, MapPin, CheckCircle, AlertTriangle, Loader2, X, StickyNote, Info } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import AddressNotesModal from "./AddressNotesModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

// Format address for display in Title Case
const toTitleCase = (str) => {
  if (!str) return str;
  return str
    .toLowerCase()
    .split(' ')
    .map(word => {
      const upperWords = ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT', 'AU', 'USA', 'UK'];
      if (upperWords.includes(word.toUpperCase())) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
};

export default function RecentLookups({ lookups, isLoading, onDataChange, currentUserEmail }) {
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [lookupToRemove, setLookupToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notesModalOpen, setNotesModalOpen] = useState(false);
  const [selectedLookup, setSelectedLookup] = useState(null);

  // Filter to show only ACTIVE records (not soft-deleted) created by the current user
  const activeLookups = lookups.filter(lookup => 
    !lookup.deletedAt && 
    (!currentUserEmail || lookup.createdBy === currentUserEmail || lookup.created_by === currentUserEmail)
  );

  // Group by combinedHash to show check counts
  const lookupGroups = activeLookups.reduce((acc, lookup) => {
    const hash = lookup.combinedHash;
    if (!acc[hash]) {
      acc[hash] = [];
    }
    acc[hash].push(lookup);
    return acc;
  }, {});

  // Get unique lookups with check counts
  const uniqueLookups = Object.values(lookupGroups).map(group => {
    const latest = group.sort((a, b) => new Date(b.created_date) - new Date(a.created_date))[0];
    return {
      ...latest,
      checkCount: group.length,
      allChecks: group
    };
  }).sort((a, b) => new Date(b.created_date) - new Date(a.created_date));

  // Check if user is admin
  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const user = await base44.auth.me();
        setIsAdmin(user?.role === 'admin');
      } catch (error) {
        setIsAdmin(false);
      }
    };
    checkAdmin();
  }, []);

  const handleRemoveClick = (lookup) => {
    setLookupToRemove(lookup);
    setRemoveDialogOpen(true);
  };

  const handleNotesClick = (lookup) => {
    setSelectedLookup(lookup);
    setNotesModalOpen(true);
  };

  const handleRemoveConfirm = async () => {
    if (!lookupToRemove) return;

    setRemoving(true);
    try {
      const user = await base44.auth.me();
      const timestamp = new Date().toISOString();

      // Soft delete: Set deletedAt and deletedBy
      await base44.entities.AddressLookup.update(lookupToRemove.id, {
        deletedAt: timestamp,
        deletedBy: user.email
      });

      // Check remaining active flags for this combinedHash
      const allRecords = await base44.entities.AddressLookup.filter({ 
        combinedHash: lookupToRemove.combinedHash 
      });
      const remainingActive = allRecords.filter(r => !r.deletedAt && r.id !== lookupToRemove.id);

      console.log(`🔍 After deletion: ${remainingActive.length} active flags remaining for this address`);

      // If no more active flags, update status
      if (remainingActive.length === 0) {
        // Check audit history for unresolved entries
        try {
          const audits = await base44.entities.AdminAudit.filter({ 
            combinedHash: lookupToRemove.combinedHash 
          });
          const unresolvedAudits = audits.filter(a => a.status === 'unresolved');

          if (unresolvedAudits.length > 0) {
            // Mark all unresolved audits as resolved
            await Promise.all(
              unresolvedAudits.map(audit =>
                base44.entities.AdminAudit.update(audit.id, {
                  status: 'resolved',
                  resolvedAt: timestamp,
                  resolvedBy: user.email
                })
              )
            );

            // Set status to YELLOW (resolved history)
            await base44.entities.AddressLookup.update(lookupToRemove.id, {
              status: 'yellow'
            });

            console.log('🟡 Status set to YELLOW - resolved history exists');
          } else {
            // No history - set to GREEN
            await base44.entities.AddressLookup.update(lookupToRemove.id, {
              status: 'green'
            });

            console.log('🟢 Status set to GREEN - no history');
          }
        } catch (auditErr) {
          console.error('Failed to update audit status:', auditErr);
        }
      }

      toast.success('✅ Address removed successfully');
      console.log(`✅ Soft-deleted record ${lookupToRemove.id} by ${user.email}`);
      
      setRemoveDialogOpen(false);
      setLookupToRemove(null);
      
      // Refresh data
      if (onDataChange) {
        onDataChange();
      }
    } catch (error) {
      console.error('❌ Error soft-deleting address:', error);
      toast.error('Failed to remove address. Please try again.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <>
      <Card className="border-none shadow-lg bg-white" style={{ borderRadius: '14px' }}>
        <CardHeader className="border-b border-blue-100 p-4 md:p-5">
          <CardTitle className="flex items-center gap-2 text-lg md:text-xl">
            <Clock className="w-5 h-5 md:w-6 md:h-6 text-blue-600" />
            My Recent Records
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 md:p-5">
          {isLoading ? (
            <div className="space-y-3 md:space-y-4">
              {Array(5).fill(0).map((_, i) => (
                <div key={i} className="flex items-center gap-3 md:gap-4">
                  <Skeleton className="w-10 h-10 md:w-12 md:h-12 rounded-full" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-3/4 mb-2" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : activeLookups.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <MapPin className="w-10 h-10 md:w-12 md:h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-base md:text-lg">No active records</p>
              <p className="text-sm">Start by adding addresses</p>
            </div>
          ) : (
            <div className="space-y-2 md:space-y-3">
              {uniqueLookups.slice(0, 10).map((lookup) => (
                <div 
                  key={lookup.id} 
                  className="flex items-start gap-3 md:gap-4 p-3 md:p-4 rounded-xl hover:bg-blue-50 transition-colors duration-200 border border-transparent hover:border-blue-200"
                >
                  <div className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                    lookup.status === 'green' 
                      ? 'bg-green-100' 
                      : lookup.status === 'yellow' 
                      ? 'bg-yellow-100' 
                      : 'bg-red-100'
                  }`}>
                    {lookup.status === 'green' ? (
                      <CheckCircle className="w-5 h-5 md:w-6 md:h-6 text-green-600" />
                    ) : lookup.status === 'yellow' ? (
                      <AlertTriangle className="w-5 h-5 md:w-6 md:h-6 text-yellow-600" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 md:w-6 md:h-6 text-red-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <p className="font-medium text-gray-900 text-sm md:text-base whitespace-normal break-words flex-shrink min-w-0">
                        {toTitleCase(lookup.address)}
                      </p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleNotesClick(lookup)}
                        className="h-7 px-2 hover:bg-blue-50 text-blue-600 flex-shrink-0"
                        title="View notes"
                      >
                        <StickyNote className="w-4 h-4" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-start sm:justify-end w-full sm:w-auto">
                      {lookup.checkCount > 1 && (
                        <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-300">
                          {lookup.checkCount}x checked
                        </Badge>
                      )}
                      <div className="flex items-center gap-1">
                        <Badge 
                          variant="secondary"
                          className={`text-xs ${
                            lookup.status === 'green'
                              ? 'bg-green-100 text-green-800 border-green-200'
                              : lookup.status === 'yellow'
                              ? 'bg-yellow-100 text-yellow-800 border-yellow-200'
                              : 'bg-red-100 text-red-800 border-red-200'
                          }`}
                        >
                          {lookup.status === 'green' ? '🟢 Good' : lookup.status === 'yellow' ? '🟡 History' : '🔴 Reported'}
                        </Badge>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Info className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600 cursor-help" />
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs">
                              <p className="text-xs">
                                This address or phone number has been reported by one or more Australian businesses for non-payment or late payment.
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveClick(lookup)}
                        className="h-7 w-7 hover:bg-red-50 hover:text-red-600 transition-colors duration-200"
                        title="Remove address"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs md:text-sm text-gray-500">
                        {format(new Date(lookup.created_date), "MMM d, yyyy 'at' h:mm a")}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Remove Confirmation Dialog */}
      <AlertDialog open={removeDialogOpen} onOpenChange={setRemoveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Address Flag</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this flag? This will soft-delete the record (it can be restored by an admin if needed).
              <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                <p className="font-medium text-gray-900">{toTitleCase(lookupToRemove?.address || '')}</p>
                <p className="text-sm text-gray-500 mt-1">
                  The flag count will decrease after removal.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveConfirm}
              disabled={removing}
              className="bg-red-600 hover:bg-red-700"
            >
              {removing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Removing...
                </>
              ) : (
                'Remove Flag'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Address Notes Modal */}
      <AddressNotesModal
        open={notesModalOpen}
        onOpenChange={setNotesModalOpen}
        addressRecord={selectedLookup}
        isAdmin={isAdmin}
      />
    </>
  );
}