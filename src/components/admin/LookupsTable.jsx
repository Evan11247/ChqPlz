import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, CheckCircle, AlertTriangle, Calendar, Trash2, Loader2, History, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

// Inline content filter instead of importing
const blockedTerms = [
  "idiot", "liar", "scam", "fraud", "thief", "criminal", "con-artist", "ripoff"
];

function validateReason(text) {
  if (!text || !text.trim()) {
    // If the note is empty or just whitespace, it's considered valid for optional notes.
    return { isValid: true, message: null, blockedTerm: null };
  }
  const hits = [];
  blockedTerms.forEach(w => {
    // Use word boundary \b to match whole words
    const re = new RegExp(`\\b${w}\\b`, "i");
    if (re.test(text)) hits.push(w);
  });
  if (hits.length) {
    return {
      isValid: false,
      message: `Please reword your note. Detected potentially offensive terms: ${hits.join(", ")}.`,
      blockedTerm: hits[0] // Store the first detected blocked term if needed for specific logic
    };
  }
  return { isValid: true, message: null, blockedTerm: null };
}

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

const getReportCountDisplay = (count) => {
  if (!count || count === 0) {
    return {
      badge: (
        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300 text-xs font-semibold">
          No reports
        </Badge>
      ),
      sortValue: 0
    };
  } else if (count === 1) {
    return {
      badge: (
        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-xs font-semibold">
          📋 1 report
        </Badge>
      ),
      sortValue: 1
    };
  } else {
    return {
      badge: (
        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-300 text-xs font-semibold">
          📋 {count} reports
        </Badge>
      ),
      sortValue: count
    };
  }
};

export default function LookupsTable({ lookups, isLoading, onDelete, externalFilter, onFilterChange }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Sync with external filter from parent
  React.useEffect(() => {
    if (externalFilter && externalFilter !== statusFilter) {
      setStatusFilter(externalFilter);
    }
  }, [externalFilter]);

  // Notify parent of filter changes
  const handleStatusFilterChange = (newFilter) => {
    setStatusFilter(newFilter);
    onFilterChange?.(newFilter);
  };
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [lookupToDelete, setLookupToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState({});
  const [optimisticUpdates, setOptimisticUpdates] = useState({});
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [lookupToConfirm, setLookupToConfirm] = useState(null);
  const [confirmNote, setConfirmNote] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [actionType, setActionType] = useState(null);
  const [user, setUser] = useState(null);
  const [rateLimitError, setRateLimitError] = useState('');
  const [cooldownError, setCooldownError] = useState('');
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [selectedLookup, setSelectedLookup] = useState(null);
  const [confirmNoteValidation, setConfirmNoteValidation] = useState({ isValid: true, message: null, blockedTerm: null });
  const [entriesDialogOpen, setEntriesDialogOpen] = useState(false);
  const [selectedGroupEntries, setSelectedGroupEntries] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  useEffect(() => {
    // validateReason now returns the expected structure for confirmNoteValidation
    const validation = validateReason(confirmNote);
    setConfirmNoteValidation(validation);
  }, [confirmNote]);

  const getLastEditor = (lookup) => {
    if (!lookup?.audit_log) return lookup.checked_by || 'Unknown';
    try {
      const auditLog = JSON.parse(lookup.audit_log);
      if (auditLog.length > 0) {
        const reviewActions = auditLog.filter(entry => 
          entry.action === 'MARK_REVIEW' || entry.action === 'CLEAR_REVIEW'
        );
        if (reviewActions.length > 0) {
          const sorted = reviewActions.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          return sorted[0].byEmail || sorted[0].byUserId || 'Unknown';
        }
      }
    } catch (e) {
      console.warn("Invalid audit_log JSON:", e);
    }
    return lookup.checked_by || 'Unknown';
  };

  // First, filter and apply optimistic updates
  const processedLookups = lookups.filter(lookup => {
    // Skip soft-deleted records
    if (lookup.deletedAt) return false;
    
    const searchLower = searchTerm.toLowerCase().trim();
    const addressLower = (lookup.address || '').toLowerCase();
    const checkedByLower = (lookup.checked_by || '').toLowerCase();
    const searchMatch = addressLower.includes(searchLower) || checkedByLower.includes(searchLower);
    
    let statusMatch = true;
    if (statusFilter === 'pending') {
      // Active Flags = status red/yellow OR result FLAGGED
      statusMatch = lookup.status === 'red' || lookup.status === 'yellow' || lookup.result === 'FLAGGED';
    } else if (statusFilter === 'verified') {
      statusMatch = lookup.result === 'OK';
    }
    
    return searchMatch && statusMatch;
  }).map(lookup => {
    if (optimisticUpdates[lookup.id]) {
      return { ...lookup, ...optimisticUpdates[lookup.id] };
    }
    return lookup;
  });

  // Group lookups by combinedHash (or addressNorm as fallback)
  const groupedLookups = processedLookups.reduce((acc, lookup) => {
    const key = lookup.combinedHash || lookup.addressNorm || lookup.address?.toLowerCase().trim();
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(lookup);
    return acc;
  }, {});

  // Create consolidated entries - one per unique address
  const consolidatedLookups = Object.entries(groupedLookups).map(([key, entries]) => {
    // Sort entries by date descending to get the most recent
    const sorted = entries.sort((a, b) => 
      new Date(b.updated_date || b.created_date) - new Date(a.updated_date || a.created_date)
    );
    const mostRecent = sorted[0];
    
    return {
      ...mostRecent,
      entryCount: entries.length,
      allEntries: sorted,
      groupKey: key
    };
  });

  // Sort the consolidated list
  const filteredLookups = consolidatedLookups.sort((a, b) => {
    if (sortBy === 'reports') {
      const aReports = a.entryCount || 0;
      const bReports = b.entryCount || 0;
      return sortOrder === 'desc' ? bReports - aReports : aReports - bReports;
    } else {
      const aDate = new Date(a.updated_date || a.created_date);
      const bDate = new Date(b.updated_date || b.created_date);
      return sortOrder === 'desc' ? bDate - aDate : aDate - bDate;
    }
  });

  // Filter out soft-deleted records for counts
  const activeRecords = lookups.filter(l => !l.deletedAt);
  const allCount = activeRecords.length;
  // Active Flags = status red/yellow OR result FLAGGED
  const pendingCount = activeRecords.filter(l => l.status === 'red' || l.status === 'yellow' || l.result === 'FLAGGED').length;
  const verifiedCount = activeRecords.filter(l => l.result === 'OK').length;

  const handleDeleteClick = (lookup) => {
    setLookupToDelete(lookup);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!lookupToDelete) return;
    
    setDeleting(true);
    try {
      await base44.entities.AddressLookup.delete(lookupToDelete.id);
      toast.success('Record deleted successfully');
      onDelete();
      setDeleteDialogOpen(false);
      setLookupToDelete(null);
    } catch (error) {
      console.error('Error deleting lookup:', error);
      toast.error('Failed to delete record');
    } finally {
      setDeleting(false);
    }
  };

  const checkActionRateLimit = async (userId) => {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    // In a real app, you'd fetch only relevant audit logs or use a backend rate limiter
    // For this example, we'll iterate through all lookups if `base44.entities.AddressLookup.list` fetches them all
    // Or, ideally, fetch user-specific audit entries from a dedicated service.
    const allLookupsData = await base44.entities.AddressLookup.list('-updated_date', 1000); // Assuming this returns all
    
    let actionsInLastHour = 0;
    allLookupsData.forEach(lookup => {
      if (lookup.audit_log) {
        try {
          const auditLog = JSON.parse(lookup.audit_log);
          const recentActions = auditLog.filter(entry => 
            entry.byUserId === userId && 
            new Date(entry.timestamp) > oneHourAgo &&
            (entry.action === 'MARK_REVIEW' || entry.action === 'CLEAR_REVIEW')
          );
          actionsInLastHour += recentActions.length;
        } catch (e) {
          console.warn("Invalid audit_log JSON for lookup:", lookup.id, e);
        }
      }
    });

    return actionsInLastHour >= 5; // Allow max 5 actions per hour
  };

  const checkAddressCooldown = (lookup, userId) => {
    if (!lookup.audit_log) return false;
    
    try {
      const auditLog = JSON.parse(lookup.audit_log);
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      
      const recentActionByUser = auditLog.find(entry => 
        entry.byUserId === userId && 
        new Date(entry.timestamp) > tenMinutesAgo &&
        (entry.action === 'MARK_REVIEW' || entry.action === 'CLEAR_REVIEW')
      );
      
      return !!recentActionByUser; // True if a recent action by this user exists
    } catch (e) {
      console.warn("Invalid audit_log JSON for lookup:", lookup.id, e);
      return false;
    }
  };

  const handleActionClick = async (lookup, action) => {
    if (!user) {
      toast.error('Please log in to perform this action');
      return;
    }

    setRateLimitError('');
    setCooldownError('');

    const rateLimitExceeded = await checkActionRateLimit(user.id);
    if (rateLimitExceeded) {
      setRateLimitError('Limit reached, please try later (5 actions per hour)');
      toast.error('Action limit reached (5 per hour). Please try again later.');
      return;
    }

    const onCooldown = checkAddressCooldown(lookup, user.id);
    if (onCooldown) {
      setCooldownError('Please wait 10 minutes before modifying this address again');
      toast.error('Please wait 10 minutes before modifying this address again');
      return;
    }

    setLookupToConfirm(lookup);
    setActionType(action);
    setConfirmNote('');
    setConfirmChecked(false);
    setConfirmNoteValidation({ isValid: true, message: null, blockedTerm: null });
    setConfirmDialogOpen(true);
  };

  const handleActionConfirm = async () => {
    if (!lookupToConfirm || !confirmChecked) return;
    
    // Validate again before action, in case state changed
    if (confirmNote.trim().length > 0 && !confirmNoteValidation.isValid) {
      toast.error('Please use factual, professional language. No opinions or personal remarks.');
      return;
    }

    const lookup = lookupToConfirm;
    const newStatus = actionType === 'mark' ? 'FLAGGED' : 'OK';
    const isClearing = actionType === 'clear';
    
    setConfirmDialogOpen(false);
    setTogglingStatus(prev => ({ ...prev, [lookup.id]: true }));
    
    const currentFlagCount = lookup.flag_count || 0;
    const newFlagCount = isClearing ? Math.max(0, currentFlagCount - 1) : currentFlagCount + 1;
    
    setOptimisticUpdates(prev => ({
      ...prev,
      [lookup.id]: {
        result: newStatus,
        review_status: isClearing ? 'APPROVED' : 'PENDING',
        flag_count: newFlagCount
      }
    }));

    toast.success(
      isClearing 
        ? `✅ Address removed successfully (${newFlagCount} ${newFlagCount === 1 ? 'report' : 'reports'} remaining)` 
        : `⚠️ Address added (${newFlagCount} ${newFlagCount === 1 ? 'report' : 'reports'} total)`,
      { duration: 2000 }
    );

    try {
      const timestamp = new Date().toISOString();
      const attestationText = "I confirm this information is true and accurate to the best of my knowledge.";
      
      const moderationStatus = confirmNote.trim().length > 0 && !confirmNoteValidation.isValid
        ? 'PENDING_REVIEW'
        : 'CONFIRMED';
      
      const auditEntry = {
        action: isClearing ? 'CLEAR_REVIEW' : 'MARK_REVIEW',
        byUserId: user.id,
        byEmail: user.email,
        byRole: user.role,
        attested: true,
        attestedAt: timestamp,
        note: confirmNote.trim() || undefined,
        timestamp: timestamp,
        flagCountChange: isClearing ? '-1' : '+1',
        newFlagCount: newFlagCount,
        moderationStatus: moderationStatus,
        reason_text_rejected: !confirmNoteValidation.isValid && confirmNote.trim().length > 0,
      };

      let auditLog = [];
      try {
        auditLog = lookup.audit_log ? JSON.parse(lookup.audit_log) : [];
      } catch (e) {
        auditLog = [];
        console.warn("Invalid audit_log JSON for lookup (during confirm):", lookup.id, e);
      }
      auditLog.push(auditEntry);

      const statusNote = confirmNote.trim()
        ? `[${timestamp}] ${user.email}: ${isClearing ? 'Removed address' : 'Added address'} - ${confirmNote.trim()}`
        : `[${timestamp}] ${user.email}: ${isClearing ? 'Removed address' : 'Added address'}`;
      const updatedNotes = lookup.notes 
        ? `${lookup.notes}\n${statusNote}`
        : statusNote;

      await base44.entities.AddressLookup.update(lookup.id, {
        result: newStatus,
        review_status: isClearing ? 'APPROVED' : 'PENDING',
        reason: isClearing ? 'ADMIN_UNFLAG' : 'ADMIN_FLAG',
        source: user.role === 'admin' ? 'ADMIN' : 'USER',
        manual_lock: false,
        notes: updatedNotes,
        audit_log: JSON.stringify(auditLog),
        attested: true,
        attestedAt: timestamp,
        attestedByUserId: user.id,
        attestationText: attestationText,
        updated_date: timestamp,
        flag_count: newFlagCount,
        moderation_status: moderationStatus,
        reason_text_rejected: !confirmNoteValidation.isValid && confirmNote.trim().length > 0,
      });
      
      setOptimisticUpdates(prev => {
        const updated = { ...prev };
        delete updated[lookup.id];
        return updated;
      });
      
      onDelete();
    } catch (error) {
      console.error('Error updating status:', error);
      
      setOptimisticUpdates(prev => {
        const updated = { ...prev };
        delete updated[lookup.id];
        return updated;
      });
      
      toast.error('Failed to update status. Please try again.');
    } finally {
      setTogglingStatus(prev => ({ ...prev, [lookup.id]: false }));
      setLookupToConfirm(null);
      setConfirmNote('');
      setConfirmChecked(false);
      setActionType(null);
      setConfirmNoteValidation({ isValid: true, message: null, blockedTerm: null });
    }
  };

  const [historyLoading, setHistoryLoading] = useState(false);
  const [fullHistory, setFullHistory] = useState([]);

  const handleViewHistory = async (lookup) => {
    setSelectedLookup(lookup);
    setHistoryDialogOpen(true);
    setHistoryLoading(true);
    setFullHistory([]);
    
    try {
      // Fetch all related records from multiple entities
      const [checkLogs, adminAudits, apiLogs, allLookups] = await Promise.all([
        base44.entities.CheckLog.filter({ addressNorm: lookup.addressNorm }),
        base44.entities.AdminAudit.filter({ combinedHash: lookup.combinedHash }),
        base44.entities.ApiAccessLog.list('-created_date', 500),
        base44.entities.AddressLookup.filter({ combinedHash: lookup.combinedHash })
      ]);
      
      const historyItems = [];
      
      // Process CheckLog entries
      checkLogs.forEach(log => {
        historyItems.push({
          timestamp: log.created_date,
          actionType: log.queryType === 'add' ? 'Flag added' : 'Check run',
          address: lookup.address,
          phoneHash: log.phoneHash,
          user: log.userEmail,
          source: 'Web App',
          ipAddress: 'N/A',
          result: log.result === 'full' ? 'RED' : log.result === 'partial' ? 'YELLOW' : log.result === 'none' ? 'GREEN' : log.result?.toUpperCase() || 'N/A'
        });
      });
      
      // Process AdminAudit entries
      adminAudits.forEach(audit => {
        let actionType = audit.action?.replace(/_/g, ' ').toLowerCase();
        actionType = actionType?.charAt(0).toUpperCase() + actionType?.slice(1) || 'Unknown action';
        
        historyItems.push({
          timestamp: audit.created_date,
          actionType: actionType,
          address: lookup.address,
          phoneHash: lookup.phoneHash,
          user: audit.actorEmail,
          source: audit.details?.includes('API') ? 'API' : 'Web App',
          ipAddress: 'N/A',
          result: audit.status === 'resolved' ? 'RESOLVED' : audit.status === 'unresolved' ? 'UNRESOLVED' : audit.status?.toUpperCase() || 'N/A',
          details: audit.details
        });
      });
      
      // Process ApiAccessLog entries (filter by address match)
      const addressLower = lookup.address?.toLowerCase();
      apiLogs.forEach(log => {
        if (log.address?.toLowerCase().includes(addressLower?.substring(0, 20)) || 
            log.address?.toLowerCase() === addressLower) {
          historyItems.push({
            timestamp: log.timestamp || log.created_date,
            actionType: 'API Check',
            address: log.address,
            phoneHash: log.phone ? 'Provided' : 'N/A',
            user: log.source || 'External API',
            source: log.source || 'API',
            ipAddress: log.requesterIP || 'N/A',
            result: log.result || 'N/A',
            responseTime: log.responseTimeMs
          });
        }
      });
      
      // Process AddressLookup records (including soft-deleted)
      allLookups.forEach(rec => {
        // Add creation event
        historyItems.push({
          timestamp: rec.created_date,
          actionType: 'Record created',
          address: rec.address,
          phoneHash: rec.phoneHash,
          user: rec.createdBy || rec.created_by,
          source: rec.source || 'Web App',
          ipAddress: 'N/A',
          result: rec.status?.toUpperCase() || (rec.result === 'FLAGGED' ? 'RED' : 'GREEN')
        });
        
        // Add soft-delete event if applicable
        if (rec.deletedAt) {
          historyItems.push({
            timestamp: rec.deletedAt,
            actionType: 'Record soft-deleted',
            address: rec.address,
            phoneHash: rec.phoneHash,
            user: rec.deletedBy,
            source: 'Web App',
            ipAddress: 'N/A',
            result: 'DELETED'
          });
        }
        
        // Add status change events from audit_log
        if (rec.audit_log) {
          try {
            const auditLog = JSON.parse(rec.audit_log);
            auditLog.forEach(entry => {
              let actionType = 'Status change';
              if (entry.action === 'MARK_REVIEW') actionType = 'Flag added';
              if (entry.action === 'CLEAR_REVIEW') actionType = 'Flag removed';
              
              historyItems.push({
                timestamp: entry.timestamp || entry.attestedAt,
                actionType: actionType,
                address: rec.address,
                phoneHash: rec.phoneHash,
                user: entry.byEmail || entry.byUserId,
                source: entry.byRole === 'admin' ? 'Admin Panel' : 'Web App',
                ipAddress: 'N/A',
                result: entry.action === 'CLEAR_REVIEW' ? 'GREEN' : 'RED',
                note: entry.note
              });
            });
          } catch (e) {
            console.warn("Invalid audit_log JSON:", e);
          }
        }
      });
      
      // Sort by timestamp descending (newest first)
      historyItems.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      // Remove duplicates based on timestamp + actionType
      const uniqueHistory = historyItems.filter((item, index, self) => 
        index === self.findIndex(t => 
          t.timestamp === item.timestamp && t.actionType === item.actionType && t.user === item.user
        )
      );
      
      setFullHistory(uniqueHistory);
    } catch (error) {
      console.error('Error fetching history:', error);
      toast.error('Failed to load history');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleViewEntries = (lookup) => {
    setSelectedGroupEntries(lookup);
    setEntriesDialogOpen(true);
  };

  return (
    <>
      <Card className="border-none shadow-lg bg-white" style={{ borderRadius: '14px' }}>
        <CardHeader className="border-b border-blue-100 p-4 md:p-5">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <CardTitle className="text-lg md:text-xl flex items-center gap-2">
                <Search className="w-5 h-5 md:w-6 md:h-6 text-blue-600" />
                All Address Records
              </CardTitle>
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="Search by address or user..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 border-blue-200 focus:border-blue-500 min-h-[44px]"
                  style={{ borderRadius: '10px' }}
                />
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center">
              <div className="flex gap-2 overflow-x-auto pb-1">
                <Button
                  variant={statusFilter === 'all' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => handleStatusFilterChange('all')}
                  className={`min-h-[36px] whitespace-nowrap ${
                    statusFilter === 'all' 
                      ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600' 
                      : 'hover:bg-blue-50'
                  }`}
                >
                  All ({allCount})
                </Button>
                <Button
                  variant={statusFilter === 'pending' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => handleStatusFilterChange('pending')}
                  className={`min-h-[36px] whitespace-nowrap ${
                    statusFilter === 'pending' 
                      ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600' 
                      : 'hover:bg-amber-50 text-amber-700 border-amber-300'
                  }`}
                >
                  Registered ({pendingCount})
                </Button>
                <Button
                  variant={statusFilter === 'verified' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => handleStatusFilterChange('verified')}
                  className={`min-h-[36px] whitespace-nowrap ${
                    statusFilter === 'verified' 
                      ? 'bg-green-600 hover:bg-green-700 text-white border-green-600' 
                      : 'hover:bg-green-50 text-green-700 border-green-300'
                  }`}
                >
                  Not Registered ({verifiedCount})
                </Button>
              </div>

              <div className="flex gap-2">
                <Button
                  variant={sortBy === 'date' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => {
                    if (sortBy === 'date') {
                      setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc');
                    } else {
                      setSortBy('date');
                      setSortOrder('desc');
                    }
                  }}
                  className={`min-h-[36px] whitespace-nowrap ${
                    sortBy === 'date' ? 'bg-blue-600 hover:bg-blue-700 text-white' : ''
                  }`}
                >
                  Date {sortBy === 'date' && (sortOrder === 'desc' ? '↓' : '↑')}
                </Button>
                <Button
                  variant={sortBy === 'reports' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => {
                    if (sortBy === 'reports') {
                      setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc');
                    } else {
                      setSortBy('reports');
                      setSortOrder('desc');
                    }
                  }}
                  className={`min-h-[36px] whitespace-nowrap ${
                    sortBy === 'reports' ? 'bg-blue-600 hover:bg-blue-700 text-white' : ''
                  }`}
                >
                  Reports {sortBy === 'reports' && (sortOrder === 'desc' ? '↓' : '↑')}
                </Button>
              </div>
            </div>

            {(rateLimitError || cooldownError) && (
              <Alert className="border-amber-200 bg-amber-50">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  {rateLimitError || cooldownError}
                </AlertDescription>
              </Alert>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-blue-50/50">
                  <TableHead className="font-semibold">Address</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="font-semibold">Entry Count</TableHead>
                  <TableHead className="font-semibold">Last Updated</TableHead>
                  <TableHead className="font-semibold text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array(8).fill(0).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-full" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : filteredLookups.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12 text-gray-500">
                      <Search className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                      <p className="text-lg">No records found</p>
                      <p className="text-sm">Try adjusting your search or filters</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLookups.map((lookup) => {
                    const lastEditor = getLastEditor(lookup);
                    const reportDisplay = getReportCountDisplay(lookup.flag_count);
                    return (
                      <TableRow 
                        key={lookup.id}
                        className={`transition-colors duration-200 ${
                          lookup.result === 'OK' 
                            ? 'hover:bg-green-50/30 bg-green-50/10' 
                            : 'hover:bg-amber-50/30 bg-amber-50/10'
                        }`}
                      >
                        <TableCell className="font-medium max-w-md">
                          <div className="flex items-center gap-2">
                            <span className="truncate">{toTitleCase(lookup.address)}</span>
                            {lookup.review_status === 'APPROVED' && (
                              <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs rounded font-medium" title="Verified by reviewer">
                                ✓ Verified
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            Created by {lookup.checked_by}
                            {lookup.source && ` • ${lookup.source}`}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant="secondary"
                            className={`flex items-center gap-1 w-fit ${
                              lookup.result === 'OK' 
                                ? 'bg-green-100 text-green-800 border-green-300' 
                                : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}
                          >
                            {lookup.result === 'OK' ? (
                              <CheckCircle className="w-3 h-3" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            {lookup.result === 'OK' ? 'Not Registered' : 'Registered'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge 
                              variant="outline" 
                              className="bg-blue-50 text-blue-700 border-blue-300 text-xs font-semibold cursor-pointer hover:bg-blue-100"
                              onClick={() => handleViewHistory(lookup)}
                            >
                              📋 {lookup.entryCount} {lookup.entryCount === 1 ? 'entry' : 'entries'}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              <span className="text-sm">
                                {format(new Date(lookup.updated_date || lookup.created_date), "MMM d, yyyy h:mm a")}
                              </span>
                            </div>
                            <span className="text-xs text-gray-500">
                              Last edited by {lastEditor}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {lookup.result === 'FLAGGED' ? (
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => handleActionClick(lookup, 'clear')}
                                disabled={togglingStatus[lookup.id]}
                                className="min-w-[130px] font-medium transition-all duration-200 bg-green-600 hover:bg-green-700 text-white"
                              >
                                {togglingStatus[lookup.id] ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <>
                                    <CheckCircle className="w-4 h-4 mr-1.5" />
                                    Remove Address
                                  </>
                                )}
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleActionClick(lookup, 'mark')}
                                disabled={togglingStatus[lookup.id]}
                                className="min-w-[130px] font-medium transition-all duration-200 border-amber-300 text-amber-700 hover:bg-amber-50"
                              >
                                {togglingStatus[lookup.id] ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <>
                                    <AlertTriangle className="w-4 h-4 mr-1.5" />
                                    Add Address
                                  </>
                                )}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleViewHistory(lookup)}
                              className="hover:bg-blue-50 hover:text-blue-600 transition-colors duration-200"
                              title="View history"
                            >
                              <History className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteClick(lookup)}
                              className="hover:bg-red-50 hover:text-red-600 transition-colors duration-200"
                              title="Delete this record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="md:hidden">
            {isLoading ? (
              <div className="p-4 space-y-3">
                {Array(5).fill(0).map((_, i) => (
                  <div 
                    key={i} 
                    className="bg-white border border-gray-200 p-4"
                    style={{ 
                      borderRadius: '12px',
                      boxShadow: '0 1px 4px rgba(0,0,0,0.1)'
                    }}
                  >
                    <Skeleton className="h-4 w-3/4 mb-2" />
                    <Skeleton className="h-6 w-20 mb-2" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))}
              </div>
            ) : filteredLookups.length === 0 ? (
              <div className="text-center py-12 text-gray-500 p-4">
                <Search className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                <p className="text-base">No records found</p>
                <p className="text-sm">Try adjusting your search or filters</p>
              </div>
            ) : (
              <div className="p-4 space-y-3">
                {filteredLookups.map((lookup) => {
                  const lastEditor = getLastEditor(lookup);
                  const reportDisplay = getReportCountDisplay(lookup.flag_count);
                  return (
                    <div 
                      key={lookup.id} 
                      className="bg-white border border-gray-200 p-4"
                      style={{ 
                        borderRadius: '12px',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                      }}
                    >
                      <div className="mb-3">
                        <p className="font-bold text-gray-900 text-base break-words leading-tight">
                          {toTitleCase(lookup.address)}
                        </p>
                        {lookup.review_status === 'APPROVED' && (
                          <div className="flex items-center gap-2 mt-1">
                            <span className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded font-medium">
                              ✓ Verified
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mb-3 flex items-center gap-2 flex-wrap">
                        <Badge 
                          variant="secondary"
                          className={`flex items-center gap-1 w-fit ${
                            lookup.result === 'OK' 
                              ? 'bg-green-100 text-green-800 border-green-300' 
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          {lookup.result === 'OK' ? (
                            <CheckCircle className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          <span className="font-semibold">
                            {lookup.result === 'OK' ? 'Not Registered' : 'Registered'}
                          </span>
                        </Badge>
                        <Badge 
                          variant="outline" 
                          className="bg-blue-50 text-blue-700 border-blue-300 text-xs font-semibold cursor-pointer hover:bg-blue-100"
                          onClick={() => handleViewHistory(lookup)}
                        >
                          📋 {lookup.entryCount} {lookup.entryCount === 1 ? 'entry' : 'entries'}
                        </Badge>
                      </div>

                      <div className="mb-3 text-sm space-y-1">
                        <div className="flex items-center gap-1 text-gray-600">
                          <Calendar className="w-3 h-3" />
                          <span className="text-xs">
                            {format(new Date(lookup.updated_date || lookup.created_date), "MMM d, yyyy 'at' h:mm a")}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          <span className="font-medium">Last edited by:</span> {lastEditor}
                        </p>
                        <p className="text-xs text-gray-500">
                          <span className="font-medium">Created by:</span> {lookup.checked_by}
                        </p>
                        {lookup.source && (
                          <p className="text-xs text-gray-500">
                            <span className="font-medium">Source:</span> {lookup.source}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {lookup.result === 'FLAGGED' ? (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => handleActionClick(lookup, 'clear')}
                            disabled={togglingStatus[lookup.id]}
                            className="flex-1 min-h-[44px] font-semibold bg-green-600 hover:bg-green-700 text-white"
                          >
                            {togglingStatus[lookup.id] ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <>
                                <CheckCircle className="w-4 h-4 mr-2" />
                                Remove Address
                              </>
                            )}
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleActionClick(lookup, 'mark')}
                            disabled={togglingStatus[lookup.id]}
                            className="flex-1 min-h-[44px] font-semibold border-amber-300 text-amber-700 hover:bg-amber-50"
                          >
                            {togglingStatus[lookup.id] ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <>
                                <AlertTriangle className="w-4 h-4 mr-2" />
                                Add Address
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => handleViewHistory(lookup)}
                          className="hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300 min-h-[44px] min-w-[44px] flex-shrink-0"
                          title="View history"
                        >
                          <History className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => handleDeleteClick(lookup)}
                          className="hover:bg-red-50 hover:text-red-600 hover:border-red-300 min-h-[44px] min-w-[44px] flex-shrink-0"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Address Record</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this address record?
              <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                <p className="font-medium text-gray-900">{lookupToDelete?.address}</p>
                <p className="text-sm text-gray-500 mt-1">
                  Checked by {lookupToDelete?.checked_by}
                </p>
              </div>
              This action cannot be undone. The address can be re-added later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? 'Deleting...' : 'Delete Record'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDialogOpen} onOpenChange={(open) => {
        setConfirmDialogOpen(open);
        if (!open) {
          setConfirmNote('');
          setConfirmChecked(false);
          setLookupToConfirm(null);
          setActionType(null);
          setConfirmNoteValidation({ isValid: true, message: null, blockedTerm: null });
        }
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {actionType === 'clear' ? 'Remove Address' : 'Add Address'}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  {actionType === 'clear' 
                    ? 'Are you sure you want to remove this address?' 
                    : 'Are you sure you want to add this address?'}
                </p>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="font-medium text-gray-900">{lookupToConfirm?.address}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    {actionType === 'clear' 
                      ? 'This will mark the address as Not Registered.' 
                      : 'This will mark the address as Registered.'}
                  </p>
                </div>
                <div className="space-y-2">
                  <label htmlFor="action-note" className="text-sm font-medium text-gray-700">
                    Note (Optional)
                  </label>
                  <Textarea
                    id="action-note"
                    placeholder="Add a reason for this action (optional)..."
                    value={confirmNote}
                    onChange={(e) => setConfirmNote(e.target.value)}
                    className={`min-h-[80px] text-sm ${
                      confirmNote.trim().length > 0 && !confirmNoteValidation.isValid 
                        ? 'border-red-500 focus:border-red-500 focus:ring-red-500' 
                        : 'border-gray-300'
                    }`}
                  />
                  <p className="text-xs text-gray-500">
                    Use factual, professional language. No opinions or personal remarks.
                  </p>
                  
                  {!confirmNoteValidation.isValid && confirmNote.trim().length > 0 && (
                    <Alert className="mt-2 border-red-300 bg-red-50">
                      <AlertCircle className="h-4 w-4 text-red-600" />
                      <AlertDescription className="text-red-800 text-xs">
                        <strong>Please reword:</strong> {confirmNoteValidation.message}
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
                <div className="flex items-start gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <Checkbox
                    id="attest-checkbox"
                    checked={confirmChecked}
                    onCheckedChange={setConfirmChecked}
                    className="mt-1 min-w-[20px] min-h-[20px]"
                  />
                  <label
                    htmlFor="attest-checkbox"
                    className="text-sm font-medium text-gray-900 cursor-pointer leading-relaxed"
                  >
                    ✅ I confirm this information is true and accurate to the best of my knowledge.
                  </label>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleActionConfirm}
              disabled={!confirmChecked || (confirmNote.trim().length > 0 && !confirmNoteValidation.isValid)}
              className={actionType === 'clear' ? 'bg-green-600 hover:bg-green-700' : 'bg-amber-600 hover:bg-amber-700'}
            >
              {actionType === 'clear' ? 'Remove Address' : 'Add Address'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Entries Dialog - Shows all entries for a grouped address */}
      <AlertDialog open={entriesDialogOpen} onOpenChange={setEntriesDialogOpen}>
        <AlertDialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5 text-blue-600" />
              All Entries for Address
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="font-semibold text-gray-900 text-base">{toTitleCase(selectedGroupEntries?.address || '')}</p>
                  <p className="text-sm text-gray-600 mt-1">
                    {selectedGroupEntries?.entryCount} total {selectedGroupEntries?.entryCount === 1 ? 'entry' : 'entries'}
                  </p>
                </div>

                <div className="space-y-3">
                  {selectedGroupEntries?.allEntries?.map((entry, index) => (
                    <div 
                      key={entry.id} 
                      className="border border-gray-200 rounded-lg p-3 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <Badge 
                            variant="secondary"
                            className={`text-xs ${entry.result === 'OK' 
                              ? 'bg-green-100 text-green-800 border-green-300' 
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}
                          >
                            {entry.result === 'OK' ? 'Not Registered' : 'Registered'}
                          </Badge>
                          {entry.review_status === 'APPROVED' && (
                            <Badge variant="secondary" className="text-xs bg-green-100 text-green-800 border-green-300">
                              ✓ Verified
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEntriesDialogOpen(false);
                              handleViewHistory(entry);
                            }}
                            className="h-7 px-2 text-xs hover:bg-blue-50 hover:text-blue-600"
                          >
                            <History className="w-3 h-3 mr-1" />
                            History
                          </Button>
                        </div>
                      </div>
                      <div className="text-xs text-gray-500 space-y-1">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {format(new Date(entry.updated_date || entry.created_date), "MMM d, yyyy 'at' h:mm a")}
                        </div>
                        <p><span className="font-medium">Created by:</span> {entry.checked_by || entry.createdBy || 'Unknown'}</p>
                        {entry.source && <p><span className="font-medium">Source:</span> {entry.source}</p>}
                      </div>
                      {entry.notes && (
                        <div className="mt-2 p-2 bg-gray-50 rounded text-xs text-gray-700">
                          {entry.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setEntriesDialogOpen(false)}>
              Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <AlertDialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5 text-blue-600" />
              Full Audit Trail
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4">
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="font-semibold text-gray-900 text-base">{toTitleCase(selectedLookup?.address || '')}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <Badge 
                      variant="secondary"
                      className={`text-xs ${selectedLookup?.result === 'OK' 
                        ? 'bg-green-100 text-green-800 border-green-300' 
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                      }`}
                    >
                      {selectedLookup?.result === 'OK' ? 'Not Registered' : 'Registered'}
                    </Badge>
                    {selectedLookup?.review_status === 'APPROVED' && (
                      <Badge variant="secondary" className="text-xs bg-green-100 text-green-800 border-green-300">
                        ✓ Verified
                      </Badge>
                    )}
                    {getReportCountDisplay(selectedLookup?.flag_count).badge}
                  </div>
                </div>

                {historyLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    <span className="ml-2 text-sm text-gray-500">Loading audit trail...</span>
                  </div>
                ) : fullHistory.length === 0 ? (
                  <p className="text-sm text-gray-500 italic text-center py-8">No audit history available for this address</p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-sm text-gray-700">Activity Timeline ({fullHistory.length} events)</h3>
                    </div>
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-gray-50">
                            <TableHead className="text-xs font-semibold w-[140px]">Timestamp</TableHead>
                            <TableHead className="text-xs font-semibold w-[130px]">Action</TableHead>
                            <TableHead className="text-xs font-semibold">User</TableHead>
                            <TableHead className="text-xs font-semibold w-[90px]">Source</TableHead>
                            <TableHead className="text-xs font-semibold w-[120px]">IP Address</TableHead>
                            <TableHead className="text-xs font-semibold w-[80px]">Result</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {fullHistory.map((item, index) => (
                            <TableRow key={index} className="hover:bg-gray-50">
                              <TableCell className="text-xs text-gray-600">
                                {item.timestamp ? format(new Date(item.timestamp), "MMM d, yyyy h:mm a") : 'N/A'}
                              </TableCell>
                              <TableCell>
                                <Badge 
                                  variant="outline" 
                                  className={`text-xs ${
                                    item.actionType?.includes('added') || item.actionType?.includes('created') 
                                      ? 'bg-amber-50 text-amber-700 border-amber-300'
                                      : item.actionType?.includes('removed') || item.actionType?.includes('deleted')
                                      ? 'bg-red-50 text-red-700 border-red-300'
                                      : item.actionType?.includes('Check') 
                                      ? 'bg-blue-50 text-blue-700 border-blue-300'
                                      : 'bg-gray-50 text-gray-700 border-gray-300'
                                  }`}
                                >
                                  {item.actionType}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs">
                                <div className="truncate max-w-[180px]" title={item.user}>
                                  {item.user || 'Unknown'}
                                </div>
                              </TableCell>
                              <TableCell className="text-xs text-gray-600">
                                {item.source}
                              </TableCell>
                              <TableCell className="text-xs font-mono text-gray-500">
                                <div className="truncate max-w-[110px]" title={item.ipAddress}>
                                  {item.ipAddress}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge 
                                  variant="secondary"
                                  className={`text-xs ${
                                    item.result === 'RED' || item.result === 'FLAGGED' || item.result === 'UNRESOLVED'
                                      ? 'bg-red-100 text-red-800 border-red-300'
                                      : item.result === 'YELLOW' || item.result === 'PARTIAL'
                                      ? 'bg-yellow-100 text-yellow-800 border-yellow-300'
                                      : item.result === 'GREEN' || item.result === 'OK' || item.result === 'RESOLVED'
                                      ? 'bg-green-100 text-green-800 border-green-300'
                                      : 'bg-gray-100 text-gray-800 border-gray-300'
                                  }`}
                                >
                                  {item.result}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    {fullHistory.some(h => h.note || h.details) && (
                      <div className="mt-4 space-y-2">
                        <h4 className="text-xs font-semibold text-gray-600">Notes & Details</h4>
                        {fullHistory.filter(h => h.note || h.details).map((item, idx) => (
                          <div key={idx} className="p-2 bg-gray-50 rounded border border-gray-200 text-xs">
                            <span className="font-medium">{item.actionType}:</span> {item.note || item.details}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}


              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setHistoryDialogOpen(false)}>
              Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}