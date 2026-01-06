import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, CreditCard, Users, CheckCircle, AlertCircle, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export default function PlansBillingOverview() {
  const queryClient = useQueryClient();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  const deleteUserMutation = useMutation({
    mutationFn: async (userId) => {
      await base44.entities.User.delete(userId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users-billing'] });
      toast.success('User deleted successfully');
      setDeleteDialogOpen(false);
      setUserToDelete(null);
    },
    onError: (error) => {
      toast.error(`Failed to delete user: ${error.message}`);
    }
  });

  const isUserAdmin = (user) => {
    // Check for various admin-like roles to be safe
    const role = String(user?.role || '').toLowerCase();
    return (
      role === 'admin' || 
      role === 'superadmin' || 
      role === 'owner' || 
      role === 'creator' ||
      role.includes('admin')
    );
  };

  const handleDeleteClick = (user) => {
    // Safety Check: Enforce minimum of 2 admins
    if (isUserAdmin(user)) {
      const adminCount = users.filter(u => isUserAdmin(u)).length;
      if (adminCount <= 2) {
        toast.error("You must have at least two admins. Add another admin before removing this one.");
        return;
      }
    }

    setUserToDelete(user);
    setDeleteDialogOpen(true);
  };

  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users-billing'],
    queryFn: async () => {
      // Fetch all users to aggregate data
      // Note: In a large system this should be paginated or aggregated backend-side
      return await base44.entities.User.list();
    }
  });

  const stats = React.useMemo(() => {
    if (!users) return { trial: 0, starter: 0, pro: 0 };
    return users.reduce((acc, user) => {
      let plan = user.plan || 'trial';
      // Map legacy plans
      if (plan === 'standard') plan = 'starter';
      if (plan === 'unlimited') plan = 'pro';
      // Map old 'starter' to trial if it meant free trial
      if (plan === 'starter' && !user.stripe_subscription_id) plan = 'trial'; // Heuristic

      acc[plan] = (acc[plan] || 0) + 1;
      return acc;
    }, { trial: 0, starter: 0, pro: 0 });
  }, [users]);

  if (isLoading) {
    return <div className="flex justify-center p-8"><Loader2 className="animate-spin w-8 h-8 text-blue-600" /></div>;
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-t-4 border-t-gray-400 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-500 uppercase tracking-wider">Trial (Free)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-gray-900">{stats.trial}</span>
              <span className="text-sm text-gray-500">active users</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-amber-500 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-amber-600 uppercase tracking-wider">Starter ($9.95/mo)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-gray-900">{stats.starter}</span>
              <span className="text-sm text-gray-500">active users</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-green-600 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-green-700 uppercase tracking-wider">Pro ($49.95/mo)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-gray-900">{stats.pro}</span>
              <span className="text-sm text-gray-500">active users</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* User Table */}
      <Card className="border-none shadow-md">
        <CardHeader className="bg-gray-50 border-b border-gray-100">
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-gray-600" />
            User Billing & Usage
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[30%]">User</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Credits Used (Month)</TableHead>
                  <TableHead>Credits Remaining</TableHead>
                  <TableHead>Last Check</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => {
                  const plan = user.plan || 'starter';
                  const used = user.check_credits_used || 0;
                  const limit = plan === 'unlimited' ? Infinity : 40;
                  const remaining = limit === Infinity ? 'Unlimited' : Math.max(0, limit - used);
                  
                  // Map plan for display
                  let displayPlan = plan;
                  if (plan === 'standard') displayPlan = 'starter';
                  if (plan === 'unlimited') displayPlan = 'pro';

                  return (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">
                        <div className="flex flex-col">
                          <span>{user.email}</span>
                          <span className="text-xs text-gray-500">{user.full_name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline"
                           className={
                             displayPlan === 'trial' ? 'bg-gray-100 text-gray-700 border-gray-200' :
                             displayPlan === 'starter' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                             'bg-green-100 text-green-800 border-green-200'
                           }
                        >
                          {displayPlan.charAt(0).toUpperCase() + displayPlan.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-full max-w-[80px] h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${used > 35 ? 'bg-red-500' : 'bg-blue-500'}`} 
                              style={{ width: `${Math.min(100, (used / 40) * 100)}%` }}
                            />
                          </div>
                          <span className="text-sm">{used}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={`font-medium ${remaining === 0 ? 'text-red-600' : 'text-gray-700'}`}>
                          {remaining}
                        </span>
                      </TableCell>
                      <TableCell className="text-gray-500 text-sm">
                        {user.last_check_at ? format(new Date(user.last_check_at), 'MMM d, h:mm a') : '-'}
                      </TableCell>
                      <TableCell className="text-gray-500 text-sm">
                        {user.created_date ? format(new Date(user.created_date), 'MMM d, yyyy') : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteClick(user)}
                          className="hover:bg-red-50 hover:text-red-600 transition-colors"
                          title="Delete User"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this user?
              <br /><br />
              <span className="font-semibold text-red-600">This action is permanent and cannot be undone.</span>
              {userToDelete && (
                <div className="mt-2 p-2 bg-gray-50 rounded text-sm text-gray-700 border border-gray-200">
                  <span className="font-medium">{userToDelete.email}</span>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (userToDelete) {
                  deleteUserMutation.mutate(userToDelete.id);
                }
              }}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              disabled={deleteUserMutation.isPending}
            >
              {deleteUserMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Confirm Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}