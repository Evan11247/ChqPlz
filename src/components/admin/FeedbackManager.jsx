import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Loader2, MessageSquare, Filter, CheckCircle2, XCircle, Mail, User } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

export default function FeedbackManager() {
    const queryClient = useQueryClient();
    const [selectedFeedback, setSelectedFeedback] = useState(null);
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterCategory, setFilterCategory] = useState("all");

    // Fetch Feedback
    const { data: feedbacks = [], isLoading } = useQuery({
        queryKey: ["customerFeedback"],
        queryFn: async () => {
            return await base44.entities.CustomerFeedback.list("-created_date", 1000);
        }
    });

    // Update Mutation
    const updateMutation = useMutation({
        mutationFn: async ({ id, updates }) => {
            return await base44.entities.CustomerFeedback.update(id, updates);
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["customerFeedback"]);
            toast.success("Feedback updated");
            // If updating selected item, update local state or close if strictly needed, 
            // but keeping it open allows seeing change
            if (selectedFeedback) {
                 // Close if status changed to closed? Nah, keep open or close based on UX. 
                 // Let's keep modal open but refresh data.
                 setSelectedFeedback(prev => ({ ...prev, ...updateMutation.variables.updates }));
            }
        },
        onError: (err) => {
            toast.error("Failed to update: " + err.message);
        }
    });

    const handleStatusUpdate = (id, newStatus) => {
        updateMutation.mutate({ id, updates: { status: newStatus } });
    };

    const filteredFeedbacks = feedbacks.filter(item => {
        if (filterStatus !== "all" && item.status !== filterStatus) return false;
        if (filterCategory !== "all" && item.category !== filterCategory) return false;
        return true;
    });

    const getStatusColor = (status) => {
        switch (status) {
            case 'new': return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'read': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'closed': return 'bg-gray-100 text-gray-800 border-gray-200';
            default: return 'bg-gray-100 text-gray-800';
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between gap-4">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-gray-500" />
                    Customer Feedback
                </h2>
                
                <div className="flex flex-wrap gap-2">
                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                        <SelectTrigger className="w-[140px]">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Status</SelectItem>
                            <SelectItem value="new">New</SelectItem>
                            <SelectItem value="read">Read</SelectItem>
                            <SelectItem value="closed">Closed</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select value={filterCategory} onValueChange={setFilterCategory}>
                        <SelectTrigger className="w-[140px]">
                            <SelectValue placeholder="Category" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Categories</SelectItem>
                            <SelectItem value="General">General</SelectItem>
                            <SelectItem value="Account">Account</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>User</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Message Preview</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-8">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" />
                                    </TableCell>
                                </TableRow>
                            ) : filteredFeedbacks.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                                        No feedback found matching filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredFeedbacks.map((item) => (
                                    <TableRow 
                                        key={item.id} 
                                        className="cursor-pointer hover:bg-gray-50"
                                        onClick={() => setSelectedFeedback(item)}
                                    >
                                        <TableCell className="whitespace-nowrap text-sm text-gray-500">
                                            {format(new Date(item.created_date), "MMM d, HH:mm")}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-medium text-sm">{item.user_name}</span>
                                                <span className="text-xs text-gray-500">{item.user_email}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline">{item.category}</Badge>
                                        </TableCell>
                                        <TableCell className="max-w-[200px] truncate text-gray-600">
                                            {item.message}
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={getStatusColor(item.status)} variant="outline">
                                                {item.status.toUpperCase()}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="sm">View</Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Detail Modal */}
            <Dialog open={!!selectedFeedback} onOpenChange={(open) => !open && setSelectedFeedback(null)}>
                <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                        <div className="flex justify-between items-start">
                            <div>
                                <DialogTitle>Feedback Details</DialogTitle>
                                <DialogDescription className="mt-1">
                                    Submitted on {selectedFeedback && format(new Date(selectedFeedback.created_date), "PPpp")}
                                </DialogDescription>
                            </div>
                            {selectedFeedback && (
                                <Badge className={getStatusColor(selectedFeedback.status)} variant="outline">
                                    {selectedFeedback.status.toUpperCase()}
                                </Badge>
                            )}
                        </div>
                    </DialogHeader>
                    
                    {selectedFeedback && (
                        <div className="space-y-4 py-4">
                            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100">
                                <div className="bg-white p-2 rounded-full border border-gray-200">
                                    <User className="w-5 h-5 text-gray-500" />
                                </div>
                                <div>
                                    <p className="font-medium text-sm">{selectedFeedback.user_name}</p>
                                    <p className="text-xs text-gray-500 flex items-center gap-1">
                                        <Mail className="w-3 h-3" /> {selectedFeedback.user_email}
                                    </p>
                                </div>
                                <div className="ml-auto">
                                    <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">Category</span>
                                    <p className="text-sm font-medium">{selectedFeedback.category}</p>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <h4 className="text-sm font-medium text-gray-900">Message</h4>
                                <div className="p-4 bg-gray-50 rounded-lg text-sm text-gray-700 whitespace-pre-wrap border border-gray-100">
                                    {selectedFeedback.message}
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0">
                        <div className="flex gap-2 w-full sm:w-auto">
                            {selectedFeedback?.status === 'new' && (
                                <Button 
                                    onClick={() => handleStatusUpdate(selectedFeedback.id, 'read')}
                                    variant="outline"
                                    className="flex-1 sm:flex-none border-blue-200 text-blue-700 hover:bg-blue-50"
                                >
                                    <CheckCircle2 className="w-4 h-4 mr-2" /> Mark Read
                                </Button>
                            )}
                            {selectedFeedback?.status !== 'closed' && (
                                <Button 
                                    onClick={() => {
                                        handleStatusUpdate(selectedFeedback.id, 'closed');
                                        setSelectedFeedback(null);
                                    }}
                                    variant="outline"
                                    className="flex-1 sm:flex-none border-gray-200 hover:bg-gray-100"
                                >
                                    <XCircle className="w-4 h-4 mr-2" /> Close
                                </Button>
                            )}
                            <Button onClick={() => setSelectedFeedback(null)} className="ml-auto">
                                Done
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}